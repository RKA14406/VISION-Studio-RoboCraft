import type {APIRequestContext} from '@playwright/test'
import {createHash} from 'node:crypto'
import type {ExecutionSnapshot,Task} from '../src/contracts/execution.ts'

// Read only the existing owner's scoped snapshot and artifacts. No model calls,
// approval decisions, external checks, prompts, tool arguments or file bodies in output.
export async function auditMission(request:APIRequestContext,origin:string,company:string,taskId?:string){
  if(!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin)||!company)throw Error('A loopback Atlas workspace is required.')
  const get=async(path:string)=>{
    const response=await request.get(origin+'/api/employee/'+path,{headers:{'X-Vision-Company':company},maxRedirects:0})
    if(!response.ok())throw Error('Owner-scoped verification failed with HTTP '+response.status())
    return response
  }
  const data:ExecutionSnapshot=await (await get('snapshot')).json()
  if(data.companyId!==company)throw Error('Wrong company.')
  const root=data.tasks.find(task=>!task.parentTaskId&&task.plan?.modelRoute&&(!taskId||task.taskId===taskId))
  if(!root)throw Error('No matching company AI mission in the recent history. No local run was substituted.')
  const trace:Task[]=[root]
  const handoffs=root.receipts.filter(row=>row.operationId==='company.delegate-task')
  for(const id of root.childTaskIds??[]){
    const task=data.tasks.find(t=>t.taskId===id&&t.parentTaskId===root.taskId&&t.rootTaskId===root.taskId)
    if(!task)throw Error('A child is missing from recent history. Cannot validate the tree.')
    trace.push(task)
  }
  const total={requests:0,estimatedMicrousd:0,unconfirmedMicrousd:0}
  const tasks=[]
  for(const task of trace){
    if(task.companyId!==company||task.mode!=='model')throw Error('Unexpected mission identity.')
    const {requests,estimatedMicrousd,unconfirmedMicrousd}=task.usage
    total.requests+=requests
    total.estimatedMicrousd+=estimatedMicrousd
    total.unconfirmedMicrousd+=unconfirmedMicrousd
    const files=[]
    for(const item of task.artifacts){
      const receipt=task.receipts.find(r=>r.artifactRefs.includes(item.artifactId))
      if(!receipt||item.companyId!==company||item.taskId!==task.taskId||!/^[-a-f0-9]+$/.test(item.artifactId))throw Error('Unbound artifact.')
      const bytes=await (await get('artifacts/'+item.artifactId)).body()
      const digest=createHash('sha256').update(bytes).digest('hex')
      if(!bytes.length||bytes.length!==item.sizeBytes||digest!==item.digest)throw Error('Artifact integrity check failed.')
      files.push({id:item.artifactId,operation:receipt.operationId,type:item.mediaType,bytes:bytes.length,sha256:digest})
    }
    const returned=task===root?undefined:handoffs.some(r=>r.args&&'employeeId' in r.args&&r.args.employeeId===task.employeeId&&JSON.parse(r.result).taskId===task.taskId)
    const events=task.events.map(e=>e.type)
    const decisions=task.decisions.map(d=>({tool:d.approval.operationId,digest:d.approval.digest,approved:d.approved,at:d.decidedAt}))
    const github=task.receipts.find(r=>r.operationId==='github.inspect-public')
    if(github){
      const first=task.events.findIndex(e=>e.type==='external.requested'&&e.summary.startsWith('GitHub '))
      const decision=task.decisions.find(d=>d.approval.operationId===github.operationId&&d.approved&&JSON.stringify(d.approval.args)===JSON.stringify(github.args))
      if(!decision||first<0||!events.slice(0,first).includes('approval.granted')||decision.decidedAt>task.events[first].occurredAt||
        !task.events.slice(first+1).some(e=>e.type==='external.responded'&&e.summary.startsWith('GitHub ')&&e.summary.includes('HTTP 200 '))||
        !files.some(file=>file.operation===github.operationId))throw Error('GitHub receipt lacks ordered approval and HTTP evidence.')
    }
    tasks.push({id:task.taskId,employeeId:task.employeeId,status:task.status,returned,model:task.model,usage:task.usage,
      providerReceipts:task.modelReceipts??[],operations:task.receipts.map(r=>r.operationId),events,decisions,files})
  }
  return {root:root.taskId,planDigest:root.plan!.digest,total,tasks,
    scope:'Local evidence only. Reconcile request IDs and charges with the provider. Check file contents and public attribution separately.'}
}
