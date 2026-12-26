import type {BusinessArgs,BusinessId} from '../src/contracts/business.ts'
import type {ToolResult} from './tools.ts'
import {RequestError} from './validation.ts'

function check(ok:unknown,message:string):asserts ok {
  if(!ok)throw new RequestError(message)
}
function file(name:string,mediaType:string,data:string|Buffer,result:string):ToolResult {
  const bytes=Buffer.from(data)
  check(bytes.length>0&&bytes.length<=5_000_000&&result.trim(),'Invalid or oversized tool output.')
  return {result,artifact:{name,mediaType,bytes,kind:mediaType==='image/png'?'poster':'report'}}
}
function json(data:unknown,result:string){
  const encoded=JSON.stringify(data,null,2)
  check(JSON.parse(encoded),'Invalid JSON output.')
  return file('records.json','application/json',encoded,result)
}
// Strict comma-delimited input with double quote escaping, embedded lines and CRLF.
export function table(source:string){
  const rows:string[][]=[]
  const s=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  let row:string[]=[],cell='',quoted=false,closed=false
  for(let i=0;i<=s.length;i++){
    const c=s[i]??'\n'
    if(quoted){
      if(c!=='"')cell+=c
      else if(s[i+1]==='"'){cell+='"';i++}
      else {quoted=false;closed=true}
    }else if(c===','||c==='\n'){
      row.push(cell)
      if(c==='\n'){rows.push(row);row=[]}
      cell='';closed=false
    }else{
      check(!closed&&(c!=='"'||cell===''),'Invalid CSV quoting.')
      if(c==='"')quoted=true
      else cell+=c
    }
  }
  const head=rows[0]
  check(!quoted&&rows.length>=2&&rows.length<=201&&head.length<=32&&head.every(x=>x.trim()&&x.length<=80)&&
    new Set(head.map(x=>x.trim())).size===head.length&&rows.every(r=>r.length===head.length&&r.some(x=>x.trim())),
    'Provide distinct headers and 1–200 equally wide data rows, up to 32 columns.')
  return rows
}
function csv(rows:(string|number)[][],result:string){
  const encoded=rows.map(row=>row.map(value=>{
    const text=String(value)
    const escape=typeof value==='string'&&/^\s*[=+@\-＝＋－＠]/u.test(text)
    return '"'+(escape?"'":'')+text.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
  check(table(encoded).length===rows.length,'CSV verification failed.')
  return file('worksheet.csv','text/csv; charset=utf-8',encoded+'\r\n',result)
}
function records(source:string){
  let rows:unknown
  try{rows=JSON.parse(source)}catch{throw new RequestError('Invalid JSON.')}
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=200&&rows.every(r=>r&&typeof r==='object'&&!Array.isArray(r)&&
    Object.keys(r).length&&Object.values(r).every(v=>v===null||typeof v==='string'||typeof v==='boolean'||Number.isFinite(v))),
    'Provide an array of 1–200 flat JSON records.')
  const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))]
  check(keys.length<=32&&keys.every(k=>k.trim()&&k.length<=80),'Choose up to 32 named fields.')
  return {keys,rows:rows as Record<string,string|number|boolean|null>[]}
}
function fils(raw:string){
  check(/^\d{1,7}(\.\d{1,3})?$/.test(raw.trim()),'Use a nonnegative JOD amount with up to three decimal places.')
  return Math.round(Number(raw)*1000)
}
const jod=(n:number)=>(n/1000).toFixed(3)
const html=(text:string)=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
async function render(kind:'chart'|'invoice'|'report',title:string,body:string,brand:string,signal:AbortSignal,result:string){
  const {chromium}=await import('@playwright/test')
  signal.throwIfAborted()
  const env=Object.fromEntries(['PATH','Path','SystemRoot','WINDIR','TMP','TEMP','HOME','USERPROFILE','LOCALAPPDATA'].flatMap(k=>process.env[k]?[[k,process.env[k]!]]:[]))
  const browser=await chromium.launch({headless:true,timeout:9000,env}).catch(()=>{throw new RequestError('Install Playwright Chromium to render PDF and chart files.',409)})
  const close=()=>{void browser.close().catch(()=>{})}
  signal.addEventListener('abort',close,{once:true})
  try{
    signal.throwIfAborted()
    const page=await browser.newPage({javaScriptEnabled:false,offline:true,viewport:{width:1000,height:420}})
    await page.setContent('<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'">'+
      '<style>*{box-sizing:border-box}body{font:16px/1.55 Arial,sans-serif;color:#163733;margin:0;overflow-wrap:anywhere}main{padding:38px}header{background:#143631;color:#fff;padding:30px 38px;border-top:9px solid #bcf077}b{color:#c7ef97;letter-spacing:1px;font-size:13px}h1{line-height:1.25;margin:12px 0 0;font-size:32px}article,p{white-space:pre-wrap}h3{margin:0 0 4px;color:#126452;font-size:17px}.section{border-inline-start:3px solid #74bc86;padding-inline-start:15px;margin-block:20px;break-inside:avoid}small{font:11px monospace;color:#54706f;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse}td,th{text-align:end;padding:12px;border-bottom:1px solid #c9dfdb}td:first-child,th:first-child{text-align:start}th{background:#ebf6ed}tr,section{break-inside:avoid}section{display:grid;grid-template-columns:28% 1fr 16%;align-items:center;gap:10px;margin:14px 0}i{display:block;background:#228069;border-radius:3px;height:22px}strong{display:block;text-align:end;font-size:20px;margin:20px 0}footer{border-top:1px solid #bfd4cf;color:#53756e;font-size:13px;margin-top:45px;padding-top:12px}</style>'+
      '<header><b>'+html(brand)+' &nbsp; / &nbsp; '+(kind==='invoice'?'DRAFT INVOICE':kind.toUpperCase())+'</b><h1 dir="auto">'+html(title)+'</h1></header><main>'+body+'<footer>VISION Studio &nbsp; / &nbsp; '+new Date().toISOString().slice(0,10)+' &nbsp; / &nbsp; Owner review</footer></main>')
    if(kind==='chart'){
      const bytes=await page.screenshot({fullPage:true,timeout:7000})
      check(bytes.readUInt32BE(0)===0x89504e47&&bytes.subarray(-8,-4).toString()==='IEND','Invalid chart output.')
      return file('series.png','image/png',bytes,result)
    }
    const bytes=await page.pdf({format:'A4',printBackground:true,margin:{bottom:'16mm',top:'12mm',left:'10mm',right:'10mm'}})
    check(bytes.subarray(0,5).toString()==='%PDF-'&&bytes.subarray(-16).includes('%%EOF'),'Invalid PDF output.')
    return file(kind+'.pdf','application/pdf',bytes,result)
  }catch(error){
    signal.throwIfAborted()
    if(error instanceof RequestError)throw error
    throw new RequestError('The document renderer failed. Check the local Chromium installation.',409)
  }finally{signal.removeEventListener('abort',close);await browser.close()}
}

export async function businessTool(id:BusinessId,{title,source}:BusinessArgs,signal:AbortSignal,brand:string):Promise<ToolResult>{
  signal.throwIfAborted()
  if(id==='github.inspect-public')throw new RequestError('GitHub requires an approved execution.',403)
  if(id==='documents.pdf'){
    const blocks=source.split(/\n\s*\n/).map(block=>{
      const [heading,...detail]=block.split('\n')
      if(!detail.length||heading.length>88)return '<p dir="auto">'+html(block)+'</p>'
      const rows=detail.map(line=>line.includes('SHA-256 ')?'<small>'+html(line)+'</small>':html(line))
      return '<div class="section"><h3 dir="auto">'+html(heading)+'</h3><article dir="auto">'+rows.join('\n')+'</article></div>'
    })
    return render('report',title,blocks.join(''),brand,signal,'PDF created from '+source.length+' characters.')
  }
  if(id==='data.export-csv'||id==='engineering.types'){
    const {keys,rows}=records(source)
    if(id==='data.export-csv')return csv([keys,...rows.map(r=>keys.map(k=>Object.hasOwn(r,k)?String(r[k]??''):''))],rows.length+' records exported.')
    check(keys.every(k=>/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k)),'Use plain identifier keys for type generation.')
    const types=keys.map(k=>{
      const present=rows.filter(r=>Object.hasOwn(r,k))
      return '  '+k+(present.length===rows.length?'':'?')+': '+[...new Set(present.map(r=>r[k]===null?'null':typeof r[k]))].join(' | ')
    })
    return file('RecordShape.ts','text/plain','export interface RecordShape {\n'+types.join('\n')+'\n}\n',keys.length+' field types inferred from '+rows.length+' records.')
  }
  const lines=source.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
  if(id==='customer.triage'){
    const routes:[RegExp,string,string][]=[
      [/fraud|stolen|breach|اختراق|احتيال|سرقة/i,'Security','Urgent'],
      [/refund|charge|invoice|bill|فاتور|مبلغ|إرجاع|خصم/i,'Billing','Review'],
      [/order|delivery|shipping|طلب|شحن|توصيل/i,'Fulfillment','Normal'],
      [/broken|error|bug|عطل|خلل|خطأ/i,'Support','Review']]
    const rows=lines.map(line=>[line,...(routes.find(([pattern])=>pattern.test(line))?.slice(1) as string[]??['Owner','Review'])])
    return csv([['Inquiry','Suggested team','Priority'],...rows],rows.length+' messages classified. '+rows.filter(r=>r[2]==='Urgent').length+' urgent. No messages sent. '+rows.slice(0,10).map((row,i)=>
      (i+1)+'. '+row[1]+' / '+row[2]).join(', '))
  }
  if(id==='research.extract'){
    const terms=[...new Set(title.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)??[])]
    const items=lines.map((line,i)=>{
      const split=line.indexOf('|')
      const passage=line.slice(split+1).trim()
      check(split>0&&passage,'Separate source and passage with |.')
      return {source:line.slice(0,split).trim(),line:i+1,passage,matches:terms.filter(t=>passage.toLowerCase().includes(t))}
    }).filter(item=>item.matches.length).sort((a,b)=>b.matches.length-a.matches.length).slice(0,10)
    check(items.length,'No supplied passage matches the topic. Try a keyword from the source.')
    return json(items,items.map(item=>'['+item.source+', '+item.line+'] '+item.passage).join('\n'))
  }
  if(id==='operations.schedule'||id==='marketing.calendar'){
    const start=lines.shift()!
    let time=Date.parse(start+'T00:00:00Z')
    const iso=(t:number)=>new Date(t).toISOString().slice(0,10)
    check(/^(19|20)\d\d-\d\d-\d\d$/.test(start)&&Number.isFinite(time)&&iso(time)===start&&lines.length,'Supply an ISO date followed by entries.')
    const schedule=id==='operations.schedule'
    const rows=lines.map(line=>{
      const [left,right,...extra]=line.split('|').map(s=>s.trim())
      check(left&&right&&!extra.length,'Use two fields per line separated by |.')
      const days=schedule?Number(right):1
      check(Number.isInteger(days)&&days>0&&days<=365,'Enter 1–365 days per task.')
      const date=iso(time)
      time+=days*86400000
      return schedule?[left,date,iso(time-86400000),days]:[date,left,right]
    })
    return csv([schedule?['Task','Start','Finish','Days']:['Date','Channel','Draft'],...rows],rows.length+' entries from '+start+' through '+iso(time-86400000)+'. Nothing published.')
  }
  const [headers,...rows]=table(source)
  if(id==='data.import-csv')return json(rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]]))),rows.length+' rows imported across '+headers.length+' fields.')
  const numeric=(s:string)=>/^-?\d{1,10}(\.\d{1,6})?$/.test(s.trim())
  if(id==='data.analyze'){
    const stats=headers.flatMap((key,i)=>{
      if(!rows.every(row=>numeric(row[i])))return []
      const values=rows.map(row=>Number(row[i]))
      const sum=values.reduce((a,b)=>a+b,0)
      return [[key,values.length,Number(sum.toFixed(6)),Number((sum/values.length).toFixed(6)),Math.min(...values),Math.max(...values)]]
    })
    check(stats.length,'Include a complete numeric column.')
    return csv([['Field','Count','Sum','Mean','Min','Max'],...stats],stats.map(r=>r[0]+' · sum '+r[2]+' · mean '+r[3]).join('\n'))
  }
  if(id==='data.chart'){
    check(headers.length===2&&rows.length<=24&&rows.every(([k,v])=>k.trim()&&k.length<=64&&numeric(v)&&Number(v)>=0),'Provide up to 24 labels with nonnegative numbers.')
    const max=Math.max(...rows.map(row=>Number(row[1])))
    check(max>0,'At least one value must be positive.')
    const body='<h3>'+html(headers.join(' / '))+'</h3>'+rows.map(([k,v])=>'<section><span dir="auto">'+html(k)+'</span><div><i style="width:'+Number(v)/max*100+'%"></i></div><span>'+html(v)+'</span></section>').join('')
    return render('chart',title,body,brand,signal,rows.length+' bars plotted. Maximum '+max+'.')
  }
  check(headers.length===3&&rows.every(r=>r[0].trim()),'Provide three columns with named line items.')
  if(id==='documents.invoice'){
    let total=0
    const detail=rows.map(([item,qty,unit])=>{
      check(/^[1-9]\d{0,2}$/.test(qty),'Use integer quantities from 1 to 999.')
      const price=fils(unit)
      const amount=Number(qty)*price
      total+=amount
      return '<tr><td dir="auto">'+html(item)+'</td><td>'+qty+'</td><td>'+jod(price)+'</td><td>'+jod(amount)+'</td></tr>'
    })
    const result='Subtotal '+jod(total)+' JOD'
    return render('invoice',title,'<table><thead><tr><th>Item</th><th>Qty</th><th>Unit JOD</th><th>Amount</th></tr></thead><tbody>'+detail.join('')+'</tbody></table><strong>'+result+'</strong>Draft only · excludes tax',brand,signal,result)
  }
  check(id==='finance.variance'||id==='finance.margin','Unsupported operation.')
  const budget=id==='finance.variance'
  let total=0
  const data=rows.map(([label,a,b])=>{
    const first=fils(a),second=fils(b),delta=second-first
    total+=delta
    const divisor=budget?first:second
    return [label,jod(first),jod(second),delta/1000,divisor?Number((100*delta/divisor).toFixed(2)):'N/A']
  })
  return csv([budget?['Category','Planned','Actual','Over JOD','Variance %']:['Item','Cost','Price','Profit JOD','Margin %'],...data],
    budget?'Actual minus planned = '+jod(total)+' JOD.':data.map(row=>row[0]+' · '+row[3]+' JOD · '+row[4]+(row[4]==='N/A'?'':'%')).join('\n'))
}

export async function inspectRepository(repo:string,signal:AbortSignal,audit:(step:string,status?:number,elapsedMs?:number)=>void){
  const label='GitHub public repository metadata'
  const url='https://api.github.com/repos/'+repo
  const start=performance.now()
  audit(label)
  try{
    const response=await fetch(url,{headers:{Accept:'application/vnd.github+json','User-Agent':'VISION-Studio'},redirect:'error',
      signal:AbortSignal.any([signal,AbortSignal.timeout(9000)])})
    audit(label,response.status,Math.round(performance.now()-start))
    check(response.ok,'GitHub returned HTTP '+response.status+'. Check public access and rate limits.')
    const bytes=await response.arrayBuffer()
    check(bytes.byteLength<=128000,'Repository metadata exceeded the limit.')
    const r=JSON.parse(Buffer.from(bytes).toString('utf8'))
    check(r.private===false&&typeof r.full_name==='string'&&r.full_name.toLowerCase()===repo.toLowerCase()&&Number.isSafeInteger(r.id)&&
      typeof r.default_branch==='string'&&typeof r.archived==='boolean'&&Number.isSafeInteger(r.open_issues_count)&&Number.isFinite(Date.parse(r.pushed_at)),
      'Repository metadata did not match this request.')
    return json({source:url,checkedAt:new Date().toISOString(),id:r.id,name:r.full_name,branch:r.default_branch,archived:r.archived,
      pushed:r.pushed_at,language:r.language,openIssuesIncludingPullRequests:r.open_issues_count},
      r.full_name+' · '+r.default_branch+' · '+(r.language??'No primary language')+' · '+(r.archived?'Archived':'Not archived')+' · last push '+r.pushed_at)
  }catch(error){
    signal.throwIfAborted()
    if(error instanceof RequestError)throw error
    throw new RequestError('GitHub metadata unavailable. No repository was verified.',502)
  }
}
