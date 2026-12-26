import {chromium} from '@playwright/test'
import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import type {Task} from '../src/contracts/execution.ts'
import {dinars,mailbox,brand} from '../src/contracts/project.ts'
import {hash,ExecutionStorage} from './storage.ts'
const e=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export async function produce(t:Task){
  const p=t.project!,b=p.brief!,tech=p.technical!,c=p.campaign
  const ref=t.taskId.substring(0,8).toUpperCase()
  const picture='data:image/png;base64,'+readFileSync('demo/tin.png').toString('base64')
  const font='data:font/ttf;base64,'+readFileSync('public/plex-arabic.ttf').toString('base64')
  const style=`@font-face{font-family:plex;src:url(${font})}
    *{box-sizing:border-box} @page{margin:0;size:900px 1200px}
    html,body{margin:0;font-family:plex,sans-serif;color:#18342f;direction:rtl}
    article{width:900px;height:1200px;position:relative;background:#faf9f4;padding:45px 66px;break-after:page}
    article:last-child{break-after:auto}
    header,footer,.row,.sum,.step{display:flex;align-items:center;justify-content:space-between}
    header{padding-bottom:24px;border-bottom:2px solid #18342f;font-size:24px}header i{display:inline-block;width:24px;height:24px;border-radius:50%;border:6px solid #dd643b;vertical-align:middle;margin-left:9px}
    small,footer{font-size:17px;color:#536960}small{direction:ltr;letter-spacing:1px}footer{position:absolute;bottom:35px;left:66px;right:66px;border-top:1px solid #c8cfc4;padding-top:18px}
    .eyebrow{color:#b24526;font-size:20px;margin-top:30px}
    h1,h2,p{font-weight:400;margin:0}h1{font-size:57px;line-height:1.48;letter-spacing:-1px}h2{font-size:25px}
    p{font-size:20px;color:#4c625b;line-height:1.65}
    .rows{margin-top:28px;border-top:2px solid #1d3831}
    .row{border-bottom:1px solid #d4d9cc;padding:13px 0;min-height:89px;font-size:26px}
    .row p{font-size:17px}.row span{font-size:26px;direction:ltr}
    .sum{padding:15px 26px;color:#fffaf0;background:#193b33;margin:22px 0;font-size:22px}
    .sum b{font-size:41px;font-weight:400;direction:ltr}
    .step{justify-content:flex-start;gap:28px;border-top:1px solid #cdd8d0;padding:14px 0}
    .step em{font-style:normal;color:#ae4626;font-size:24px;min-width:148px}
    .call{margin:21px 0 0;background:#e9eee4;padding:22px 26px}
    .campaign{display:grid;grid-template-columns:1fr 316px;gap:30px;margin:27px 0}.campaign img{width:100%;height:325px;object-fit:cover}
    .campaign h2{font-size:33px;margin:16px 0}.campaign p{font-size:22px}
    .art{width:1080px;height:1350px;position:relative;overflow:hidden;background:#301c15;color:#fffaee}
    .art img{width:100%;height:100%;object-fit:cover}.art .shade{position:absolute;inset:0;background:linear-gradient(180deg,#33160545,transparent 31%,transparent 51%,#29120565 69%,#241106f5)}
    .art .copy{position:absolute;left:66px;right:66px;bottom:65px}
    .art .headline{font-size:84px;line-height:1.35;margin-bottom:15px}
    .art .caption{font-size:35px;line-height:1.5;color:#fff1db;max-width:930px}
    .art .logo{position:absolute;top:53px;right:66px;font-size:104px;line-height:1.4}
    .art .latin{position:absolute;top:83px;left:66px;font:22px Arial;letter-spacing:5px;direction:ltr;border-top:2px solid;padding-top:17px}
    .art .cta{font-size:31px;margin-top:31px;padding-top:22px;border-top:2px solid #fff7e7;display:flex;justify-content:space-between}
    .art .cta span{font-size:26px;color:#fce3b9}
  `
  const page=(num:number,label:string,heading:string,body:string)=>`<article>
    <header><div><i></i>${brand}</div><small>MADAR &nbsp; / &nbsp; ${ref}</small></header>
    <div class="eyebrow">${label} &nbsp; / &nbsp; استوديو طِين</div><h1>${heading}</h1>${body}
    <footer><span>مدار الرقمية &nbsp; · &nbsp; عمّان، الأردن</span><small>0${num} &nbsp; / &nbsp; 0${c?3:2}</small></footer>
  </article>`
  const rows=p.selected!.map(id=>p.rates!.find(x=>x.code===id)!)
  if(rows.reduce((a,x)=>a+x.fils,0)!==p.total||p.total>b.budget)throw Error('خطأ في مجموع البنود.')
  const quotation=page(1,'عرض السعر',c?'المتجر وحملة الإطلاق':'المتجر الإلكتروني',`
    <p>مدة التنفيذ ${b.days} يومًا من استلام المتطلبات &nbsp; · &nbsp; الأسعار بالدينار الأردني</p>
    <div class="rows">${rows.map(x=>`<div class="row"><div><h2>${e(x.name)}</h2><p>${e(x.detail)}</p></div><span>${dinars(x.fils)}</span></div>`).join('')}</div>
    <div class="sum">إجمالي الخدمات<b>${dinars(p.total)} JOD</b></div>
    <p>المتبقّي من الميزانية البالغة ${dinars(b.budget)} د.أ هو ${dinars(b.budget-p.total)} د.أ. لا يشمل العرض رسوم الاستضافة والنطاق واشتراكات المنصة وشراء المساحات الإعلانية. لا نلتزم بمصروف إضافي دون موافقتكم.</p>`)
  const scope=page(2,'نطاق العمل','من التجهيز إلى التسليم',`
    <p>متجر عربي على منصة ${e(tech.platform)} بقالب جاهز متجاوب، مع الدفع عند الاستلام. لا يشمل النطاق بوابة دفع إلكتروني أو تكاملًا برمجيًا مخصصًا.</p>
    <div style="margin-top:34px">${tech.stages.map(x=>`<div class="step"><em>يوم ${x.from} إلى ${x.to}</em><div><h2>${x.title}</h2><p>${x.detail}</p></div></div>`).join('')}</div>
    <div class="call"><h2>متطلبات البدء</h2><p>${e(tech.constraint)}</p><h2>معيار القبول</h2><p>${e(tech.acceptance)}</p></div>`)
  const campaign=c?page(3,'خطة التسويق',e(c.angle),`<p>${e(c.channel)} &nbsp; · &nbsp; الجمهور المستهدف &nbsp; / &nbsp; ${e(c.audience)}</p>
    <div class="campaign"><div><div class="eyebrow">نص الإعلان المقترح</div><h2>${e(c.headline)}</h2><p>${e(c.caption)}</p><h2>${e(c.action)} ←</h2></div><img src="${picture}"></div>
    <div class="step"><em>قبل الإطلاق</em><p>لقطة مقرّبة لتفاصيل الخزف وسؤال للجمهور عن اللون الذي يناسب بيوتهم. نتابع الردود وحفظ المنشور.</p></div>
    <div class="step"><em>يوم الإطلاق</em><p>نشر إعلان المجموعة بعد اعتمادكم، مع رابط إلى صفحة المزهريات وقياس زيارات المنتجات.</p></div>
    <div class="step"><em>بعد الإطلاق</em><p>اقتراح متابعة أداء الزيارات والإضافة إلى السلة خلال الأسبوع التالي. النشر وإدارة الحساب بيد فريقكم.</p></div>`):''
  const browser=await chromium.launch({headless:true,args:['--disable-gpu']})
  try{
    const tab=await browser.newPage({viewport:{width:1080,height:1350},javaScriptEnabled:true})
    await tab.route('**/*',route=>route.abort())
    async function load(content:string){
      await tab.setContent('<!doctype html><html lang="ar" dir="rtl"><meta charset="UTF-8"><style>'+style+'</style><body>'+content+'</body></html>')
      await tab.evaluate(async()=>{await document.fonts.ready})
    }
    await load(quotation+scope+campaign)
    const pages=await tab.locator('article').evaluateAll(nodes=>nodes.map(node=>{
      const foot=node.querySelector('footer')!
      const last=foot.previousElementSibling as HTMLElement
      if(last.getBoundingClientRect().bottom>foot.getBoundingClientRect().top-6){
        const factor=(foot.offsetTop-52)/(last.offsetTop+last.offsetHeight-40)
        for(const n of node.children)if(n!==foot)(n as HTMLElement).style.zoom=String(Math.max(.82,factor))
      }
      return [...node.children].filter(n=>n!==foot).every(n=>n.getBoundingClientRect().bottom<foot.getBoundingClientRect().top-3)
    }))
    if(!pages.every(Boolean))throw Error('تجاوز نص العرض المساحة المخصصة. راجع المحتوى.')
    const pdf=await tab.pdf({preferCSSPageSize:true,printBackground:true})
    const output=[{name:'Madar-'+ref+'.pdf',mime:'application/pdf',bytes:pdf}]
    if(c){
      await load(`<section class="art"><img src="${picture}"><div class="shade"></div><div class="logo">طِين</div><div class="latin">TIN &nbsp; / &nbsp; AMMAN</div>
        <div class="copy"><div class="headline">${e(c.headline)}</div><div class="caption">${e(c.caption)}</div>
        <div class="cta">${e(c.action)} &nbsp; ← <span>خزف يدوي &nbsp; / &nbsp; عمّان</span></div></div></section>`)
      await tab.evaluate(()=>{for(const [k,h] of [['headline',134],['caption',116]] as const){
        const el=document.querySelector<HTMLElement>('.'+k)!
        while(el.offsetHeight>h&&parseFloat(getComputedStyle(el).fontSize)>30)el.style.fontSize=(parseFloat(getComputedStyle(el).fontSize)-2)+'px'
      }})
      output.push({name:'Tin-'+ref+'.png',mime:'image/png',bytes:await tab.screenshot()})
    }
    return output
  }finally{await browser.close()}
}
export async function deliver(t:Task,store:ExecutionStorage):Promise<{id:string;count:number}>{
  const p=t.project!
  if(p.destination!==mailbox||!p.message||p.history.at(-1)?.stage!=='delivery'||p.history.at(-1)?.action!=='accept')throw Error('الإرسال غير معتمد.')
  const key=hash(t.companyId+':'+t.taskId)
  const files=t.artifacts.map(a=>{
    const item=store.artifact(t.companyId,a.artifactId)
    if(!item||hash(item.bytes)!==a.digest||item.record.taskId!==t.taskId)throw Error('تغيّر المرفق.')
    return {name:a.name,digest:a.digest,mime:a.mediaType,data:Buffer.from(item.bytes).toString('base64')}
  })
  if(!files.length)throw Error('لا توجد مرفقات.')
  const payload={key,subject:'عرض مدار الرقمية لمتجر طِين',message:p.message,files}
  const result=await new Promise<string>((resolve,reject)=>{
    const proc=spawn('python',['-X','utf8','scripts/project-tools.py','send'],{windowsHide:true,timeout:20000,
      env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,USERPROFILE:process.env.USERPROFILE}})
    let text=''
    proc.stdout.on('data',b=>text+=b)
    proc.stderr.resume()
    proc.on('error',reject);proc.stdin.on('error',reject)
    proc.on('close',code=>code===0?resolve(text):reject(Error('تعذّر تأكيد الاستلام. افحص صندوق الاختبار قبل إعادة الإرسال.')))
    proc.stdin.end(JSON.stringify(payload))
  })
  const r=JSON.parse(result)
  if(r.id!==key||r.count!==files.length)throw Error('تعذّرت مطابقة المرفقات.')
  return {id:key,count:r.count}
}
