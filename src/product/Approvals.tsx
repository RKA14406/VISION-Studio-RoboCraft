import { useEffect,useId,useState } from 'react'
import type { Employee,ExecutionSnapshot,Task } from '../contracts/execution'
import { executionAPI } from '../app/executionClient'
import { Icon } from '../ui/Icons'
import { abilityInfo, Button, Empty, errorText, money, PageTitle } from './shared'
import { TaskRows } from './Tasks'

type TaskLink=(id:string)=>void
const approvalFields:Record<string,string>={title:'Title',body:'Report content',query:'Search terms',caption:'Caption',endCaption:'Closing caption',
  unitCostMinor:'Unit cost in fils',fixedCostMinor:'Fixed cost in fils',quantity:'Quantity',scope:'Authorized scope'}

export function ApprovalCard({task,employee,open}:{task:Task;employee?:Employee;open?:TaskLink}){
  const upload=task.approval?.upload
  const approval=task.approval
  const [clock,setClock]=useState(Date.now)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const labelId=useId()
  useEffect(()=>{
    if(!approval)return
    const timer=window.setInterval(()=>setClock(Date.now()),500)
    return ()=>clearInterval(timer)
  },[approval])
  if(!approval)return null
  const remaining=Math.max(0,Math.ceil((approval.expiresAt-clock)/1000))
  async function decide(approved:boolean){
    if(!approval||busy||!remaining)return
    setBusy(true);setError('')
    try{await executionAPI.approve(task.taskId,approval.digest,approved)}
    catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  return <section className="wf-card wf-approval" aria-labelledby={labelId}>
    <div className="wf-approval-title"><span className="wf-row-icon"><Icon name="alert" size={20}/></span><div>
      <h2 id={labelId}>{upload?'Upload files to private Google Drive':abilityInfo[approval.operationId].label}</h2>
      <p>{employee?.name??'Employee'} is requesting approval. {open&&<button type="button" className="wf-link" onClick={()=>open(task.taskId)}>Open related task</button>}</p>
    </div><span className="wf-hint">{remaining?remaining+' sec remaining':'Approval expired'}</span></div>
    {upload?<><dl className="wf-facts"><div><dt>Authorized account</dt><dd>{upload.account}</dd></div>
      <div><dt>Destination</dt><dd><a target="_blank" rel="noreferrer" href={'https://drive.google.com/drive/folders/'+upload.folderId}>Private Google Drive folder</a><small>{upload.folderId}</small></dd></div>
      <div><dt>Estimated inference so far</dt><dd>{money(upload.modelCostMicrousd)}</dd></div></dl>
      <ul className="wf-approval-files">{upload.files.map(file=><li key={file.artifactId}><strong>{file.name}</strong>
        <small>{file.sizeBytes.toLocaleString()} bytes · SHA-256</small><code>{file.digest}</code></li>)}</ul></>:
      <dl className="wf-facts"><div><dt>Estimated inference so far</dt><dd>{money(task.usage.estimatedMicrousd)}</dd></div>
        {Object.entries(approval.args).map(([key,value])=><div key={key}><dt>{approvalFields[key]??key}</dt>
          <dd dir="auto">{Array.isArray(value)?value.join(', '):value}</dd></div>)}</dl>}
    <p>{upload?'Approving uploads these exact files to the folder above while keeping its existing sharing permissions.':'Approving runs this exact action with the values shown.'} Declining stops the proposed action.</p>
    {error&&<p className="wf-error" role="alert">{error}</p>}
    <div className="wf-actions"><Button disabled={busy||!remaining} onClick={()=>void decide(false)}>Decline</Button>
      <Button disabled={busy||!remaining} kind="primary" icon="check" onClick={()=>void decide(true)}>Approve exact action</Button></div>
  </section>
}

export function ApprovalInbox({snapshot,open}:{snapshot:ExecutionSnapshot;open:TaskLink}){
  const tasks=snapshot.tasks.filter(task=>task.approval)
  const decided=snapshot.tasks.filter(task=>task.decisions?.length)
  return <><PageTitle title="Approvals" subtitle="Review the exact actions your team is asking you to authorize."/>
    <div className="wf-stack">{tasks.length?tasks.map(task=><ApprovalCard key={task.taskId} task={task}
      employee={snapshot.employees.find(employee=>employee.employeeId===task.employeeId)} open={open}/>):
      <Empty icon="check" title="You're up to date" description="New requests will appear here when an employee needs your permission."/>}
      {decided.length>0&&<section className="wf-card"><div className="wf-panel-head"><h2>Recent decisions</h2></div><TaskRows snapshot={snapshot} tasks={decided} open={open}/></section>}
    </div>
  </>
}
