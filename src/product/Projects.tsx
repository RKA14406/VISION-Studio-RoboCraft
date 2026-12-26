import {useEffect,useRef,useState} from 'react'
import {Studio} from '../app/Studio'
import {executionAPI} from '../app/executionClient'
import {useStudio} from '../studio/store'
import type {ExecutionSnapshot,Task,Artifact} from '../contracts/execution'
import {taskActive} from '../contracts/execution'
import {departments,stageNames,dinars,requestExample} from '../contracts/project'
import type {Department,Project} from '../contracts/project'
import {Icon} from '../ui/Icons'
import {errorText} from './shared'
import './projects.css'

function Files({files,show}:{files:Artifact[];show:(a:Artifact)=>void}){
  return <div className="pr-files">{files.map(f=><div key={f.artifactId}>
    <button onClick={()=>show(f)}><Icon name="layers"/>{f.kind==='poster'?'إعلان الإطلاق':'عرض السعر والخطة'} <small>{f.kind==='poster'?'PNG':'PDF'}</small></button>
    <a href={executionAPI.artifact(f.artifactId)} aria-label={'تنزيل '+f.name} download={f.name}>↓</a></div>)}</div>
}
function Quote({p}:{p:Project}){
  return <><div className="pr-rows">{p.selected?.map(k=>{
    const item=p.rates!.find(r=>r.code===k)!
    return <div key={k}><span>{item.name}{['photo','training'].includes(k)&&<em>اختياري</em>}</span><b>{dinars(item.fils)}</b></div>
  })}</div>
  <div className="pr-sum"><div>الإجمالي بالدينار <strong>{dinars(p.total!)}</strong></div>
    <div>المتبقي من الميزانية <strong>{dinars(p.brief!.budget-p.total!)}</strong></div></div>
  {p.previous&&<p className="pr-change">حُذف بند «{p.previous.removed}» وانخفض العرض من {dinars(p.previous.total)} إلى {dinars(p.total!)} دينارًا.</p>}</>
}
const label={plan:'اعتماد خطة العمل',scope:'اعتماد عرض السعر',creative:'اعتماد التصميم وإنتاج الملفات',delivery:'إرسال إلى صندوق الاختبار'}
function Content({t,show}:{t:Task;show:(a:Artifact)=>void}){
  const p=t.project!,s=p.stage
  if(s==='stopped')return <p role="alert">{p.error||t.result}</p>
  if(s==='plan')return <>
    <p>{p.plan!.summary}</p>
    {p.plan!.steps.map(x=><section key={x.team} className="pr-step"><b>{departments[x.team]}</b><span>{x.objective}</span></section>)}
    <p className="pr-note">الأدوات المسموحة &nbsp;·&nbsp; معرفة الشركة، قائمة الأسعار، الحاسبة، إعداد المستندات والتصميم. الاستدلال محلي بلا رسوم. الإرسال يحتاج موافقة مستقلة.</p></>
  if(s==='scope')return <>
    <Quote p={p}/>
    <p>قائمة أسعار مدار &nbsp;·&nbsp; {p.technical?.platform} &nbsp;·&nbsp; الدفع عند الاستلام</p>
    {p.previous&&<p>{p.plan?.summary}</p>}
    <details><summary>راجع الجدول التنفيذي</summary>{p.technical?.stages.map(v=><p key={v.from}>يوم {v.from} إلى {v.to} &nbsp;·&nbsp; {v.title}</p>)}</details>
    <p className="pr-note">الاشتراكات وميزانية شراء الإعلانات خارج العرض. لا يتم تحصيل أي مبلغ.</p>
  </>
  if(s==='creative'&&p.campaign)return <>
    <p>إعلان المجموعة &nbsp;·&nbsp; {p.campaign.channel} &nbsp;·&nbsp; {p.campaign.audience}</p>
    <div className="pr-concept"><img src="/api/employee/project-photo" alt="صورة الكتالوج لمزهريات طِين"/><div><small>النص المقترح</small><h2>{p.campaign.headline}</h2><p>{p.campaign.caption}</p><b>{p.campaign.action} ←</b></div></div>
    <p>صورة من كتالوج العميل &nbsp;·&nbsp; تصميم محلي بمقاس 1080 × 1350</p><p className="pr-note">تكلفة التوليد الخارجي صفر. هذه الموافقة لإنتاج الملفات، ولا تنشر الإعلان.</p></>
  if(s==='done'||s==='delivery'||s==='sending')return <>
    {p.receipt&&<div className="pr-success"><Icon name="check" size={26}/>وصلت الرسالة وطابقت جميع المرفقات النسخة المعتمدة.</div>}
    <div className="pr-to">صندوق اختبار معزول <bdi>{p.destination}</bdi></div>
    <Files files={t.artifacts} show={show}/>
    <div className="pr-letter"><strong>عرض مدار الرقمية لمتجر طِين</strong><p>{p.message}</p></div>
    <details><summary>تفاصيل المبلغ والبنود</summary><Quote p={p}/></details>
    {p.receipt&&<p className="pr-note">إيصال الاستلام &nbsp; <bdi>{p.receipt.id.slice(0,10).toUpperCase()}</bdi> &nbsp; · &nbsp; {new Date(p.receipt.verifiedAt).toLocaleTimeString('ar-JO')}</p>}</>
  return <><p>{t.label}</p><div className="pr-log" aria-live="polite">{t.events.filter(e=>['task.delegated','task.child-returned','external.requested','approval.rejected','task.queued','model.requested'].includes(e.type)).slice(-5).reverse().map((e,j)=><div className={!j?'current':''} key={e.eventId}><i/>{e.summary}</div>)}</div></>
}
function Preview({f,close}:{f:Artifact;close:()=>void}){
  const [url,setUrl]=useState(''),[error,setError]=useState('')
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const d=ref.current!;d.showModal()
    let closed=false,objectUrl=''
    void fetch(executionAPI.artifact(f.artifactId)).then(async r=>{
      if(!r.ok)throw Error()
      const blob=await r.blob()
      if(!closed){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl)}
    }).catch(()=>setError('تعذّر فتح المرفق.'))
    return()=>{closed=true;URL.revokeObjectURL(objectUrl);d.close()}
  },[f.artifactId])
  return <dialog className="pr-preview" ref={ref} onCancel={close}>
    <header><button onClick={close}>عودة إلى المشروع</button><strong>{f.name}</strong><a href={executionAPI.artifact(f.artifactId)} download={f.name}>تنزيل الملف ↓</a></header>
    {error||!url?<p>{error||'جارٍ فتح الملف'}</p>:f.kind==='poster'?<img src={url} alt="التصميم النهائي"/>:<iframe title="العرض النهائي" src={url+'#toolbar=0&view=FitH'}/>}</dialog>
}
export function Projects({snapshot,id,go}:{snapshot:ExecutionSnapshot;id?:string;go:(route:string)=>void}){
  const jobs=snapshot.tasks.filter(x=>x.project)
  const t=id==='new'?undefined:jobs.find(x=>x.taskId===id)??jobs[0]
  const p=t?.project
  const [goal,setGoal]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const [file,setFile]=useState<Artifact>(),[history,setHistory]=useState(false)
  const selection=useStudio(s=>s.selectedRobot)
  const panel=useRef<HTMLDivElement>(null)
  const req=useRef(crypto.randomUUID())
  const staff=snapshot.employees.filter(x=>x.departmentId.startsWith('madar-'))
  const children=snapshot.tasks.filter(x=>x.parentTaskId===t?.taskId&&t)
  const working=children.find(x=>taskActive(x.status))?.employeeId??(t?.status==='running'?t.employeeId:'')
  function focus(robotId:string){
    const st=useStudio.getState()
    if(robotId)st.selectRobot(robotId,false)
    else st.selectRoom('hub')
    st.camera(robotId?'focusRobot':'reset')
  }
  useEffect(()=>{
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const dept=staff.find(x=>x.employeeId===working)?.robotId
    if(dept)focus(dept)
    else if(p?.review||p?.stage==='done')focus('')
  },[working,p?.stage])
  useEffect(()=>{panel.current?.scrollTo(0,0)},[p?.stage,history])
  async function act(action:string){
    if(busy)return
    setBusy(true);setError('')
    try{
      if(action==='new'){
        const res=await executionAPI.startProject(goal,req.current)
        go('projects/'+res.taskId)
      }else if(t&&p?.review)await executionAPI.reviewProject(t.taskId,p.review.digest,action)
    }catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  const canRemove=p?.stage==='scope'&&p.selected?.some(k=>k==='photo'||k==='training')
  const waiting=p?.review&&t?.status==='approval'
  return <div className="pr" lang="ar">
    <header dir="rtl"><div><small>مشاريع العملاء &nbsp; / &nbsp; {snapshot.company?.name}</small><h1>متجر طِين {p?.brief?.campaign===false?'':'وحملة الإطلاق'}</h1></div>
      <div>{jobs.length>0&&<button onClick={()=>setHistory(!history)}>{history?'العودة':'سجل المشاريع'}</button>}
        {t&&!taskActive(t.status)&&<button onClick={()=>{setGoal('');setHistory(false);req.current=crypto.randomUUID();go('projects/new')}}>مشروع جديد ＋</button>}</div></header>
    <div className="pr-grid">
      <div className="pr-scene"><Studio officeControls={<div className="pr-cam">
        <button aria-label="عرض الشركة" onClick={()=>focus('')}><Icon name="hub"/></button>
        {(['rotateLeft','rotateRight','zoomIn','zoomOut'] as const).map((action,j)=><button key={action} aria-label={action} onClick={()=>useStudio.getState().camera(action)}><Icon name={['left','right','plus','minus'][j]}/></button>)}</div>}/>
        <div className="pr-roster" dir="rtl">{staff.map(emp=>{
          const dept=emp.departmentId.slice(6) as Department
          const completed=children.find(v=>v.employeeId===emp.employeeId&&v.status==='completed')
          return <button key={emp.employeeId} aria-pressed={selection===emp.robotId} onClick={()=>focus(selection===emp.robotId?'':emp.robotId)}
            className={working===emp.employeeId?'live':''}><i/>{departments[dept]} · {emp.name}<span>{working===emp.employeeId?'قيد العمل':completed?'أُنجزت المهمة':dept==='strategy'&&waiting?'ينتظر القرار':'متاح'}</span></button>
        })}</div>
      </div>
      <aside dir="rtl"><div className="pr-body" ref={panel}>
        {history?<><h2>سجل المشاريع</h2>{jobs.map(v=><button className="pr-previous" key={v.taskId} onClick={()=>{go('projects/'+v.taskId);setHistory(false)}}>{v.label}<small>{stageNames[v.project!.stage]} · {new Date(v.createdAt).toLocaleString('ar-JO')}</small></button>)}</>:
        !p||!t?<><small>مشروع جديد &nbsp;·&nbsp; شركة تجريبية</small><h2>ماذا طلب العميل؟</h2>
          <p>استوديو طِين في عمّان يصنع مزهريات خزفية يدوية. صور القطع وتفاصيلها متاحة لفريق مدار.</p>
          <label htmlFor="pr-goal">رسالة العميل</label><textarea id="pr-goal" dir="auto" maxLength={480} rows={5} value={goal} onChange={e=>{setGoal(e.target.value);req.current=crypto.randomUUID()}}/>
          <button className="pr-link" onClick={()=>{setGoal(requestExample);req.current=crypto.randomUUID()}}>استخدام مثال جاهز</button>
          <p className="pr-note">يبدأ مدير العمليات بتحليل الطلب فقط. ستراجع الخطة والتكلفة والتصميم قبل إرسال أي ملف.</p></>:
          <><small>{waiting?'بانتظار قرارك':p.receipt?'إيصال مؤكّد':'حالة المشروع'} &nbsp;·&nbsp; {dinars(p.brief!.budget)} دينار &nbsp; / &nbsp; {p.brief!.days} يومًا</small>
          <h2>{stageNames[p.stage]}</h2><Content t={t} show={setFile}/></>}
      </div>
      {!history&&<div className="pr-actions">
        {error&&<p role="alert">{error}</p>}
        {!t?<button className="primary" disabled={busy||!goal.trim()} onClick={()=>void act('new')}>تحليل الطلب وتوزيع المهام ←</button>:waiting&&p?<><button disabled={busy} className="primary" onClick={()=>void act('accept')}>{label[p.stage as keyof typeof label]}</button>
        {canRemove&&<button disabled={busy} className="change" onClick={()=>void act('remove')}>حذف الإضافة وإعادة التسعير</button>}
        <button disabled={busy} onClick={()=>void act('decline')}>رفض وإيقاف</button></>:<button onClick={()=>go('company')}>إدارة الشركة ←</button>}
      </div>}</aside>
    </div>
    {file&&<Preview f={file} close={()=>setFile(undefined)}/>}
  </div>
}
