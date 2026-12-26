import { useEffect,useState } from 'react'
import type { FormEvent,ReactNode } from 'react'
import { capabilityCatalog,capabilityIds,integrationCatalog,knowledgeCatalog,runtimeNames,skillCatalog,taskActive } from '../contracts/execution'
import type { Availability,CapabilityId,Employee,EmployeeInput,GoogleConnection,Task,ToolArgs } from '../contracts/execution'
import type { Department } from '../contracts/studio'
import { executionAPI,refreshExecution,useExecution } from '../app/executionClient'
import { useStudio } from '../studio/store'

const demoPrompt='جهّزلي حملة بسيطة للمنتج الجديد، اعمل بوست بالعربي وريل قصير، واحسبلي التكلفة.'
const localDefaults={
  'knowledge-management.retrieve-knowledge':{query:'Cold Brew'},
  'data-bi.calculate-metric':{unitCostMinor:2500,quantity:1,fixedCostMinor:5000},
  'documents-productivity.draft-document':{title:'ملخّص الحملة',body:'أضف النتائج المعتمدة هنا.'},
  'media-production.render-design':{title:'Cold Brew',caption:'قهوة باردة بطعم غني',endCaption:'جرّبها اليوم'},
  'media-production.compose-reel':{title:'Cold Brew',caption:'قهوة باردة بطعم غني',endCaption:'جرّبها اليوم'},
} satisfies Partial<Record<CapabilityId,ToolArgs>>
type LocalCapability=keyof typeof localDefaults
const isLocalCapability=(id:CapabilityId):id is LocalCapability=>Object.hasOwn(localDefaults,id)
const label=(id:CapabilityId)=>capabilityCatalog[id].label
const dollars=(micros:number)=>'$'+(micros/1_000_000).toFixed(6)
const modelLabel={available:'Model configured for an authorized pilot',unconfigured:'AI unavailable · no model configured',
  'not-authorized':'AI unavailable · owner authorization or pricing missing'} as const

export function EmployeePanel(){
  const layout=useStudio(s=>s.layout)
  const showcase=useStudio(s=>s.showcase)
  const snapshot=useExecution(s=>s.snapshot)
  const status=useExecution(s=>s.status)
  const error=useExecution(s=>s.error)
  const [selected,pick]=useState('')
  const [choice,setChoice]=useState('')
  useEffect(()=>{if(!showcase)void refreshExecution()},[showcase])
  if(showcase)return <section className="employee-panel"><h2>Employee execution</h2><p>Return to your company to configure employees. Showcase activity is simulated.</p></section>
  if(!snapshot||status!=='available')return <section className="employee-panel">
    <h2>Employee execution</h2><p role="status">{error??'Checking local execution service…'}</p>
    {status==='offline'&&<button type="button" className="secondary-action" onClick={()=>void refreshExecution()}>Retry connection</button>}
  </section>
  const department=layout.departments.find(item=>item.id===choice)??layout.departments[0]
  const people=snapshot.employees.filter(item=>item.departmentId===department?.id)
  const employee=people.find(item=>item.employeeId===selected)??(selected==='new'?undefined:people[0])
  const active=snapshot.tasks.find(item=>taskActive(item.status))
  return <section className="employee-panel" aria-label="Employee execution">
    <div className="operations-title"><span className="instrument-label">Local execution</span><h2>Employees</h2>
      <p role="status" className="room-subtitle">{modelLabel[snapshot.availability.model.status]}</p>
    </div>
    <GoogleSettings company={snapshot.companyId} connection={snapshot.google}/>
    {department?<><label className="field-label">Assigned department
      <select value={department.id} onChange={event=>{setChoice(event.target.value);pick('')}}>
        {layout.departments.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      {!!people.length&&<label className="field-label">Employee
        <select value={employee?.employeeId??'new'} onChange={event=>pick(event.target.value)}>
          {people.map(p=><option key={p.employeeId} value={p.employeeId}>{p.name} · {p.employeeId.slice(0,8)}</option>)}
          <option value="new">Hire another employee</option>
        </select></label>}
      <EmployeeEditor saved={pick} key={'editor:'+(employee?.employeeId??department.id)} department={department} employee={employee} availability={snapshot.availability}
        connection={snapshot.google}/>
      {employee&&<TaskForm key={employee.employeeId} employee={employee} availability={snapshot.availability} busy={!!active}/>}
    </>:<p>Build a department to assign an employee.</p>}
    <section className="employee-history" aria-label="Execution history">
      <h3>Execution history</h3>
      {!snapshot.tasks.length&&<p className="room-subtitle">Runs and artifacts appear here.</p>}
      {snapshot.tasks.map((task,index)=><TaskCard key={task.taskId} task={task} open={index===0||taskActive(task.status)}/>)}
    </section>
    <details className="operations-disclosure"><summary>Integration catalog</summary>
      <p>Additional providers are discovery only.</p>
      <ul>{integrationCatalog.filter(name=>name!=='Google Drive').map(name=><li key={name}>{name}</li>)}</ul>
    </details>
  </section>
}
function GoogleSettings({company,connection}:{company?:string;connection?:GoogleConnection}) {
  const [status,setStatus]=useState('')
  const [pending,setPending]=useState(false)
  async function revoke(){
    if(!connection)return
    setPending(true)
    try{await executionAPI.revokeGoogle(connection.id);setStatus('Google connection removed.')}
    catch(error){setStatus(messageOf(error))}
    finally{setPending(false)}
  }
  return <details className="operations-disclosure"><summary>Google Workspace connection</summary>
    <p>Company ID <code>{company}</code></p>
    {connection&&!connection.revoked?<><p>{connection.account}</p><p>Sheets range <code>{connection.range}</code></p>
      <p>Private Drive folder <code>{connection.folderId}</code></p>
      <button type="button" className="secondary-action" disabled={pending} onClick={()=>void revoke()}>Remove Google connection</button></>:
      <p>{connection?.revoked?'Google access revoked.':'Set up a dedicated account and its resources in the local server configuration.'}</p>}
    {status&&<p role="status">{status}</p>}
  </details>
}
function initial(department:Department,employee:Employee|undefined,availability:Availability):EmployeeInput {
  const runtimeAdapter=availability.model.runtimeAdapter??'openai-responses'
  const availableModel=availability.model.status==='available'?availability.model.id:null
  return employee?{departmentId:department.id,robotId:employee.robotId,name:employee.name,role:employee.role,
    instructions:employee.instructions,runtimeAdapter,model:employee.runtimeAdapter===runtimeAdapter?employee.model:availableModel,
    grantedCapabilities:employee.grantedCapabilities,skillRefs:employee.skillRefs,knowledgeScope:employee.knowledgeScope,
    approvalPolicies:employee.approvalPolicies,executionBudget:employee.executionBudget,
    acceptsDelegation:employee.acceptsDelegation,connectedAccountRefs:employee.connectedAccountRefs}:{
    departmentId:department.id,robotId:department.robot.id,name:department.robot.name,role:department.robot.role,
    instructions:'Create grounded drafts and use approved knowledge. Keep outputs ready for owner review.',
    runtimeAdapter,model:availableModel,
    grantedCapabilities:[],skillRefs:[],knowledgeScope:[],approvalPolicies:[],executionBudget:{maxCostMicrousd:0},
  }
}
function EmployeeEditor({department,employee,availability,connection,saved}:{saved:(id:string)=>void;department:Department;employee?:Employee;availability:Availability;connection?:GoogleConnection}){
  const [draft,setDraft]=useState(()=>initial(department,employee,availability))
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  function toggle<K extends 'grantedCapabilities'|'approvalPolicies'>(key:K,id:CapabilityId){
    setDraft(current=>{
      const update=current[key].includes(id)?current[key].filter(item=>item!==id):[...current[key],id]
      return {...current,[key]:update,...(key==='grantedCapabilities'?{approvalPolicies:current.approvalPolicies.filter(item=>update.includes(item))}:{})}
    })
  }
  function setReference(key:'skillRefs'|'knowledgeScope',id:string){
    setDraft(current=>({...current,[key]:current[key].includes(id)?current[key].filter(item=>item!==id):[...current[key],id]}))
  }
  async function save(event:FormEvent){
    event.preventDefault();setBusy(true);setMessage('')
    try{
      const {robotId,...input}={...draft,connectedAccountRefs:connection&&!connection.revoked?draft.connectedAccountRefs??[]:[]}
      const result=employee?await executionAPI.configure({...input,robotId},employee.employeeId):await executionAPI.hire(input)
      saved(result.employeeId)
      setMessage('Employee saved.')
    }
    catch(error){setMessage(messageOf(error))}
    finally{setBusy(false)}
  }
  return <details className="operations-disclosure employee-form" open={!employee||undefined}>
    <summary>{employee?'Edit employee':'Configure employee'}</summary>
    <form onSubmit={save}>
      <label className="field-label">Employee name<input required maxLength={64} value={draft.name} onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
      <label className="field-label">Role<input required maxLength={80} value={draft.role} onChange={event=>setDraft({...draft,role:event.target.value})}/></label>
      <label className="field-label">Instructions<textarea required rows={3} maxLength={1600} dir="auto" value={draft.instructions}
        onChange={event=>setDraft({...draft,instructions:event.target.value})}/></label>
      <div className="employee-row"><label className="field-label">Runtime<select value={draft.runtimeAdapter} disabled><option value={draft.runtimeAdapter}>{runtimeNames[draft.runtimeAdapter]}</option></select></label>
        <label className="field-label">Model<select value={draft.model??''} onChange={event=>setDraft({...draft,model:event.target.value||null})}>
          <option value="">No model</option>
          {availability.model.id&&<option value={availability.model.id}>{availability.model.id}</option>}
        </select></label></div>
      <fieldset><legend>Granted capabilities</legend>{capabilityIds.map(id=><Check key={id} checked={draft.grantedCapabilities.includes(id)} change={()=>toggle('grantedCapabilities',id)}>{label(id)}</Check>)}</fieldset>
      <Check checked={!!draft.acceptsDelegation} change={()=>setDraft({...draft,acceptsDelegation:!draft.acceptsDelegation})}>Accept delegated subtasks</Check>
      {connection&&!connection.revoked&&<Check checked={!!draft.connectedAccountRefs?.includes(connection.id)}
        change={()=>setDraft({...draft,connectedAccountRefs:draft.connectedAccountRefs?.includes(connection.id)?[]:[connection.id]})}>
        Allow access to the dedicated Google Workspace connection
      </Check>}
      <fieldset><legend>Knowledge references</legend>{knowledgeCatalog.map(item=><Check key={item.id} checked={draft.knowledgeScope.includes(item.id)} change={()=>setReference('knowledgeScope',item.id)}>{item.label}</Check>)}</fieldset>
      <fieldset><legend>Assigned skills</legend>{skillCatalog.map(item=><Check key={item.id} checked={draft.skillRefs.includes(item.id)} change={()=>setReference('skillRefs',item.id)}>{item.label}</Check>)}</fieldset>
      {draft.grantedCapabilities.length>0&&<fieldset><legend>Require owner approval for</legend>
        {draft.grantedCapabilities.map(id=>id==='google-drive.upload-artifacts'?
          <p key={id}>Private Drive uploads always require owner approval.</p>:
          <Check key={id} checked={draft.approvalPolicies.includes(id)} change={()=>toggle('approvalPolicies',id)}>{label(id)}</Check>)}
      </fieldset>}
      <label className="field-label">Task model budget (USD)
        <input type="number" min={0} max={availability.maxTaskMicrousd/1_000_000} step={0.000001} required
          value={draft.executionBudget.maxCostMicrousd/1_000_000}
          onChange={event=>setDraft({...draft,executionBudget:{maxCostMicrousd:Math.round(Number(event.target.value)*1_000_000)}})}/>
      </label>
      <button type="submit" className="primary-action" disabled={busy}>Save employee</button>
      {message&&<p role="status">{message}</p>}
    </form>
  </details>
}
function Check({checked,change,children}:{checked:boolean;change:()=>void;children:ReactNode}){
  return <label className="employee-check"><input type="checkbox" checked={checked} onChange={change}/>{children}</label>
}
function TaskForm({employee,availability,busy}:{employee:Employee;availability:Availability;busy:boolean}){
  const [mode,setMode]=useState<'local-tool'|'model'>('local-tool')
  const [chosen,setChosen]=useState<LocalCapability>()
  const [prompt,setPrompt]=useState(demoPrompt)
  const [message,setMessage]=useState('')
  const [submitting,setSubmitting]=useState(false)
  const canModel=availability.model.status==='available'&&!!employee.model&&employee.model===availability.model.id&&
    employee.runtimeAdapter===(availability.model.runtimeAdapter??'openai-responses')
  const local=employee.grantedCapabilities.filter(isLocalCapability)
  const operation=chosen&&local.includes(chosen)?chosen:local[0]
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setSubmitting(true);setMessage('')
    try{
      const base={employeeId:employee.employeeId,requestId:crypto.randomUUID()}
      if(mode==='model')await executionAPI.submit({...base,mode,prompt})
      else if(operation) {
        const form=new FormData(event.currentTarget)
        const args=Object.fromEntries(Object.entries(localDefaults[operation]).map(([key,value])=>
          [key,typeof value==='number'?Number(form.get(key)):String(form.get(key)??'')])) as ToolArgs
        await executionAPI.submit({...base,mode,operationId:operation,args})
      }
    }catch(error){setMessage(messageOf(error))}
    finally{setSubmitting(false)}
  }
  return <form className="employee-task-form" onSubmit={submit}>
    <h3>Assign task to {employee.name}</h3>
    <label className="field-label">Execution mode<select value={mode} onChange={event=>setMode(event.target.value==='model'?'model':'local-tool')}>
      <option value="local-tool">Run one local tool manually</option><option value="model" disabled={!canModel}>AI task</option>
    </select></label>
    {mode==='model'?<label className="field-label">Task instructions
      <textarea rows={3} dir="auto" value={prompt} onChange={event=>setPrompt(event.target.value)} maxLength={1500} required/>
    </label>:operation?<><label className="field-label">Local capability<select value={operation} onChange={event=>setChosen(event.target.value as LocalCapability)}>
      {local.map(id=><option key={id} value={id}>{label(id)}</option>)}
    </select></label><ToolFields key={operation} id={operation}/></>:<p>Grant at least one capability to run a local tool.</p>}
    {!canModel&&<p className="room-subtitle">Local tools run directly. The autonomous campaign requires an authorized model.</p>}
    <button type="submit" className="primary-action" disabled={submitting||busy||(mode==='model'?!canModel:!operation)}>Submit task</button>
    {message&&<p role="alert">{message}</p>}
  </form>
}
const fieldLabels:Record<string,string>={query:'Search query',title:'Title',body:'Report content',caption:'Arabic caption',endCaption:'Closing caption',
  unitCostMinor:'Unit cost (fils)',quantity:'Quantity',fixedCostMinor:'Fixed cost (fils)'}
function ToolFields({id}:{id:LocalCapability}){
  return <>{Object.entries(localDefaults[id]).map(([key,value])=><label className="field-label" key={key}>{fieldLabels[key]}
    {key==='body'?<textarea name={key} dir="auto" rows={3} maxLength={3000} required defaultValue={value}/>:
      typeof value==='number'?<input type="number" name={key} required min={key==='quantity'?1:0} max={key==='quantity'?100:1000000} defaultValue={value}/>:
      <input name={key} dir="auto" required maxLength={id.startsWith('media-production.')?65:140} defaultValue={value}/>}
  </label>)}</>
}
function messageOf(error:unknown){return error instanceof Error?error.message:'The request could not finish.'}
function TaskCard({task,open}:{task:Task;open:boolean}){
  const [message,setMessage]=useState('')
  const [doing,setDoing]=useState(false)
  async function action(work:()=>Promise<void>){
    setDoing(true);setMessage('')
    try{await work()}catch(error){setMessage(messageOf(error))}
    finally{setDoing(false)}
  }
  return <details id={'execution-'+task.taskId} className="operations-disclosure task-card" open={open||undefined}>
    <summary><span dir="auto">{task.label}</span> <small>{task.mode==='model'?'AI task':'Local tool'} · {task.status}</small></summary>
    {task.parentTaskId&&<p>Delegated subtask · <a href={'#execution-'+task.parentTaskId}>Parent task</a></p>}
    {!!task.childTaskIds?.length&&<ul aria-label="Delegated subtasks">{task.childTaskIds.map((id,index)=><li key={id}>
      <a href={'#execution-'+id}>Subtask {index+1}</a>
    </li>)}</ul>}
    {task.approval&&<section className="execution-approval" aria-label="Pending approval">
      <h4>Approve {label(task.approval.operationId).toLowerCase()}?</h4>
      {task.approval.upload?<><p>Upload to private Google Drive</p><dl>
        <div><dt>Account</dt><dd>{task.approval.upload.account}</dd></div>
        <div><dt>Folder ID</dt><dd>{task.approval.upload.folderId}</dd></div>
        <div><dt>Estimated inference cost so far</dt><dd>{dollars(task.approval.upload.modelCostMicrousd)}</dd></div>
        </dl><ul>{task.approval.upload.files.map(item=><li key={item.artifactId}>
          <strong>{item.name}</strong> ({item.sizeBytes} bytes)<br/>Artifact <code>{item.artifactId}</code><br/>SHA-256 <code style={{overflowWrap:'anywhere'}}>{item.digest}</code>
        </li>)}</ul></>:<dl>{Object.entries(task.approval.args).map(([key,value])=><div key={key}>
          <dt>{fieldLabels[key]??key}</dt><dd dir="auto">{Array.isArray(value)?value.join(', '):value}</dd>
        </div>)}</dl>}
      <p>The approval applies only to these arguments and expires after one minute.</p>
      <div className="dialog-choices"><button type="button" className="primary-action" disabled={doing}
        onClick={()=>void action(()=>executionAPI.approve(task.taskId,task.approval!.digest,true))}>Approve exact action</button>
      <button type="button" className="secondary-action" disabled={doing}
        onClick={()=>void action(()=>executionAPI.approve(task.taskId,task.approval!.digest,false))}>Decline</button></div>
    </section>}
    {taskActive(task.status)&&<button type="button" className="secondary-action" disabled={doing} onClick={()=>void action(()=>executionAPI.cancel(task.taskId))}>Cancel task</button>}
    {message&&<p role="alert">{message}</p>}
    {task.error&&<p role="status">{task.error}</p>}
    {task.result&&<p className="execution-result" dir="auto">{task.result}</p>}
    {task.model&&<p className="room-subtitle">{runtimeNames[task.model.runtimeAdapter]} · {task.model.id}</p>}
    <p className="room-subtitle">Model requests {task.usage.requests} · {task.usage.inputTokens} input / {task.usage.outputTokens} output tokens</p>
    <p className="room-subtitle">Estimated model cost {dollars(task.usage.estimatedMicrousd)}{task.usage.unconfirmedMicrousd>0&&
      ` · ${dollars(task.usage.unconfirmedMicrousd)} reserved or unconfirmed`}. {task.mode==='local-tool'?'No provider charge.':'Provider invoice cost unverified.'}</p>
    {task.artifacts.length>0&&<ul className="execution-artifacts">{task.artifacts.map(item=><li key={item.artifactId}>
      <a href={executionAPI.artifact(item.artifactId)} download={item.name}>Download {item.name}</a> <small>{Math.ceil(item.sizeBytes/1024)} KB</small></li>)}</ul>}
    {!!task.remoteFiles?.length&&<ul className="execution-artifacts" aria-label="Verified Drive files">{task.remoteFiles.map(file=><li key={file.id}>
      {file.privateLink?<a href={file.privateLink} target="_blank" rel="noreferrer">{file.name}</a>:file.name}
      {' · Verified file ID '}{file.id}
    </li>)}</ul>}
    {task.receipts.length>0&&<details className="operations-disclosure"><summary>Tool receipts ({task.receipts.length})</summary>
      <ul>{task.receipts.map((receipt,index)=><li key={index}>{label(receipt.operationId)} · {receipt.elapsedMs} ms</li>)}</ul></details>}
    <ol className="simulation-feed" aria-label="Execution timeline">{task.events.slice(-16).map(event=><li key={event.eventId}>
      <time dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</time>
      <span>{event.summary}</span></li>)}</ol>
  </details>
}
