import { useState } from 'react'
import { capabilityCatalog,capabilityIds,taskActive } from '../contracts/execution'
import type { ExecutionEvent,ExecutionSnapshot,Task } from '../contracts/execution'
import { executionAPI } from '../app/executionClient'
import { Icon } from '../ui/Icons'
import { abilityInfo, Button, date, errorText, money, outputLabels, PageTitle, Status } from './shared'
import { TaskRows } from './Tasks'
import { ApprovalCard } from './Approvals'

function eventText(event:ExecutionEvent){
  if(event.type==='tool.completed'||event.type==='tool.invoked'){
    const id=capabilityIds.find(id=>capabilityCatalog[id].label===event.summary)
    if(id)return abilityInfo[id].label+(event.type==='tool.completed'?' · finished':' · started')
  }
  const labels:Partial<Record<ExecutionEvent['type'],string>>={
    'task.queued':'Task assigned', 'task.started':'Employee started work', 'task.received':'Coworker started the subtask',
    'task.child-returned':'Coworker returned their result', 'approval.required':'Waiting for your approval',
    'approval.granted':'You approved the proposed action', 'approval.rejected':'The proposed action was declined',
    'task.clarified':'You answered the clarification question', 'task.completed':'Task completed',
  }
  return labels[event.type]??event.summary
}
const hiddenEvents=new Set(['model.requested','model.streaming','model.completed','external.requested','external.responded'])

export function TaskDetail({task,snapshot,open,back}:{task:Task;snapshot:ExecutionSnapshot;open:(id:string)=>void;back:()=>void}){
  const employee=snapshot.employees.find(person=>person.employeeId===task.employeeId)
  const children=snapshot.tasks.filter(item=>task.childTaskIds?.includes(item.taskId))
  const [reply,setReply]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [cancel,setCancel]=useState(false)
  const duration=taskActive(task.status)?null:(Date.parse(task.updatedAt)-Date.parse(task.createdAt))/1000
  const run=async(action:()=>Promise<unknown>)=>{
    setError('');setBusy(true)
    try{await action();setReply('');setCancel(false)}catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  return <>
    <PageTitle title="Task details" subtitle={employee?employee.name+' · '+employee.role:undefined}
      actions={<Button icon="left" onClick={back}>Tasks</Button>}/>
    <div className="wf-two-column wf-task-detail">
      <div className="wf-stack">
        <section className="wf-card wf-content-card"><div className="wf-card-heading"><h2>Objective</h2><Status status={task.status} legacy={task.mode==='model'&&!task.expectedOutputs}/></div>
          <p dir="auto" className="wf-result">{task.label}</p>
          {task.parentTaskId&&<Button onClick={()=>open(task.parentTaskId!)}>View parent task</Button>}
          {taskActive(task.status)&&!cancel&&<Button onClick={()=>setCancel(true)}>Cancel task</Button>}
          {cancel&&taskActive(task.status)&&<div className="wf-callout">
            <p>Cancel remaining work and any pending approval? Work already completed will stay in the history.</p>
            <div className="wf-actions"><Button onClick={()=>setCancel(false)}>Keep working</Button>
              <Button kind="danger" disabled={busy} onClick={()=>void run(()=>executionAPI.cancel(task.taskId))}>Confirm cancellation</Button></div>
          </div>}
        </section>
        {task.approval&&<ApprovalCard task={task} employee={employee}/>}
        {task.status==='needs-information'&&<section className="wf-card wf-content-card">
          <h2>Question from {employee?.name??'your employee'}</h2><p dir="auto">{task.result}</p>
          {!task.clarification?.answer&&!task.parentTaskId&&<form className="wf-form wf-reply" onSubmit={event=>{
            event.preventDefault();if(reply.trim()&&!busy)void run(()=>executionAPI.clarify(task.taskId,reply.trim()))
          }}>
            <label>Your reply<textarea rows={3} maxLength={1000} required value={reply} onChange={event=>setReply(event.target.value)}/></label>
            <Button kind="primary" type="submit" disabled={!reply.trim()||busy}>Reply and continue</Button>
          </form>}
          {task.clarification?.answer&&<p className="wf-hint">A reply was already sent. Start a new task if additional information is needed.</p>}
        </section>}
        {task.clarification?.answer&&<section className="wf-card wf-content-card"><h2>Clarification</h2>
          <p dir="auto">{task.clarification.question}</p><p dir="auto"><strong>Owner:</strong> {task.clarification.answer}</p></section>}
        {error&&<p role="alert" className="wf-error">{error}</p>}
        {((task.result&&task.status!=='needs-information')||task.error||!!task.missingOutputs?.length)&&
          <section className="wf-card wf-content-card"><h2>{task.status==='completed'?'Result':'Outcome'}</h2>
            <p dir="auto" className="wf-result">{task.result??task.error}</p>
            {!!task.missingOutputs?.length&&<p className="wf-hint">Missing verified output: {task.missingOutputs.map(kind=>outputLabels[kind]).join(', ')}.</p>}
          </section>}
        {(task.artifacts.length>0||!!task.remoteFiles?.length)&&<section className="wf-card wf-content-card"><h2>Deliverables</h2>
          <ul className="wf-plain-list">{task.artifacts.map(artifact=><li key={artifact.artifactId}><Icon name="folder" size={17}/>
            <a href={executionAPI.artifact(artifact.artifactId)} download={artifact.name}>Download {artifact.name}</a></li>)}
            {task.remoteFiles?.map(file=><li key={file.id}><Icon name="check" size={17}/>
              {file.privateLink?<a target="_blank" rel="noreferrer" href={file.privateLink}>{file.name} on private Drive</a>:<span>{file.name} · verified in Drive</span>}</li>)}</ul>
        </section>}
        {!!task.childTaskIds?.length&&<section className="wf-card"><div className="wf-panel-head"><h2>Delegated work</h2></div>
          {children.length?<TaskRows snapshot={snapshot} tasks={children} open={open}/>:<p className="wf-content-card">Subtasks are outside the recent history view.</p>}
        </section>}
      </div>
      <aside className="wf-stack"><section className="wf-card wf-content-card"><h2>Activity</h2>
        <ol className="wf-timeline">{task.events.filter(event=>!hiddenEvents.has(event.type)).map(event=><li key={event.eventId}><i/><div>
          <strong>{eventText(event)}</strong><small>{date(event.occurredAt)}</small>
        </div></li>)}</ol></section>
        <section className="wf-card wf-content-card"><h2>Usage</h2>
          <p>{money(task.usage.estimatedMicrousd)} estimated inference · {task.usage.requests} model requests</p>
          {duration!==null&&<p>Elapsed time {duration.toFixed(1)} seconds</p>}
          {!!task.usage.unconfirmedMicrousd&&<p>{money(task.usage.unconfirmedMicrousd)} unconfirmed</p>}
          <details className="wf-disclosure"><summary>Advanced details</summary>
            <pre>{JSON.stringify({taskId:task.taskId,model:task.model,usage:task.usage,receipts:task.receipts,timeline:task.events,
              decisions:task.decisions,providerReceipts:task.modelReceipts},null,2)}</pre>
          </details>
        </section></aside>
    </div>
  </>
}
