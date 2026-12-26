import {Mission,modelReady} from './Mission'
import {staffName} from './StaffActions'
import {taskTitle} from './shared'
import {t} from './language'
import {tr} from '../ui/locale'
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
    return <li key={task.taskId}><button type="button" onClick={()=>open(task.taskId)} className="wf-task-row">
      <span className="wf-row-icon"><Icon name="operations" size={18}/></span><span className="wf-row-main">
        <strong dir="auto">{taskTitle(task)}</strong><small>{staffName(snapshot,task.employeeId)} · {date(task.createdAt)}</small>
      </span><Status status={task.status} legacy={!task.project&&task.mode==='model'&&!task.expectedOutputs}/><Icon name="chevron" size={16}/></button></li>
  })}</ul>
}

export function TaskDirectory({snapshot,open,create}:{snapshot:ExecutionSnapshot;open:TaskLink;create:()=>void}){
  const [filter,setFilter]=useState('all')
  const [query,search]=useState('')
  const tasks=snapshot.tasks.filter(task=>!task.parentTaskId&&[task.label,task.taskId,staffName(snapshot,task.employeeId)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const visible=tasks.filter(task=>filter==='all'||(filter==='active'?taskActive(task.status):
    !taskActive(task.status)&&!['completed','cancelled'].includes(task.status)))
  return <><PageTitle title={tr("Tasks")} subtitle={tr("Assign work and follow it through to delivery.")} actions={<Button kind="primary" icon="plus" onClick={create}>{tr("New task")}</Button>}/>
    <div className="wf-card"><div className="wf-panel-head"><h2>{tr("Task history")}</h2><input className="os-search" type="search" placeholder={t('Search tasks','البحث في المهام')} aria-label={t('Search tasks','البحث في المهام')} value={query} onChange={e=>search(e.target.value)}/><label className="wf-inline-label">{tr("Show ")}<select value={filter} onChange={event=>setFilter(event.target.value)}>
        <option value="all">{tr("All recent tasks")}</option><option value="active">{tr("In progress")}</option><option value="attention">{tr("Needs attention")}</option>
      </select></label></div>
      {visible.length?<TaskRows tasks={visible} snapshot={snapshot} open={open}/>:<Empty icon="operations" title={tr("No matching tasks")}
        description={tasks.length?tr('Change the filter to see more tasks.'):tr('Give an employee an objective to start your first task.')}/>}
    </div>
  </>
}

export function TaskComposer({snapshot,initialId,done,hire,back}:{
  snapshot:ExecutionSnapshot;initialId?:string;done:TaskLink;hire:()=>void;back:()=>void
}){
  const [id,setId]=useState(initialId??snapshot.employees.find(e=>e.model)?.employeeId??snapshot.employees[0]?.employeeId??'')
  const [companyMode,setCompanyMode]=useState(initialId==='company'||!initialId&&!snapshot.employees.some(p=>modelReady(p,snapshot)))
  const [member,chooseMember]=useState<string>()
  const [prompt,setPrompt]=useState('')
  const [outputs,setOutputs]=useState<OutputKind[]>([])
  const [submitting,setSubmitting]=useState(false)
  const [error,setError]=useState('')
  const requestId=useRef(crypto.randomUUID())
  const employee=snapshot.employees.find(person=>person.employeeId===id)
  const available=employee?.grantedCapabilities.filter(capability=>abilityAvailable(capability,snapshot,employee))??[]
  const approvals=employee?.grantedCapabilities.filter(capability=>capability==='github.inspect-public'||capability===uploadAbility||employee.approvalPolicies.includes(capability))??[]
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
    <PageTitle title={tr("Assign a task")} subtitle={tr("Describe the result you want in your own words.")} actions={<Button icon="left" onClick={back}>{tr("Tasks")}</Button>}/>
    {!!snapshot.employees.length&&<div className="wf-actions">
      <Button kind={companyMode?'primary':'quiet'} onClick={()=>setCompanyMode(true)}>{t('Company & tools','الشركة والأدوات')}</Button>
      <Button kind={companyMode?'quiet':'primary'} onClick={()=>setCompanyMode(false)}>{t('Employee AI task','مهمة ذكاء اصطناعي لموظف')}</Button>
    </div>}
    {companyMode&&snapshot.employees.length>0?<Mission snapshot={snapshot} employee={snapshot.employees.find(p=>p.employeeId===member)}
      select={person=>chooseMember(person?.employeeId)} inspect={done} hire={hire}/>:!snapshot.employees.length?<Empty icon="bot" title={tr("Hire someone to do the work")} description={tr("Your employee's abilities and access determine what they can deliver.")}
      action={<Button kind="primary" onClick={hire}>{tr("Hire an AI employee")}</Button>}/>:<div className="wf-two-column wf-compose">
      <form className="wf-card wf-form" onSubmit={submit}>
        <label>{tr("Assign to")}<select aria-label={tr("Assign to")} value={id} disabled={submitting} onChange={e=>{requestId.current=crypto.randomUUID();setId(e.target.value)}}>
          {snapshot.employees.map(person=><option key={person.employeeId} value={person.employeeId}>{staffName(snapshot,person.employeeId)} · {person.role}</option>)}
        </select></label>
        <label>{tr("What would you like done?")}<textarea placeholder={tr("Describe the work, any key facts, and the result you need.")}
          value={prompt} onChange={e=>changePrompt(e.target.value)} required maxLength={1500} rows={7}/></label>
        {examples.length>0&&<div className="wf-examples"><strong>{tr("Try an example")}</strong>{examples.map(example=>
          <button className="wf-example" key={example} type="button" onClick={()=>changePrompt(tr(example))}><Icon name="chat" size={15}/>{tr(example)}</button>)}</div>}
        <details className="wf-disclosure"><summary>{tr("Specify required deliverables")}</summary>
          <p>{tr("Choose files this task must produce to count as complete.")}</p>
          <div className="wf-line-options">{(['report','poster','reel','drive-upload'] as const).map(kind=>
            <label className="wf-check" key={kind}><input type="checkbox" checked={outputs.includes(kind)} onChange={()=>{
              requestId.current=crypto.randomUUID();setOutputs(outputs.includes(kind)?outputs.filter(item=>item!==kind):[...outputs,kind])
            }}/>{tr(outputLabels[kind])}</label>)}</div>
        </details>
        {!ready&&<p className="wf-hint">{tr("AI is unavailable for this employee. Check their readiness and task limit.")}</p>}
        {companyBusy&&<p className="wf-hint">{tr("Finish or cancel the current company task before starting another.")}</p>}
        {error&&<p role="alert" className="wf-error">{error}</p>}
        <div className="wf-form-footer"><Button onClick={back}>{tr("Cancel")}</Button>
          <Button type="submit" kind="primary" icon="right" disabled={submitting||!ready||companyBusy||!prompt.trim()}>{submitting?tr('Assigning…'):tr('Assign task')}</Button></div>
      </form>
      <aside className="wf-card wf-side-card"><h2>{employee?.name??tr('Employee')}{tr(" can help with")}</h2>
        {available.length?<ul className="wf-plain-list">{available.map(capability=><li key={capability}><Icon name="check" size={15}/>{tr(abilityInfo[capability].label)}</li>)}</ul>
          :<p>{tr("No tool abilities are ready. This employee can still answer questions in chat when AI is available.")}</p>}
        {!!approvals.length&&<><h3>{tr("Your approval required")}</h3><p>{approvals.map(capability=>tr(abilityInfo[capability].label)).join(', ')}</p></>}
        {employee&&<><h3>{tr("Estimated inference limit")}</h3><p>{money(employee.executionBudget.maxCostMicrousd)}{tr(" per task")}</p></>}
      </aside>
    </div>}
  </>
}
