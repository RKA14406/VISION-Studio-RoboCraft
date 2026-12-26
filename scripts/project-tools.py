"""Separate, loopback-only rate-card service and SMTP sink for synthetic work."""
from pathlib import Path
import sys, os, json, re, secrets, email, hashlib, smtplib
from email import policy
from email.message import EmailMessage
from http.server import HTTPServer,BaseHTTPRequestHandler
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'.vision-local/python'))
box=root/'.vision-local/client-inbox'
sheet=root/'.vision-local/services.xlsx'
recipient='store@tin.test'
def address(key):
    if not re.fullmatch('[a-f0-9]{64}',key): raise ValueError('Invalid delivery key')
    return box/(key+'.eml')
def deliver(p):
    key=p['key']
    dest=address(key)
    msg=EmailMessage()
    msg['Message-ID']='<'+key+'@madar.test>'
    msg['From']='studio@madar.test'
    msg['To']=recipient
    msg['Subject']=p['subject']
    msg.set_content(p['message'])
    from base64 import b64decode
    for f in p['files']:
        main,sub=f['mime'].split('/')
        msg.add_attachment(b64decode(f['data'],validate=True),maintype=main,subtype=sub,filename=f['name'])
    if not dest.exists():
        with smtplib.SMTP('127.0.0.1',25261,timeout=10,local_hostname='studio.test') as smtp:
            smtp.send_message(msg)
    check=email.message_from_bytes(dest.read_bytes(),policy=policy.default)
    assert check['Message-ID']==msg['Message-ID'] and check['To']==recipient and check['Subject']==msg['Subject']
    assert check.get_body().get_content().replace('\r\n','\n').strip()==p['message'].strip()
    assert [(f.get_filename(),hashlib.sha256(f.get_payload(decode=True)).hexdigest()) for f in check.iter_attachments()]==[(f['name'],f['digest']) for f in p['files']]
    print(json.dumps({'id':key,'count':len(p['files'])}))
if __name__=='__main__' and 'send' in sys.argv:
    deliver(json.load(sys.stdin));sys.exit()
import openpyxl
from aiosmtpd.controller import Controller
class Sink:
    async def handle_DATA(self,server,session,envelope):
        if envelope.rcpt_tos!=[recipient] or envelope.mail_from!='studio@madar.test':return '550 Test destination only'
        msg=email.message_from_bytes(envelope.content,policy=policy.default)
        m=re.fullmatch(r'<([a-f0-9]{64})@madar\.test>',str(msg['Message-ID']))
        if not m or msg['To']!=recipient:return '550 Invalid test message'
        dest=address(m[1])
        if not dest.exists():
            tmp=dest.with_suffix('.tmp')
            tmp.write_bytes(envelope.content)
            tmp.replace(dest)
        return '250 Saved in isolated test mailbox'
class Rates(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path!='/rates' or not secrets.compare_digest(self.headers.get('Authorization',''),auth):
            return self.send_error(403)
        book=openpyxl.load_workbook(sheet,read_only=True,data_only=True)
        try:
            keys=['code','name','fils','detail']
            data=json.dumps([dict(zip(keys,row)) for row in book.active.iter_rows(min_row=2,values_only=True) if row[0]]).encode()
        finally:book.close()
        self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(data)
    def log_message(self,*_):pass
if __name__=='__main__':
    auth='Bearer '+os.environ['VISION_RATE_TOKEN']
    box.mkdir(exist_ok=True,parents=True)
    if not sheet.exists():
        book=openpyxl.Workbook()
        ws=book.active;ws.title='Madar';ws.append(['ID','Service','Price in fils','Scope'])
        for row in json.loads((root/'demo/services.json').read_text(encoding='utf8')):ws.append(row)
        for k,w in zip('ABCD',[18,32,19,64]):ws.column_dimensions[k].width=w
        book.save(sheet)
    http=HTTPServer(('127.0.0.1',17261),Rates)
    sink=Controller(Sink(),hostname='127.0.0.1',port=25261,data_size_limit=15000000,auth_exclude_mechanism=['LOGIN','PLAIN'])
    sink.start();print('Ready',flush=True)
    try:http.serve_forever()
    finally:sink.stop()

