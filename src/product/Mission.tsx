import {businessCatalog,github,isBusiness} from '../contracts/business'
import type {MissionPlan} from '../contracts/execution'
import {staffName} from './StaffActions'
import {taskTitle} from './shared'
import {tr} from '../ui/locale'
import {useRef,useState} from 'react'
import {executionAPI,useExecution} from '../app/executionClient'
import {taskActive,type CapabilityId,type Employee,type ExecutionSnapshot,type ToolArgs} from '../contracts/execution'
import {Icon} from '../ui/Icons'
import {money,abilityAvailable,abilityInfo,Button,errorText} from './shared'
import {t} from './language'

const local=['data-bi.calculate-metric','knowledge-management.retrieve-knowledge','documents-productivity.draft-document','media-production.render-design','media-production.compose-reel']
function argsFor(operation:string,data:FormData):ToolArgs{
  const val=(name:string)=>String(data.get(name)??'').trim()
  const title=val('title')
  if(isBusiness(operation))return {title,source:val('source')}
  switch(operation){
    case local[0]:return {quantity:Number(val('quantity')),unitCostMinor:Math.round(Number(val('price'))*1000),fixedCostMinor:Math.round(Number(val('fee'))*1000)}
    case local[1]:return {query:val('query')}
    case local[2]:return {title,body:val('body')}
    default:return {title,caption:val('caption'),endCaption:val('endCaption')}
  }
}
export function manualTools(person:Employee,snapshot:ExecutionSnapshot){
  return person.grantedCapabilities.filter(id=>(local.includes(id)||isBusiness(id))&&abilityAvailable(id,snapshot,person))
}
export function modelReady(person:Employee,s:ExecutionSnapshot){
  const model=s.availability.model
  return !!person.model&&person.model===model.id&&model.status==='available'&&person.executionBudget.maxCostMicrousd>0&&(!model.runtimeAdapter||model.runtimeAdapter===person.runtimeAdapter)
}
export function Mission({snapshot,employee,select,inspect,hire}:{snapshot:ExecutionSnapshot;employee?:Employee;select:(e?:Employee)=>void;inspect:(id:string)=>void;hire:()=>void}){
  const [choice,setChoice]=useState<{id:string;tool:CapabilityId|null}>()
  const choose=(tool:CapabilityId|null)=>setChoice({id:employee?.employeeId??'',tool})
  const operation=choice&&choice.id===employee?.employeeId?choice.tool:null
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [prompt,setPrompt]=useState('')
  const [modelRoute,route]=useState(false)
  const [source,setSource]=useState('')
  const [plan,setPlan]=useState<MissionPlan>()
  const request=useRef(crypto.randomUUID())
  const lastEmployee=useRef(employee?.employeeId)
  const change=()=>{setPlan(undefined);request.current=crypto.randomUUID();setError('')}
  const available=employee?manualTools(employee,snapshot):[]
  const tool=operation&&available.includes(operation)?operation:null
  const ready=employee&&modelReady(employee,snapshot)
  const active=snapshot.tasks.find(item=>taskActive(item.status)&&!item.parentTaskId)
  if(!snapshot.employees.length)return <div className="os-composer"><Button kind="primary" icon="plus" onClick={hire}>{t('Hire your first employee','وظّف أول عضو في الفريق')}</Button></div>
  return <form className="os-composer" onInput={change} onSubmit={async e=>{
    e.preventDefault()
    if(active||busy)return
    if(!employee){
      if(!prompt.trim())return
      const input={objective:prompt,source:modelRoute?'':source,...(modelRoute?{strategy:'model' as const}:{})}
      setBusy(true);setError('')
      try{
        if(!plan){
          const next=await executionAPI.preview(input)
          if(useExecution.getState().snapshot?.companyId===snapshot.companyId)setPlan(next)
        }else{
          const result=await executionAPI.runMission(input,plan.digest,request.current)
          if(useExecution.getState().snapshot?.companyId!==snapshot.companyId)return
          change();setPrompt('');setSource('');route(false);inspect(result.taskId)
        }
      }catch(err){setError(errorText(err));setPlan(undefined)}finally{setBusy(false)}
      return
    }
    if(!tool&&(!ready||!prompt.trim()))return
    const form=e.currentTarget
    if(lastEmployee.current!==employee.employeeId){change();lastEmployee.current=employee.employeeId}
    const common={employeeId:employee.employeeId,requestId:request.current}
    setBusy(true)
    try{
      const result=await executionAPI.submit(tool?{...common,mode:'local-tool',operationId:tool,args:argsFor(tool,new FormData(form))}:
        {...common,mode:'model',prompt:prompt.trim(),expectedOutputs:[]})
      if(useExecution.getState().snapshot?.companyId!==snapshot.companyId)return
      inspect(result.taskId);change();choose(null);setPrompt('')
    }catch(err){setError(errorText(err))}finally{setBusy(false)}
  }}>
    {!employee&&!active&&<div className="os-plan">
      {plan?.modelRoute?<><strong>{staffName(snapshot,plan.leadId)} · {plan.modelRoute.model}</strong>
        <small>{t('AI plans during execution · spending limit','تخطيط بالذكاء الاصطناعي عند التنفيذ · حد الإنفاق')} {money(plan.modelRoute.limit)} · {t('Up to four subtasks · 18 requests · 4 minutes','حتى ٤ مهام فرعية · ١٨ طلباً · ٤ دقائق')}</small>
        <small>{plan.modelRoute.tools.map(id=>tr(abilityInfo[id].label)).join(' · ')}</small>
        <button type="button" className="wf-link" onClick={()=>{route(false);change()}}>{t('Use local planning','استخدام التخطيط المحلي')}</button></>:plan?<><div className="os-line"><strong className="os-plan-label">{t('Execution plan','خطة التنفيذ')} · {staffName(snapshot,plan.leadId)}</strong>
        <small>{t('Local rules · $0 model cost · no writes','قواعد محلية · دون تكلفة نموذج أو نشر خارجي')}</small></div>
        <ol className="os-steps plan-review">{plan.steps.map((step,i)=><li key={step.operationId}><b>{i+1}</b>
          <span>{tr(abilityInfo[step.operationId].label)}<small>{staffName(snapshot,step.employeeId)}</small></span>
          {step.approval&&<small>{tr('Approval')}</small>}</li>)}</ol>
        {plan.steps.length>1&&<small>{t('Each step waits for a receipt. Coordinator policies apply to discovery and every delegation.','تنتظر كل خطوة إيصالاً وتُطبّق سياسات المنسق على البحث والتفويض.')}</small>}
      </>:<>
        {snapshot.employees.some(p=>modelReady(p,snapshot))&&<label><input type="checkbox" disabled={busy} checked={modelRoute} onChange={e=>{route(e.target.checked);change()}}/> {t('Use configured AI · model charges may apply','استخدام النموذج المهيأ · قد تُطبق رسوم')}</label>}
        {!modelRoute&&<details><summary>{t('Local rules · supporting data & examples','قواعد محلية · بيانات وأمثلة')}</summary>
        <small>{t('Try “Calculate 8 units at 2.50 JOD plus 3 JOD” or “Create a chart” with CSV pasted below. For GitHub, enter “Inspect GitHub owner/repository”.','جرّب «احسب 8 × 2.50» أو «مخطط بياني» مع لصق جدول CSV أدناه.')}</small>
        <textarea rows={3} dir="auto" maxLength={6000} disabled={busy} aria-label={t('Supporting data','بيانات مساندة')} placeholder={t('Optional · CSV, records or report content','اختياري · جدول أو سجلات أو نص تقرير')} value={source} onChange={e=>setSource(e.target.value)}/>
      </details>}</>}
    </div>}
    {tool&&<fieldset disabled={busy} className="os-arguments" key={tool}>
      <legend>{tool===github?t('External read · approval required','قراءة خارجية بموافقة'):t('Manual tool · no model call','أداة يدوية دون استدعاء النموذج')}</legend>
      {isBusiness(tool)?<>
        <label>{t('Title or topic','العنوان أو الموضوع')}<input required name="title" maxLength={100} defaultValue={tool===github?'GitHub':''}/>
          <small>{tr(businessCatalog[tool].detail)}</small></label>
        <label>{t('Input','البيانات')}<textarea rows={4} dir="auto" name="source" required maxLength={6000} placeholder={businessCatalog[tool].sample}/></label>
      </>:tool===local[0]?<>
        <label>{t('Unit price (JOD)','سعر الوحدة بالدينار')}<input required name="price" type="number" min="0" max="1000" step=".001"/></label>
        <label>{t('Quantity','الكمية')}<input required name="quantity" type="number" min="1" max="100"/></label>
        <label>{t('Fixed cost (JOD)','تكلفة ثابتة بالدينار')}<input required name="fee" type="number" min="0" max="1000" step=".001" defaultValue="0"/></label>
      </>:tool===local[1]?<label>{t('Search approved facts','البحث في المعرفة المعتمدة')}<input required name="query" maxLength={140}/></label>:<>
        <label>{t('Title','العنوان')}<input required name="title" maxLength={tool===local[2]?100:65}/></label>
        {tool===local[2]?<label>{t('Report text','نص التقرير')}<textarea required name="body" maxLength={3000}/></label>:<>
          <label>{t('Caption','الوصف')}<input required name="caption" maxLength={65}/></label>
          <label>{t('Closing line','سطر الختام')}<input required name="endCaption" maxLength={65}/></label></>}
      </>}
    </fieldset>}
    {error&&<div role="alert" className="wf-error">{error}</div>}
    {active?<button type="button" className="wf-link" onClick={()=>inspect(active.taskId)}>{t('Current mission','المهمة الحالية')} · {taskTitle(active)}</button>:
      employee&&!ready&&!tool&&<small>{available.length?t('AI unavailable · Choose a granted tool','الذكاء الاصطناعي غير متاح · اختر أداة مصرح بها'):t('AI unavailable · Review employee access','راجع صلاحيات الموظف لتفعيل الأدوات')}</small>}
    <div className="os-input">
      {employee&&<select disabled={busy} aria-label={t('Execution mode','طريقة التنفيذ')} value={tool??''} onChange={e=>{change();choose(e.target.value as CapabilityId||null)}}>
        <option value="">{t('Objective','الهدف')}</option>
        {available.map(id=><option value={id} key={id}>{tr(abilityInfo[id].label)}</option>)}
      </select>}
      {!tool&&<textarea rows={1} dir="auto" maxLength={employee?1500:1000} value={prompt} disabled={busy} onChange={e=>setPrompt(e.target.value)}
        aria-label={t('Objective','الهدف')} placeholder={t('Describe an objective for your company…','صف هدفاً لشركتك…')}/>}
      <select disabled={busy} value={employee?.employeeId??''} aria-label={t('Assign to','تكليف')} onChange={e=>{
        change();choose(null);select(snapshot.employees.find(p=>p.employeeId===e.target.value)!)
      }}>
        <option value="">{t('Company','الشركة')}</option>
        {snapshot.employees.map(p=><option key={p.employeeId} value={p.employeeId}>{staffName(snapshot,p.employeeId)}</option>)}
      </select>
      {!employee?<button className="os-submit" type="submit" disabled={busy||!!active||!prompt.trim()}>{busy?'…':plan?t('Run mission','تشغيل المهمة'):t('Plan mission','تخطيط المهمة')}</button>:
      <button type="submit" aria-label={tool?t('Run tool','تشغيل الأداة'):t('Assign task','إسناد مهمة')} disabled={busy||!!active||!employee||(!tool&&(!ready||!prompt.trim()))}><Icon name="right" size={20}/></button>}
    </div>
  </form>
}
