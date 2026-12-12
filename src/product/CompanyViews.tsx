import { useState } from 'react'
import { taskActive } from '../contracts/execution'
import type { Employee,ExecutionSnapshot } from '../contracts/execution'
import { executionAPI,refreshExecution } from '../app/executionClient'
import { useStudio } from '../studio/store'
import { Icon } from '../ui/Icons'
import { activeFor,abilityAvailable,abilityInfo,Button,Empty,errorText,money,PageTitle,Status } from './shared'
import { TaskRows } from './Tasks'

export function Overview({snapshot,name,go,hire,assign,open}:{snapshot:ExecutionSnapshot;name:string;
  go:(view:string)=>void;hire:()=>void;assign:()=>void;open:(id:string)=>void}){
  const roots=snapshot.tasks.filter(task=>!task.parentTaskId)
  const active=roots.filter(task=>taskActive(task.status))
  const approvals=snapshot.tasks.filter(task=>task.approval)
  const attention=roots.filter(task=>!taskActive(task.status)&&!['completed','cancelled'].includes(task.status))
  const artifacts=roots.flatMap(task=>task.artifacts.map(artifact=>({artifact,task}))).slice(0,4)
  const hasAbilities=snapshot.employees.some(employee=>employee.grantedCapabilities.some(capability=>abilityAvailable(capability,snapshot,employee)))
  const connected=!!snapshot.google&&!snapshot.google.revoked
  const checklist=[
    {label:'Create your company',done:true,action:()=>go('company')},
    {label:'Hire your first employee',done:!!snapshot.employees.length,action:hire},
    {label:'Choose employee abilities',done:hasAbilities,action:()=>go('employees')},
    {label:'Connect accounts if needed',done:connected,action:()=>go('connections'),optional:true},
    {label:'Assign your first task',done:!!roots.length,action:assign},
  ]
  return <>
    <PageTitle title="Overview" subtitle="See what your team is doing and what needs your attention."
      actions={<><Button icon="bot" onClick={hire}>Hire an AI employee</Button><Button kind="primary" icon="plus" onClick={assign}>New task</Button></>}/>
    <section className="wf-overview-hero"><div>
      <h2>{name}</h2><p>{snapshot.company?.description||'Your team, office, and ongoing work in one place.'}</p>
      <Button icon="layers" onClick={()=>go('company')}>Open my office</Button>
    </div><img src="/office-preview.webp" alt="Preview of the miniature VISION office"/></section>
    <div className="wf-metrics">
      <button className="wf-metric" onClick={()=>go('employees')}><Icon name="bot"/><strong>{snapshot.employees.filter(employee=>employee.model&&employee.executionBudget.maxCostMicrousd>0).length}</strong><span>Enabled employees</span></button>
      <button className="wf-metric" onClick={()=>go('tasks')}><Icon name="operations"/><strong>{active.length}</strong><span>Tasks in progress</span></button>
      <button className="wf-metric" onClick={()=>go('approvals')}><Icon name="check"/><strong>{approvals.length}</strong><span>Pending approvals</span></button>
      <button className="wf-metric" onClick={()=>go('usage')}><Icon name="finance"/><strong>{money(snapshot.usageTotal?.estimatedMicrousd??0)}</strong><span>Estimated inference</span></button>
    </div>
    <div className="wf-two-column wf-overview-columns">
      <section className="wf-card"><div className="wf-panel-head"><h2>{!roots.length?'Current work':'Recent tasks'}</h2><button className="wf-link" onClick={()=>go('tasks')}>All tasks</button></div>
        {roots.length?<TaskRows snapshot={snapshot} tasks={[...new Map([...active,...attention,...roots].map(task=>[task.taskId,task])).values()].slice(0,5)} open={open}/>:
          <Empty icon="operations" title="Your first task starts here" description="Give an employee an objective and follow their progress." action={<Button onClick={assign}>Assign a task</Button>}/>}
      </section>
      {(!roots.length||!hasAbilities)&&<section className="wf-card"><div className="wf-panel-head"><h2>Get set up</h2></div>
        <ul className="wf-checklist">{checklist.map(item=><li key={item.label}><button onClick={item.action}>
          <span className={item.done?'wf-step-done':'wf-step-todo'}>{item.done&&<Icon name="check" size={13}/>}</span>
          <span>{item.label}{item.optional&&!item.done&&<small>Optional</small>}</span><Icon name="chevron" size={14}/></button></li>)}</ul>
      </section>}
      {artifacts.length>0&&<section className="wf-card wf-content-card"><h2>Recent deliverables</h2>
        <ul className="wf-plain-list">{artifacts.map(({artifact,task})=><li key={artifact.artifactId}><Icon name="folder"/>
          <a href={executionAPI.artifact(artifact.artifactId)} download={artifact.name}>{artifact.name}</a>
          <button className="wf-link" onClick={()=>open(task.taskId)}>View task</button></li>)}</ul></section>}
    </div>
  </>
}

export function Employees({snapshot,employee,hire,assign,edit,view,open}:{snapshot:ExecutionSnapshot;employee?:Employee;
  hire:()=>void;assign:(id:string)=>void;edit:(id:string)=>void;view:(id:string)=>void;open:(id:string)=>void}){
  const layout=useStudio(s=>s.layout)
  const people=employee?[employee]:snapshot.employees
  return <>
    <PageTitle title={employee?employee.name:'Employees'} subtitle={employee?employee.role:'Manage your team, their abilities, and the work they’re doing.'}
      actions={employee?<Button onClick={()=>view('')} icon="left">All employees</Button>:<Button kind="primary" icon="plus" onClick={hire}>Hire an AI employee</Button>}/>
    {!people.length?<Empty icon="bot" title="Build your team" description="Hire a customizable assistant and give it abilities that match your business."
      action={<Button kind="primary" onClick={hire}>Hire an AI employee</Button>}/>:<div className={employee?'wf-stack':'wf-employee-grid'}>{people.map(person=>{
      const current=activeFor(person,snapshot.tasks)
      const ready=!!person.model&&person.executionBudget.maxCostMicrousd>0&&snapshot.availability.model.status==='available'
      const office=layout.departments.find(room=>room.robot.id===person.robotId)
      const linked=!!snapshot.google&&!snapshot.google.revoked&&person.connectedAccountRefs.includes(snapshot.google.id)
      const tasks=snapshot.tasks.filter(task=>task.employeeId===person.employeeId)
      const cost=tasks.reduce((sum,task)=>sum+task.usage.estimatedMicrousd,0)
      return <section className="wf-card wf-content-card wf-employee" key={person.employeeId}>
        <div className="wf-employee-head"><span className="wf-employee-avatar"><Icon name="bot" size={27}/></span><div><h2>{person.name}</h2><p>{person.role}</p></div>
          {current?<Status status={current.status}/>:<span className="wf-status"><i/>{ready?'Ready':'AI unavailable'}</span>}</div>
        <p className="wf-employee-meta">{office?.name??'Office not in this floor plan'} · {linked?'Google Workspace authorized':'No connected account access'}</p>
        {employee&&<p dir="auto" className="wf-result">{person.instructions}</p>}
        <div className="wf-tags">{person.grantedCapabilities.length?person.grantedCapabilities.map(id=>
          <span key={id}>{abilityInfo[id].label}{!abilityAvailable(id,snapshot,person)&&' · unavailable'}</span>):<span>No tool abilities selected</span>}</div>
        {current&&<p><button className="wf-link" onClick={()=>open(current.taskId)}>{current.label}</button></p>}
        {tasks.length>0&&<p className="wf-employee-meta">{money(cost)} estimated across {tasks.length} recent task{tasks.length===1?'':'s'}</p>}
        <div className="wf-actions"><Button kind="primary" onClick={()=>assign(person.employeeId)} disabled={!ready}>Assign task</Button>
          <Button onClick={()=>edit(person.employeeId)}>Edit employee</Button>
          {!employee&&<Button kind="quiet" onClick={()=>view(person.employeeId)}>View employee</Button>}</div>
        {employee&&tasks.length>0&&<><h3>Recent work</h3><TaskRows snapshot={snapshot} tasks={tasks} open={open}/></>}
      </section>
    })}</div>}
  </>
}

export function Connections({snapshot,employees}:{snapshot:ExecutionSnapshot;employees:()=>void}){
  const [confirm,setConfirm]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const connection=snapshot.google
  const active=!!connection&&!connection.revoked
  const recentError=snapshot.tasks.find(task=>task.error&&task.events.some(event=>event.type==='external.responded'&&
    /(?:Google|OAuth).*HTTP [45]\d\d/i.test(event.summary)&&!/HTTP 404/.test(event.summary)))?.error
  return <>
    <PageTitle title="Connections" subtitle="Choose which company resources your employees can use."/>
    <section className="wf-card wf-content-card wf-connection"><div className="wf-card-heading">
      <div className="wf-employee-head"><span className="wf-row-icon"><Icon name="folder" size={22}/></span><div><h2>Google Workspace</h2><p>Google Sheets and Google Drive</p></div></div>
      <span className={'wf-status'+(active?' wf-status-completed':'')}><i/>{active?'Connected':connection?.revoked?'Access removed':'Not connected'}</span></div>
      {active?<><dl className="wf-facts"><div><dt>Account</dt><dd>{connection.account}</dd></div>
        <div><dt>Spreadsheet</dt><dd><a target="_blank" rel="noreferrer" href={'https://docs.google.com/spreadsheets/d/'+connection.spreadsheetId+'/edit'}>View authorized spreadsheet</a><small>Read range {connection.range}</small></dd></div>
        <div><dt>Private folder</dt><dd><a target="_blank" rel="noreferrer" href={'https://drive.google.com/drive/folders/'+connection.folderId}>View authorized folder</a><small>Upload task files with owner approval</small></dd></div>
        <div><dt>Employees with access</dt><dd>{snapshot.employees.filter(employee=>employee.connectedAccountRefs.includes(connection.id))
          .map(employee=>employee.name).join(', ')||'None yet'}</dd></div></dl>
        {confirm?<div className="wf-callout"><p>Remove this company's Google access? Existing files stay in Drive and employees lose access immediately.</p>
          <div className="wf-actions"><Button onClick={()=>setConfirm(false)}>Keep access</Button><Button kind="danger" disabled={busy} onClick={async()=>{
            setBusy(true);setError('')
            try{await executionAPI.revokeGoogle(connection.id);setConfirm(false)}catch(e){setError(errorText(e))}finally{setBusy(false)}
          }}>Confirm removal</Button></div></div>:
          <div className="wf-actions"><Button icon="bot" onClick={employees}>Manage employee access</Button><Button onClick={()=>setConfirm(true)}>Remove connection</Button></div>}
      </>:<>
        <p>{connection?.revoked?'This connection was removed from the company.':'Connect a dedicated spreadsheet and private Drive folder to give your employees access to current business data.'}</p>
        <details className="wf-disclosure"><summary>Set up a company connection</summary>
          <p>Use your company ID with the VISION Desktop OAuth launcher on the machine running Studio. After you authorize the two resources, reopen Studio and check the connection here.</p>
          <p>Company ID <code>{snapshot.companyId}</code></p><Button onClick={()=>void refreshExecution()}>Check connection status</Button>
        </details>
      </>}
      {active&&recentError&&<p className="wf-hint">Recent Google Workspace issue: {recentError}</p>}
      {error&&<p className="wf-error" role="alert">{error}</p>}
    </section>
  </>
}

export function Usage({snapshot}:{snapshot:ExecutionSnapshot}){
  const totals=snapshot.usageTotal
  return <>
    <PageTitle title="Usage & costs" subtitle="Review recorded model usage and the limits that apply to it."/>
    <div className="wf-metrics"><div className="wf-metric"><Icon name="bot"/><strong>{snapshot.employees.filter(employee=>employee.model&&employee.executionBudget.maxCostMicrousd>0).length}</strong><span>Enabled employees</span></div>
      <div className="wf-metric"><Icon name="operations"/><strong>{totals?.requests??0}</strong><span>Model requests</span></div>
      <div className="wf-metric"><Icon name="finance"/><strong>{money(totals?.estimatedMicrousd??0)}</strong><span>Estimated model cost</span></div>
      <div className="wf-metric"><Icon name="think"/><strong>{((totals?.inputTokens??0)+(totals?.outputTokens??0)).toLocaleString()}</strong><span>Tokens recorded</span></div>
    </div>
    <section className="wf-card wf-content-card"><h2>Spending controls</h2>
      <p>Provider inference is an estimate based on recorded tokens. VISION subscription pricing is not configured.</p>
      <dl className="wf-facts"><div><dt>Shared inference limit</dt><dd>{snapshot.spendingLimitMicrousd===undefined?'Live inference is not configured':money(snapshot.spendingLimitMicrousd)+' across the local installation'}</dd></div>
        <div><dt>Company inference pending confirmation</dt><dd>{money(totals?.unconfirmedMicrousd??0)}</dd></div>
        {snapshot.employees.map(employee=><div key={employee.employeeId}><dt>{employee.name}</dt><dd>{money(employee.executionBudget.maxCostMicrousd)} per task</dd></div>)}</dl>
    </section>
  </>
}
