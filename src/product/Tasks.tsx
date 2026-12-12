import { useRef,useState } from 'react'
import type { FormEvent } from 'react'
import { taskActive } from '../contracts/execution'
import type { ExecutionSnapshot,Task,OutputKind } from '../contracts/execution'
import { executionAPI } from '../app/executionClient'
import { Icon } from '../ui/Icons'
import { abilityAvailable, abilityInfo, Button, date, Empty, errorText, money, outputLabels, PageTitle, Status, uploadAbility } from './shared'

type TaskLink=(id:string)=>void

export function TaskRows({tasks,snapshot,open}:{tasks:Task[];snapshot:ExecutionSnapshot;open:TaskLink}){
  return <ul className="wf-list">{tasks.map(task=>{
    const person=snapshot.employees.find(employee=>employee.employeeId===task.employeeId)
    return <li key={task.taskId}><button type="button" onClick={()=>open(task.taskId)} className="wf-task-row">
      <span className="wf-row-icon"><Icon name="operations" size={18}/></span><span className="wf-row-main">
        <strong dir="auto">{task.label}</strong><small>{person?.name??'Employee'} · {date(task.createdAt)}</small>
      </span><Status status={task.status} legacy={task.mode==='model'&&!task.expectedOutputs}/><Icon name="chevron" size={16}/></button></li>
  })}</ul>
}

export function TaskDirectory({snapshot,open,create}:{snapshot:ExecutionSnapshot;open:TaskLink;create:()=>void}){
  const [filter,setFilter]=useState('all')
  const tasks=snapshot.tasks.filter(task=>!task.parentTaskId)
  const visible=tasks.filter(task=>filter==='all'||(filter==='active'?taskActive(task.status):
    !taskActive(task.status)&&!['completed','cancelled'].includes(task.status)))
  return <><PageTitle title="Tasks" subtitle="Assign work and follow it through to delivery." actions={<Button kind="primary" icon="plus" onClick={create}>New task</Button>}/>
    <div className="wf-card"><div className="wf-panel-head"><h2>Task history</h2><label className="wf-inline-label">Show
      <select value={filter} onChange={event=>setFilter(event.target.value)}>
        <option value="all">All recent tasks</option><option value="active">In progress</option><option value="attention">Needs attention</option>
      </select></label></div>
      {visible.length?<TaskRows tasks={visible} snapshot={snapshot} open={open}/>:<Empty icon="operations" title="No matching tasks"
        description={tasks.length?'Change the filter to see more tasks.':'Give an employee an objective to start your first task.'}/>}
    </div>
  </>
}

export function TaskComposer({snapshot,initialId,done,hire,back}:{
  snapshot:ExecutionSnapshot;initialId?:string;done:TaskLink;hire:()=>void;back:()=>void
}){
  const [id,setId]=useState(initialId??snapshot.employees.find(e=>e.model)?.employeeId??snapshot.employees[0]?.employeeId??'')
  const [prompt,setPrompt]=useState('')
  const [outputs,setOutputs]=useState<OutputKind[]>([])
  const [submitting,setSubmitting]=useState(false)
  const [error,setError]=useState('')
  const requestId=useRef(crypto.randomUUID())
  const employee=snapshot.employees.find(person=>person.employeeId===id)
  const available=employee?.grantedCapabilities.filter(capability=>abilityAvailable(capability,snapshot,employee))??[]
  const approvals=employee?.grantedCapabilities.filter(capability=>capability===uploadAbility||employee.approvalPolicies.includes(capability))??[]
  const examples=available.flatMap(capability=>abilityInfo[capability].example??[]).slice(0,3)
  const companyBusy=snapshot.tasks.some(task=>taskActive(task.status))
  const ready=employee?.model&&employee.executionBudget.maxCostMicrousd>0&&snapshot.availability.model.status==='available'
  function changePrompt(value:string) {requestId.current=crypto.randomUUID();setPrompt(value)}
  async function submit(event:FormEvent){
    event.preventDefault()
    if(!employee||!prompt.trim()||submitting||companyBusy||!ready)return
    setError('');setSubmitting(true)
    try {
      const result=await executionAPI.submit({employeeId:employee.employeeId,mode:'model',prompt:prompt.trim(),
        expectedOutputs:outputs,requestId:requestId.current})
      done(result.taskId)
    } catch(e) {setError(errorText(e))}finally{setSubmitting(false)}
  }
  return <>
    <PageTitle title="Assign a task" subtitle="Describe the result you want in your own words." actions={<Button icon="left" onClick={back}>Tasks</Button>}/>
    {!snapshot.employees.length?<Empty icon="bot" title="Hire someone to do the work" description="Your employee's abilities and access determine what they can deliver."
      action={<Button kind="primary" onClick={hire}>Hire an AI employee</Button>}/>:<div className="wf-two-column wf-compose">
      <form className="wf-card wf-form" onSubmit={submit}>
        <label>Assign to<select aria-label="Assign to" value={id} disabled={submitting} onChange={e=>{requestId.current=crypto.randomUUID();setId(e.target.value)}}>
          {snapshot.employees.map(person=><option key={person.employeeId} value={person.employeeId}>{person.name} · {person.role}</option>)}
        </select></label>
        <label>What would you like done?<textarea placeholder="Describe the work, any key facts, and the result you need."
          value={prompt} onChange={e=>changePrompt(e.target.value)} required maxLength={1500} rows={7}/></label>
        {examples.length>0&&<div className="wf-examples"><strong>Try an example</strong>{examples.map(example=>
          <button className="wf-example" key={example} type="button" onClick={()=>changePrompt(example)}><Icon name="chat" size={15}/>{example}</button>)}</div>}
        <details className="wf-disclosure"><summary>Specify required deliverables</summary>
          <p>Choose files this task must produce to count as complete.</p>
          <div className="wf-line-options">{(['report','poster','reel','drive-upload'] as const).map(kind=>
            <label className="wf-check" key={kind}><input type="checkbox" checked={outputs.includes(kind)} onChange={()=>{
              requestId.current=crypto.randomUUID();setOutputs(outputs.includes(kind)?outputs.filter(item=>item!==kind):[...outputs,kind])
            }}/>{outputLabels[kind]}</label>)}</div>
        </details>
        {!ready&&<p className="wf-hint">AI is unavailable for this employee. Check their readiness and task limit.</p>}
        {companyBusy&&<p className="wf-hint">Finish or cancel the current company task before starting another.</p>}
        {error&&<p role="alert" className="wf-error">{error}</p>}
        <div className="wf-form-footer"><Button onClick={back}>Cancel</Button>
          <Button type="submit" kind="primary" icon="right" disabled={submitting||!ready||companyBusy||!prompt.trim()}>{submitting?'Assigning…':'Assign task'}</Button></div>
      </form>
      <aside className="wf-card wf-side-card"><h2>{employee?.name??'Employee'} can help with</h2>
        {available.length?<ul className="wf-plain-list">{available.map(capability=><li key={capability}><Icon name="check" size={15}/>{abilityInfo[capability].label}</li>)}</ul>
          :<p>No tool abilities are ready. This employee can still answer questions in chat when AI is available.</p>}
        {!!approvals.length&&<><h3>Your approval required</h3><p>{approvals.map(capability=>abilityInfo[capability].label).join(', ')}</p></>}
        {employee&&<><h3>Estimated inference limit</h3><p>{money(employee.executionBudget.maxCostMicrousd)} per task</p></>}
      </aside>
    </div>}
  </>
}
