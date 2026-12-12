import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { capabilityCatalog,taskActive } from '../src/contracts/execution.ts'
import type { Artifact,Availability,CapabilityId,Employee,ExecutionEventType,Task,TaskInput,TaskStatus,ToolArgs,UploadApproval } from '../src/contracts/execution.ts'
import { ExecutionStorage,hash } from './storage.ts'
import { companyInput,employeeInput,object,operation,RequestError,taskInput,toolArgs } from './validation.ts'
import { groqAdapter,limits,ModelInputError,ModelRateLimitError,ModelResponseError,ModelToolSerializationError,openAIAdapter,priced } from './model.ts'
import type { ModelAdapter,ModelSettings,ModelTurn } from './model.ts'
import { runTool } from './tools.ts'
import type { ToolResult } from './tools.ts'
import type { GoogleWorkspace } from './google.ts'
import { explicitOutputs,explicitUnsupported,missingObjective,missingOutputs,outputCapability,parseOutcome } from './customerOutcome.ts'

interface TaskTree {
  tasks:Task[]
  maxCost:number
  externalCalls:number
}
interface Job {
  task:Task
  controller:AbortController
  signal:AbortSignal
  approve?: (value:boolean)=>void
  tree:TaskTree
  delegator?:Employee
}
const discover='company.discover-employees'
const delegate='company.delegate-task'
const readSheet='google-sheets.read-range'
const writeDrive='google-drive.upload-artifacts'
const companyLimits={tasks:3,requests:18,parentRequests:12,parentRateLimitRetries:3,tools:11,deadlineMs:240000,externalCalls:36}
const isCompanyTool=(id:CapabilityId)=>id===discover||id===delegate||id===readSheet||id===writeDrive
function terminal(task:Task,status:TaskStatus,result:string|null) {
  task.status=status
  task.approval=null
  if(status==='failed'||status==='cancelled'||status==='blocked')task.error=result
  else task.result=result
}

export class ExecutionService {
  private jobs=new Map<string,Job>()
  private readonly adapter:ModelAdapter|null
  constructor(readonly store:ExecutionStorage,readonly availability:Availability,
    private readonly settings:ModelSettings|null,adapter?:ModelAdapter,private readonly google?:GoogleWorkspace) {
    this.adapter=settings?(adapter??(settings.runtimeAdapter==='groq-chat-completions'?groqAdapter(settings):openAIAdapter(settings))):null
    for(const task of store.interrupted()) {
      terminal(task,'failed','The worker restarted. Review the retained receipts before submitting again.')
      this.record(task,'task.failed','Interrupted by worker restart.')
    }
  }
  snapshot(company:string) {
    return {availability:this.availability,employees:this.store.employees(company),tasks:this.store.tasks(company),
      companyId:company,company:this.store.company(company)??undefined,google:this.google?.connection(company),
      usageTotal:this.store.usageTotal(company),spendingLimitMicrousd:this.settings?.capMicrousd}
  }
  createCompany(owner:string,value:unknown) {
    const input=companyInput(value)
    this.rejectCredential(input)
    const company={id:randomUUID(),...input}
    this.store.transaction(()=>{
      if(this.store.companies(owner).length>=24)throw new RequestError('Company limit reached.',409)
      this.store.saveCompany(owner,company)
    })
    return company
  }
  updateCompany(id:string,value:unknown) {
    if(!this.store.company(id))throw new RequestError('This workspace does not have an editable company profile.',404)
    const input=companyInput(value)
    this.rejectCredential(input)
    const company={id,...input}
    this.store.updateCompany(company)
    return company
  }
  revokeGoogle(company:string,id:string) {
    if(!this.google)throw new RequestError('Google Workspace is unavailable.',404)
    this.google.revoke(company,id)
  }
  saveEmployee(company:string,input:unknown) {
    const config=employeeInput(input,this.availability.model.id,this.availability.maxTaskMicrousd,this.availability.model.runtimeAdapter)
    this.rejectCredential(config)
    const previous=this.store.employees(company).find(item=>item.robotId===config.robotId)
    const account=this.google?.connection(company)
    if(config.connectedAccountRefs?.some(id=>account?.id!==id||account.revoked))
      throw new RequestError('Choose an active connection owned by this company.',403)
    if(previous&&this.store.hasActiveTask(company,previous.employeeId))
      throw new RequestError('Cancel the active task before updating this employee.',409)
    if(!previous&&this.store.employees(company).length>=24)throw new RequestError('Employee limit reached.',409)
    const employee:Employee={...config,schemaVersion:1,companyId:company,employeeId:previous?.employeeId??randomUUID(),
      connectedAccountRefs:config.connectedAccountRefs??[],scheduledResponsibilities:[]}
    this.store.saveEmployee(company,employee)
    return employee
  }
  enqueue(company:string,value:unknown) {
    const input=taskInput(value)
    this.rejectCredential(input)
    const fingerprint=hash(JSON.stringify(input))
    const previous=this.store.byRequest(company,input.requestId)
    if(previous) {
      if(previous.fingerprint!==fingerprint)throw new RequestError('Request ID is already used for different input.',409)
      return previous.task
    }
    const employee=this.store.employee(company,input.employeeId)
    if(!employee)throw new RequestError('Employee not found.',404)
    if(input.mode==='model'&&(!this.adapter||!this.settings||employee.model!==this.settings.model||
      employee.runtimeAdapter!==(this.settings.runtimeAdapter??'openai-responses')))
      throw new RequestError('AI unavailable. Configure an authorized model or run a local tool.',409)
    if(input.mode==='local-tool') {
      this.enforce(employee,input.operationId)
      if(isCompanyTool(input.operationId))throw new RequestError('Use an AI task for company capabilities.',409)
    }
    this.requireTaskSlot(company)
    const task=this.createTask(company,employee,input,fingerprint)
    this.start(task,employee,input)
    return task
  }
  private requireTaskSlot(company:string) {
    if([...this.jobs.values()].filter(job=>!job.task.parentTaskId).length>=3||this.store.hasActiveTask(company))
      throw new RequestError('A task is already running or waiting for approval.',409)
  }
  private start(task:Task,employee:Employee,input:TaskInput,earlier:Task[] = []) {
    const controller=new AbortController()
    const deadline=employee.grantedCapabilities.some(isCompanyTool)?companyLimits.deadlineMs:limits.deadlineMs
    const job:Job={controller,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(deadline)]),task,
      tree:{tasks:[task,...earlier],maxCost:employee.executionBudget.maxCostMicrousd,
        externalCalls:[task,...earlier].reduce((sum,row)=>sum+row.events.filter(event=>event.type==='external.requested').length,0)}}
    this.jobs.set(task.taskId,job)
    setImmediate(()=>{void this.execute(task,employee,input,job)})
  }
  private createTask(company:string,employee:Employee,input:TaskInput,fingerprint:string,parent?:Task) {
    const time=new Date().toISOString()
    const task:Task={taskId:randomUUID(),companyId:company,employeeId:employee.employeeId,robotId:employee.robotId,
      mode:input.mode,label:input.mode==='model'?input.prompt:capabilityCatalog[input.operationId].label,status:'queued',
      createdAt:time,updatedAt:time,events:[],artifacts:[],approval:null,decisions:[],result:null,error:null,receipts:[],
      usage:{requests:0,inputTokens:0,outputTokens:0,estimatedMicrousd:0,unconfirmedMicrousd:0}}
    if(parent) {
      task.parentTaskId=parent.taskId
      task.rootTaskId=parent.rootTaskId??parent.taskId
    }
    if(input.mode==='model'&&employee.model)task.model={id:employee.model,runtimeAdapter:employee.runtimeAdapter}
    if(input.mode==='model'&&input.expectedOutputs)task.expectedOutputs=[...new Set([...input.expectedOutputs,...explicitOutputs(input.prompt)])]
    this.store.transaction(()=>{
      this.addEvent(task,'task.queued','Task accepted.')
      this.store.createTask(task,input.requestId,fingerprint)
      if(parent) {
        (parent.childTaskIds??=[]).push(task.taskId)
        parent.status='waiting'
        this.addEvent(parent,'task.delegated','Waiting for '+employee.name+' to complete the subtask.')
        this.store.updateTask(parent)
      }
    })
    return task
  }
  clarify(company:string,id:string,value:unknown) {
    const task=this.store.task(company,id)
    if(!task)throw new RequestError('Task not found.',404)
    if(task.status!=='needs-information'||task.parentTaskId||!task.clarification||task.clarification.answer||!task.expectedOutputs)
      throw new RequestError('This task is not available for another reply. Start a new task if needed.',409)
    const employee=this.store.employee(company,task.employeeId)
    if(!this.adapter||!employee?.model||employee.model!==this.settings?.model||employee.runtimeAdapter!==(this.settings?.runtimeAdapter??'openai-responses'))
      throw new RequestError('The employee is not ready for AI tasks.',409)
    const {answer}=object(value,['answer'])
    if(typeof answer!=='string'||!answer.trim()||answer.length>1000||answer.includes('\0'))throw new RequestError('Enter a reply up to 1,000 characters.')
    this.rejectCredential(answer)
    this.requireTaskSlot(company)
    task.clarification.answer=answer.trim()
    task.expectedOutputs=[...new Set([...task.expectedOutputs,...explicitOutputs(answer)])]
    task.status='queued'
    task.result=null
    task.error=null
    this.record(task,'task.clarified','Owner supplied the requested information.')
    const children=(task.childTaskIds??[]).flatMap(childId=>this.store.task(company,childId)??[])
    this.start(task,employee,{mode:'model',employeeId:employee.employeeId,requestId:randomUUID(),prompt:task.label,expectedOutputs:task.expectedOutputs},children)
  }
  cancel(company:string,id:string) {
    const task=this.store.task(company,id)
    if(!task)throw new RequestError('Task not found.',404)
    if(!taskActive(task.status))throw new RequestError('Task has already finished.',409)
    this.jobs.get(id)?.controller.abort()
  }
  decide(company:string,id:string,digest:string,approved:boolean) {
    const task=this.store.task(company,id)
    if(!task)throw new RequestError('Task not found.',404)
    const job=this.jobs.get(id)
    if(!task.approval||task.approval.digest!==digest||Date.now()>=task.approval.expiresAt||job?.signal.aborted||!job?.approve)
      throw new RequestError('Approval is no longer valid for this exact action.',409)
    const resolve=job.approve
    job.approve=undefined
    resolve(approved)
  }
  shutdown() { for(const job of this.jobs.values())job.controller.abort() }
  private rejectCredential(value:unknown) {
    const text=JSON.stringify(value)
    if(this.settings?.key&&text.includes(this.settings.key)||this.google?.containsCredential(text))
      throw new RequestError('Credential-like input denied.')
  }
  private async execute(task:Task,employee:Employee,input:TaskInput,job:Job) {
    try {
      job.signal.throwIfAborted()
      task.status='running'
      if(task.parentTaskId)this.record(task,'task.received','Coworker subtask started with this employee’s own grants.')
      else this.record(task,'task.started',input.mode==='model'?'AI task started.':'Local tool run started.')
      if(input.mode==='model'&&task.expectedOutputs&&this.preflight(task,employee,input.prompt,job))return
      const result=input.mode==='local-tool'
        ? await this.tool(task,employee,input.operationId,input.args,job)
        : await this.model(task,employee,input.prompt,job)
      job.signal.throwIfAborted()
      if(task.expectedOutputs)this.finishCustomer(task,result,job)
      else this.finish(task,'completed',result,'Task completed.')
    } catch(error) {
      const status=job.signal.aborted&&job.signal.reason?.name!=='TimeoutError'?'cancelled':
        job.signal.aborted?'failed':error instanceof RequestError?'blocked':'failed'
      const message=status==='cancelled'?'Cancelled by owner.':
        job.signal.aborted?'Execution timed out.':
        error instanceof RequestError||error instanceof ModelResponseError?error.message:
        'Execution failed. Completed tool receipts and any reserved model cost remain visible.'
      const businessStatus=task.expectedOutputs&&status==='blocked'&&error instanceof RequestError&&error.status===403?'needs-permission':status
      this.finish(task,businessStatus,message,message)
    } finally {
      this.jobs.delete(task.taskId)
    }
  }
  private finish(task:Task,status:Exclude<TaskStatus,'queued'|'running'|'waiting'|'approval'>,result:string,summary:string) {
    terminal(task,status,result)
    this.record(task,`task.${status}`,summary)
  }
  private preflight(task:Task,employee:Employee,prompt:string,job:Job) {
    const question=!task.clarification?.answer&&missingObjective(prompt)
    if(question) {
      task.clarification={question}
      this.finish(task,'needs-information',question,'The task needs an objective before work can begin.')
      return true
    }
    if(explicitUnsupported(prompt)||task.clarification?.answer&&explicitUnsupported(task.clarification.answer)) {
      this.finish(task,'unsupported','This workspace cannot create the requested file format. A plain-text report is available when the employee has that ability.','Requested format is unavailable.')
      return true
    }
    const grants=this.availableGrants(employee,job.delegator)
    const unavailable=task.expectedOutputs!.filter(kind=>{
      const id=outputCapability[kind]
      return !grants.includes(id)&&(!grants.includes(delegate)||id===writeDrive)
    })
    if(!unavailable.length)return false
    task.missingOutputs=unavailable
    const labels=unavailable.map(kind=>capabilityCatalog[outputCapability[kind]].label).join(', ')
    this.finish(task,'needs-permission','This employee needs the following ability or connected account: '+labels+'.','Required access is missing.')
    return true
  }
  private finishCustomer(task:Task,raw:string,job:Job) {
    const outcome=parseOutcome(raw)
    const summary=outcome?.summary??raw.slice(0,2000)
    const expected=[...new Set([...task.expectedOutputs!,...(outcome?.outputs??[])])]
    const missing=missingOutputs(expected,task.parentTaskId?[task]:job.tree.tasks)
    task.missingOutputs=missing
    if(outcome?.status==='needs-information') {
      if(!task.clarification)task.clarification={question:summary}
      this.finish(task,'needs-information',summary,'Employee asked for more information.')
    } else if(!outcome||outcome.status==='partial'||outcome.status==='completed'&&missing.length) {
      this.finish(task,'partial',summary,missing.length?'Some requested outputs could not be verified.':'The outcome could not be confirmed as complete.')
    } else {
      this.finish(task,outcome.status,summary,outcome.status==='completed'?'Task completed.':'Employee reported a limitation.')
    }
  }
  private enforce(employee:Employee,id:CapabilityId) {
    if(!employee.grantedCapabilities.includes(id))throw new RequestError('Capability is not granted for this employee.',403)
    if(!this.availability.media&&id.startsWith('media-production.'))throw new RequestError('Local media tools are unavailable.',409)
  }
  private eligible(employee:Employee) {
    return this.store.employees(employee.companyId).filter(other=>other.employeeId!==employee.employeeId&&other.acceptsDelegation&&
      this.settings&&other.model===this.settings.model&&other.runtimeAdapter===(this.settings.runtimeAdapter??'openai-responses')&&
      other.executionBudget.maxCostMicrousd>0)
  }
  private async delegateTask(task:Task,employee:Employee,args:{employeeId:string;objective:string},job:Job) {
    if(task.parentTaskId||job.tree.tasks.length>=companyLimits.tasks)
      throw new RequestError('This task tree cannot delegate again.',409)
    const receiver=this.eligible(employee).find(other=>other.employeeId===args.employeeId)
    if(!receiver)throw new RequestError('The receiving employee is not eligible in this company.',403)
    this.rejectCredential(args)
    const input:TaskInput={mode:'model',employeeId:receiver.employeeId,requestId:randomUUID(),prompt:args.objective,
      ...(task.expectedOutputs?{expectedOutputs:[]}:{})}
    const child=this.createTask(task.companyId,receiver,input,hash(JSON.stringify(input)),task)
    const controller=new AbortController()
    const childJob:Job={task:child,controller,tree:job.tree,delegator:employee,signal:AbortSignal.any([job.signal,controller.signal])}
    job.tree.tasks.push(child)
    this.jobs.set(child.taskId,childJob)
    await this.execute(child,receiver,input,childJob)
    job.signal.throwIfAborted()
    task.status='running'
    this.record(task,'task.child-returned',receiver.name+' returned a subtask with status '+child.status+'.')
    return JSON.stringify({taskId:child.taskId,employee:receiver.name,status:child.status,result:child.result,error:child.error})
  }
  private googleConnection(employee:Employee) {
    const connection=this.google?.connection(employee.companyId)
    if(!connection||connection.revoked||!employee.connectedAccountRefs.includes(connection.id))
      throw new RequestError('Employee has no active authorization for this Google resource.',403)
    return connection
  }
  private auditExternal(task:Task,job:Job,step:string,status?:number,elapsedMs?:number) {
    if(status!==undefined) {
      this.record(task,'external.responded',step+' returned HTTP '+status+' in '+elapsedMs+' ms.')
      return
    }
    if(job.tree.externalCalls>=companyLimits.externalCalls)throw new RequestError('External request limit reached.',409)
    job.tree.externalCalls++
    this.record(task,'external.requested',step+' requested.')
  }
  private async tool(task:Task,employee:Employee,id:CapabilityId,value:unknown,job:Job) {
    job.signal.throwIfAborted()
    this.enforce(employee,id)
    const args=toolArgs(id,value)
    this.rejectCredential(args)
    if(task.receipts.length>=this.toolLimit(employee))throw new RequestError('Tool-call limit reached.',409)
    if(job.delegator&&!this.availableGrants(employee,job.delegator).includes(id))
      throw new RequestError('This capability is outside the delegated scope.',403)
    const upload=id===writeDrive&&'artifactIds' in args?this.prepareUpload(task,employee,args.artifactIds,job):undefined
    if(upload||employee.approvalPolicies.includes(id))await this.awaitApproval(task,id,args,job,upload?.preview)
    job.signal.throwIfAborted()
    const start=performance.now()
    this.record(task,'tool.invoked',capabilityCatalog[id].label)
    let output:ToolResult
    const audit=(step:string,status?:number,elapsedMs?:number)=>this.auditExternal(task,job,step,status,elapsedMs)
    if(id===discover) {
      const employees=this.eligible(employee).slice(0,12).map(other=>({id:other.employeeId,name:other.name,role:other.role,
        capabilities:this.availableGrants(other,employee)}))
      output={result:JSON.stringify(employees)}
    } else if(id===delegate&&'objective' in args) {
      output={result:await this.delegateTask(task,employee,args,job)}
    } else if(id===readSheet) {
      const connection=this.googleConnection(employee)
      output={result:await this.google!.readRange(connection,job.signal,audit)}
    } else if(upload) {
      const connection=this.googleConnection(employee)
      if(connection.id!==upload.preview.connectionId)throw new RequestError('Upload authorization changed after approval.',403)
      output={result:await this.google!.upload(connection,upload.artifacts,job.signal,audit,file=>{
        const files=task.remoteFiles??=[]
        if(!files.some(other=>other.id===file.id))files.push(file)
        this.record(task,'external.responded','Verified private Drive file '+file.name+' ('+file.id+').')
      })}
    } else output=await runTool(id,args,employee,job.signal,this.store.company(task.companyId)??undefined)
    job.signal.throwIfAborted()
    this.rejectCredential(output.result)
    this.store.transaction(()=>{
      const refs:string[]=[]
      if(output.artifact) {
        const artifact:Artifact={schemaVersion:1,artifactId:randomUUID(),companyId:task.companyId,taskId:task.taskId,
          kind:output.artifact.kind,mediaType:output.artifact.mediaType,name:output.artifact.name,
          sizeBytes:output.artifact.bytes.byteLength,digest:hash(output.artifact.bytes)}
        this.store.storeArtifact(artifact,output.artifact.bytes)
        task.artifacts.push(artifact)
        refs.push(artifact.artifactId)
        this.addEvent(task,'artifact.created',artifact.name,refs)
      }
      task.receipts.push({operationId:id,elapsedMs:Math.round(performance.now()-start),artifactRefs:refs,result:output.result,args})
      this.addEvent(task,'tool.completed',capabilityCatalog[id].label,refs)
      this.store.updateTask(task)
    })
    return output.result
  }
  private prepareUpload(task:Task,employee:Employee,ids:string[],job:Job) {
    const connection=this.googleConnection(employee)
    const artifacts=ids.map(id=>{
      const artifact=this.store.artifact(task.companyId,id)
      if(!artifact||artifact.record.taskId!==task.taskId||artifact.bytes.length!==artifact.record.sizeBytes||
        artifact.bytes.length>5_000_000||hash(artifact.bytes)!==artifact.record.digest)
        throw new RequestError('Upload requires verified artifacts created by this task.',403)
      return artifact
    })
    if(new Set(artifacts.map(artifact=>artifact.record.name)).size!==artifacts.length)
      throw new RequestError('Choose only one artifact for each destination filename.',409)
    const preview:UploadApproval={connectionId:connection.id,account:connection.account,folderId:connection.folderId,
      files:artifacts.map(({record:{artifactId,name,mediaType,digest,sizeBytes}})=>({artifactId,name,mediaType,digest,sizeBytes})),
      modelCostMicrousd:job.tree.tasks.reduce((sum,item)=>sum+item.usage.estimatedMicrousd,0)}
    return {preview,artifacts}
  }
  private async awaitApproval(task:Task,id:CapabilityId,args:ToolArgs,job:Job,upload?:UploadApproval) {
    const expiresAt=Date.now()+60000
    const digest=hash(JSON.stringify([task.companyId,task.employeeId,task.taskId,task.mode,id,args,expiresAt,task.receipts.length,upload]))
    task.approval={digest,operationId:id,args,expiresAt,upload}
    task.status='approval'
    const signal=AbortSignal.any([job.signal,AbortSignal.timeout(60000)])
    signal.throwIfAborted()
    const approved=await new Promise<boolean>((resolve,reject)=>{
      const onAbort=()=>{job.approve=undefined;reject(new RequestError('Approval expired or execution was cancelled.',409))}
      signal.addEventListener('abort',onAbort,{once:true})
      job.approve=value=>{signal.removeEventListener('abort',onAbort);resolve(value)}
      this.record(task,'approval.required',`Confirm ${capabilityCatalog[id].label.toLowerCase()}.`)
    })
    const decision=task.approval
    task.approval=null
    if(decision)(task.decisions??=[]).push({approval:decision,approved,decidedAt:new Date().toISOString()})
    if(!approved) {
      this.record(task,'approval.rejected','Owner declined the action.')
      throw new RequestError('Owner declined the action.',409)
    }
    task.status='running'
    this.record(task,'approval.granted','Owner approved the exact arguments.')
  }
  private toolLimit(employee:Employee) {
    return employee.grantedCapabilities.some(isCompanyTool)?companyLimits.tools:limits.tools
  }
  private async model(task:Task,employee:Employee,prompt:string,job:Job) {
    const settings=this.settings!,adapter=this.adapter!
    const input:unknown[]=[{role:'user',content:prompt}]
    if(task.expectedOutputs?.length)input.push({role:'user',content:'Requested verifiable outputs: '+task.expectedOutputs.join(', ')+'.'})
    if(task.clarification?.answer)input.push({role:'assistant',content:task.clarification.question},
      {role:'user',content:task.clarification.answer},
      {role:'user',content:'Continue this task. Earlier tool receipts exist for: '+task.receipts.map(r=>r.operationId).join(', ')+'. Do not repeat completed actions.'})
    const callIds=new Set<string>()
    const artifactActions=new Set(task.receipts.flatMap(r=>r.args&&'title' in r.args?[hash(JSON.stringify([r.operationId,r.args]))]:[]))
    let rateLimitRetries=0
    let previousRateLimited=false
    let retriedSerialization=false
    let summarizeOnly=false
    const companyParent=!task.parentTaskId&&employee.grantedCapabilities.some(isCompanyTool)
    const requestLimit=(companyParent?companyLimits.parentRequests:limits.requests)-task.usage.requests
    const retryLimit=companyParent?companyLimits.parentRateLimitRetries:1
    for(let index=0;index<requestLimit;index++) {
      job.signal.throwIfAborted()
      const modelEmployee={...employee,grantedCapabilities:this.availableGrants(employee,job.delegator)}
      const reserve=priced(settings.pricing,limits.inputReserveTokens,limits.outputTokens)
      if(task.usage.estimatedMicrousd+task.usage.unconfirmedMicrousd+reserve>employee.executionBudget.maxCostMicrousd)
        throw new RequestError('Employee model budget is too low for the next request.',409)
      if(job.tree.tasks.reduce((sum,item)=>sum+item.usage.estimatedMicrousd+item.usage.unconfirmedMicrousd,0)+reserve>job.tree.maxCost)
        throw new RequestError('Shared parent budget is too low for the next request.',409)
      if(job.tree.tasks.reduce((sum,item)=>sum+item.usage.requests,0)>=companyLimits.requests)
        throw new RequestError('Shared model request limit reached.',409)
      this.store.transaction(()=>{
        if(!this.store.reserve(reserve,settings.capMicrousd))throw new RequestError('Pilot model spending cap reached.',409)
        task.usage.unconfirmedMicrousd+=reserve
        task.usage.requests++
        this.addEvent(task,'model.requested','Model request prepared with a reserved cost ceiling.')
        this.store.updateTask(task)
      })
      let streaming=false
      let turn:ModelTurn
      try {
        turn=await adapter.turn(input,modelEmployee,job.signal,()=>{
          if(streaming||job.signal.aborted)return
          streaming=true
          this.record(task,'model.streaming','Model response is streaming.')
        },!!task.expectedOutputs,summarizeOnly)
      } catch(error) {
        if(error instanceof ModelToolSerializationError&&task.expectedOutputs&&!retriedSerialization&&index+1<requestLimit){
          retriedSerialization=true
          summarizeOnly=task.receipts.some(receipt=>receipt.operationId!=='company.discover-employees')&&
            !missingOutputs(task.expectedOutputs,task.parentTaskId?[task]:job.tree.tasks).length
          this.record(task,'model.completed','The provider returned an invalid proposal. Retrying once within existing request and cost limits.')
          continue
        }
        const localRejection=error instanceof ModelInputError
        if(!localRejection&&!(error instanceof ModelRateLimitError))throw error
        const retry=!localRejection&&!previousRateLimited&&rateLimitRetries<retryLimit&&
          index+1<requestLimit&&error.backoffMs<=limits.rateLimitBackoffMs
        this.store.transaction(()=>{
          this.store.release(reserve)
          task.usage.unconfirmedMicrousd-=reserve
          if(localRejection)task.usage.requests--
          else this.addEvent(task,'model.rate-limited',retry?'Provider rate limit reached. Waiting for one retry.':'Provider rate limit reached.')
          this.store.updateTask(task)
        })
        if(localRejection)throw error
        if(!retry)throw new RequestError(error.message,429)
        rateLimitRetries++
        previousRateLimited=true
        await wait(error.backoffMs,undefined,{signal:job.signal})
        continue
      }
      previousRateLimited=false
      const actual=priced(settings.pricing,turn.inputTokens,turn.outputTokens)
      const overLimit=actual>reserve||turn.inputTokens>limits.inputReserveTokens||turn.outputTokens>limits.outputTokens
      this.store.transaction(()=>{
        if(overLimit)this.store.lockSpend(settings.capMicrousd)
        else this.store.release(reserve-actual)
        task.usage.inputTokens+=turn.inputTokens
        task.usage.outputTokens+=turn.outputTokens
        task.usage.estimatedMicrousd+=actual
        task.usage.unconfirmedMicrousd-=reserve
        if(turn.requestId)(task.modelReceipts??=[]).push({
          requestId:turn.requestId,inputTokens:turn.inputTokens,outputTokens:turn.outputTokens,
          estimatedMicrousd:actual,elapsedMs:turn.elapsedMs,quota:turn.quota,
        })
        this.addEvent(task,'model.completed',`Model response received in ${turn.elapsedMs} ms.`)
        this.store.updateTask(task)
      })
      if(overLimit)
        throw new RequestError('Model usage exceeded the reserved envelope. Lane stopped.',409)
      if(!turn.calls.length) {
        if(!turn.summary)throw new RequestError('Model did not return a structured summary.',409)
        this.rejectCredential(turn.summary)
        return turn.summary
      }
      if(summarizeOnly)throw new RequestError('A summary-only response proposed an action.',409)
      if(turn.calls.length+task.receipts.length>this.toolLimit(employee))
        throw new RequestError('Model exceeded the tool-call ceiling.',409)
      const calls=turn.calls.map(call=>{
        if(callIds.has(call.id))throw new RequestError('Duplicate model operation was blocked.',409)
        callIds.add(call.id)
        const id=operation(call.operation)
        this.enforce(modelEmployee,id)
        const args=toolArgs(id,call.args)
        this.rejectCredential(args)
        if('title' in args) {
          const fingerprint=hash(JSON.stringify([id,args]))
          if(artifactActions.has(fingerprint))throw new RequestError('Duplicate artifact action was blocked.',409)
          artifactActions.add(fingerprint)
        }
        return {callId:call.id,id,args}
      })
      input.push(...turn.carry)
      for(const call of calls) {
        const result=await this.tool(task,employee,call.id,call.args,job)
        const {operationId,elapsedMs,artifactRefs}=task.receipts.at(-1)!
        input.push({type:'function_call_output',call_id:call.callId,output:JSON.stringify({result,receipt:{operationId,elapsedMs,artifactRefs}})})
      }
    }
    throw new RequestError('Model request limit reached.',409)
  }
  private availableGrants(employee:Employee,delegator?:Employee) {
    const account=this.google?.connection(employee.companyId)
    const hasGoogle=!!account&&!account.revoked&&employee.connectedAccountRefs.includes(account.id)
    const delegatedRead=!!account&&!!delegator?.connectedAccountRefs.includes(account.id)&&delegator.grantedCapabilities.includes(readSheet)
    return employee.grantedCapabilities.filter(id=>
      (!delegator||(id!==discover&&id!==delegate&&id!==writeDrive))&&
      (id!==readSheet||hasGoogle&&(!delegator||delegatedRead))&&(id!==writeDrive||hasGoogle))
  }
  private addEvent(task:Task,type:ExecutionEventType,summary:string,artifactRefs:string[]=[]) {
    const occurredAt=new Date().toISOString()
    task.updatedAt=occurredAt
    const cursor=this.store.cursor(task.companyId)
    task.events.push({schemaVersion:1,eventId:`${task.companyId}.${cursor}`,cursor,companyId:task.companyId,
      occurredAt,taskId:task.taskId,correlationId:task.rootTaskId??task.taskId,employeeId:task.employeeId,robotId:task.robotId,
      type,summary,artifactRefs,executionMode:task.mode})
  }
  private record(task:Task,type:ExecutionEventType,summary:string) {
    this.store.transaction(()=>{this.addEvent(task,type,summary);this.store.updateTask(task)})
  }
}
