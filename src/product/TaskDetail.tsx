import {t} from './language'
import {staffName} from './StaffActions'
import {taskTitle} from './shared'
import {Deliverable} from './Deliverable'
import {tr} from '../ui/locale'
import { useState } from 'react'
import { capabilityCatalog,capabilityIds,taskActive } from '../contracts/execution'
import type { ExecutionEvent,ExecutionSnapshot,Task } from '../contracts/execution'
import { executionAPI } from '../app/executionClient'
import { Icon } from '../ui/Icons'
import { abilityInfo, Button, date, errorText, money, outputLabels, PageTitle, Status } from './shared'
import { TaskRows } from './Tasks'
import { ApprovalCard } from './Approvals'

export function eventText(event:ExecutionEvent){
  if(event.type==='tool.completed'||event.type==='tool.invoked'){
    const id=capabilityIds.find(id=>capabilityCatalog[id].label===event.summary)
    if(id)return tr(abilityInfo[id].label)+(event.type==='tool.completed'?tr(' · finished'):tr(' · started'))
  }
  const labels:Partial<Record<ExecutionEvent['type'],string>>={
    'task.queued':tr('Task assigned'), 'task.started':tr('Employee started work'), 'task.received':tr('Coworker started the subtask'),
    'task.child-returned':tr('Coworker returned their result'), 'approval.required':tr('Waiting for your approval'),
    'approval.granted':tr('You approved the proposed action'), 'approval.rejected':tr('The proposed action was declined'),
    'task.clarified':tr('You answered the clarification question'), 'task.completed':tr('Task completed'),
  }
  if(event.type==='task.delegated')return t('Delegated to a coworker','فُوّضت المهمة لزميل')
  return labels[event.type]??event.summary
}
export const hiddenEvents=new Set(['model.requested','model.streaming','model.completed','external.requested','external.responded'])

export function TaskDetail({task,snapshot,open,back}:{task:Task;snapshot:ExecutionSnapshot;open:(id:string)=>void;back:()=>void}){
  const employee=snapshot.employees.find(person=>person.employeeId===task.employeeId)
  const children=snapshot.tasks.filter(item=>task.childTaskIds?.includes(item.taskId))
  const family=[task,...children]
  const files=family.flatMap(row=>row.artifacts)
  const sum=(field:keyof Task['usage'])=>family.reduce((n,item)=>n+item.usage[field],0)
  const [reply,setReply]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [cancel,setCancel]=useState(false)
  const received=family.flatMap(row=>row.receipts).filter(r=>!r.operationId.startsWith('company.')).length
  const duration=taskActive(task.status)?null:(Date.parse(task.updatedAt)-Date.parse(task.createdAt))/1000
  const run=async(action:()=>Promise<unknown>)=>{
    setError('');setBusy(true)
    try{await action();setReply('');setCancel(false)}catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  return <>
    <PageTitle title={tr("Task details")} subtitle={staffName(snapshot,task.employeeId)+(employee?' · '+employee.role:'')}
      actions={<Button icon="left" onClick={back}>{tr("Tasks")}</Button>}/>
    <div className="wf-two-column wf-task-detail">
      <div className="wf-stack">
        <section className="wf-card wf-content-card"><div className="wf-card-heading"><h2>{tr("Objective")}</h2><Status status={task.status} legacy={task.mode==='model'&&!task.expectedOutputs}/></div>
          <p dir="auto" className="wf-result">{taskTitle(task)}</p>
          <div className="mission-metrics"><span>{money(sum('estimatedMicrousd'))} {t('inference','استدلال')}</span>
            <span>{received} {t('tool results','نتائج الأدوات')}</span><span>{files.length} {t('files','ملفات')}</span></div>
          {task.parentTaskId&&<Button onClick={()=>open(task.parentTaskId!)}>{tr("View parent task")}</Button>}
          {taskActive(task.status)&&!cancel&&<Button onClick={()=>setCancel(true)}>{tr("Cancel task")}</Button>}
          {cancel&&taskActive(task.status)&&<div className="wf-callout">
            <p>{tr("Cancel remaining work and any pending approval? Work already completed will stay in the history.")}</p>
            <div className="wf-actions"><Button onClick={()=>setCancel(false)}>{tr("Keep working")}</Button>
              <Button kind="danger" disabled={busy} onClick={()=>void run(()=>executionAPI.cancel(task.taskId))}>{tr("Confirm cancellation")}</Button></div>
          </div>}
        </section>
        {family.filter(item=>item.approval).map(row=><ApprovalCard key={row.taskId} task={row}
          employee={snapshot.employees.find(e=>e.employeeId===row.employeeId)}/>)}
        {task.plan?.modelRoute&&<section className="wf-card wf-content-card"><h2>{t('Model route','مسار النموذج')}</h2>
          <p>{task.plan.modelRoute.model} · {money(task.plan.modelRoute.limit)} {t('limit','الحد')}</p></section>}
        {!!task.plan?.steps.length&&<section className="wf-card wf-content-card">
          <div className="os-line"><h2>{t('Execution plan','خطة التنفيذ')}</h2><strong>{received} / {task.plan.steps.length}</strong></div>
          <progress aria-label={t('Steps completed','الخطوات المكتملة')} max={task.plan.steps.length} value={received}/>
          <small>{t('Each step waits for the previous receipt','كل خطوة تنتظر إيصال السابقة')}</small>
          <ol className="os-steps">{task.plan.steps.map(({operationId,employeeId},i)=>{
            const step=task.plan!.steps.length===1?task:children.find(c=>c.taskId===task.childTaskIds?.[i])
            const receipt=step?.receipts.find(r=>r.operationId===operationId)
            return <li key={operationId} data-done={!!receipt}>{i+1}<span>
              <strong>{tr(abilityInfo[operationId].label)}</strong> · {staffName(snapshot,employeeId)}
              {step?<Status status={step.status}/>:<small>{taskActive(task.status)?t('Pending','قيد الانتظار'):t('Did not run','لم يتم التنفيذ')}</small>}
              {receipt&&<small dir="auto">{receipt.result} · {receipt.elapsedMs} ms</small>}
              {step?.error&&<small>{step.error}</small>}</span></li>
          })}</ol>
        </section>}
        {task.status==='needs-information'&&<section className="wf-card wf-content-card">
          <h2>{tr("Question from ")}{employee?.name??tr('your employee')}</h2><p dir="auto">{task.result}</p>
          {!task.clarification?.answer&&!task.parentTaskId&&<form className="wf-form wf-reply" onSubmit={event=>{
            event.preventDefault();if(reply.trim()&&!busy)void run(()=>executionAPI.clarify(task.taskId,reply.trim()))
          }}>
            <label>{tr("Your reply")}<textarea rows={3} maxLength={1000} required value={reply} onChange={event=>setReply(event.target.value)}/></label>
            <Button kind="primary" type="submit" disabled={!reply.trim()||busy}>{tr("Reply and continue")}</Button>
          </form>}
          {task.clarification?.answer&&<p className="wf-hint">{tr("A reply was already sent. Start a new task if additional information is needed.")}</p>}
        </section>}
        {task.clarification?.answer&&<section className="wf-card wf-content-card"><h2>{tr("Clarification")}</h2>
          <p dir="auto">{task.clarification.question}</p><p dir="auto"><strong>{tr("Owner:")}</strong> {task.clarification.answer}</p></section>}
        {error&&<p role="alert" className="wf-error">{error}</p>}
        {((task.result&&task.status!=='needs-information'&&!task.plan?.steps.length)||task.error||!!task.missingOutputs?.length)&&
          <section className="wf-card wf-content-card"><h2>{task.status==='completed'?tr('Result'):tr('Outcome')}</h2>
            <p dir="auto" className="wf-result">{task.result??task.error}</p>
            {!!task.missingOutputs?.length&&<p className="wf-hint">{tr("Missing verified output: ")}{task.missingOutputs.map(kind=>tr(outputLabels[kind])).join(', ')}.</p>}
          </section>}
        {(files.length>0||!!task.remoteFiles?.length)&&<section className="wf-card wf-content-card"><h2>{tr("Deliverables")}</h2>
          <ul className="wf-plain-list">{files.map(artifact=><Deliverable key={artifact.artifactId} file={artifact} owner={staffName(snapshot,family.find(row=>row.taskId===artifact.taskId)!.employeeId)}/>)}
            {task.remoteFiles?.map(file=><li key={file.id}><Icon name="check" size={17}/>
              {file.privateLink?<a target="_blank" rel="noreferrer" href={file.privateLink}>{file.name}{tr(" on private Drive")}</a>:<span>{file.name}{tr(" · verified in Drive")}</span>}</li>)}</ul>
        </section>}
        {!!task.childTaskIds?.length&&<section className="wf-card"><div className="wf-panel-head"><h2>{tr("Delegated work")}</h2></div>
          {children.length?<TaskRows snapshot={snapshot} tasks={children} open={open}/>:<p className="wf-content-card">{tr("Subtasks are outside the recent history view.")}</p>}
        </section>}
      </div>
      <aside className="wf-stack"><section className="wf-card wf-content-card"><h2>{tr("Activity")}</h2>
        <ol className="wf-timeline mission-log">{[...task.events,...children.flatMap(child=>child.events)].sort((a,b)=>a.cursor-b.cursor).filter(event=>!hiddenEvents.has(event.type)).map(event=><li key={event.eventId}><i/><div>
          <strong>{eventText(event)}</strong>
          <small dir="auto">{staffName(snapshot,event.employeeId)} · {event.taskId.slice(0,8)}</small><small>{date(event.occurredAt)}</small>
        </div></li>)}</ol></section>
        <section className="wf-card wf-content-card"><h2>{tr("Usage")}</h2>
          <p>{money(sum('estimatedMicrousd'))}{tr(" estimated inference · ")}{sum('requests')}{tr(" model requests")}</p>
          {duration!==null&&<p>{tr("Elapsed time ")}{duration.toFixed(1)}{tr(" seconds")}</p>}
          {!!sum('unconfirmedMicrousd')&&<p>{money(sum('unconfirmedMicrousd'))}{tr(" unconfirmed")}</p>}
          <details className="wf-disclosure"><summary>{tr("Advanced details")}</summary>
            <pre>{JSON.stringify({taskId:task.taskId,parent:task.parentTaskId,children:task.childTaskIds,artifacts:task.artifacts,remote:task.remoteFiles,model:task.model,usage:task.usage,receipts:task.receipts,timeline:task.events,
              decisions:task.decisions,providerReceipts:task.modelReceipts},null,2)}</pre>
          </details>
        </section></aside>
    </div>
  </>
}
