import {afterEach,describe,expect,it,vi} from 'vitest'
import {ExecutionService} from '../server/execution'
import {ExecutionStorage,hash} from '../server/storage'
import {GoogleWorkspace,googleSettings} from '../server/google'
import type {ModelAdapter,ModelSettings,ModelTurn} from '../server/model'
import { ModelRateLimitError,ModelToolSerializationError } from '../server/model'
import type {CapabilityId,EmployeeInput,Task} from '../src/contracts/execution'

const discover='company.discover-employees'
const delegate='company.delegate-task'
const sheet='google-sheets.read-range'
const drive='google-drive.upload-artifacts'
const report='documents-productivity.draft-document'
const calc='data-bi.calculate-metric'
const model='openai/gpt-oss-120b'
const settings:ModelSettings={model,key:'model-test-key',runtimeAdapter:'groq-chat-completions',capMicrousd:250000,
  pricing:{inputMicrousdPerMillion:330000,outputMicrousdPerMillion:710000}}
const googleConfiguration=googleSettings({
  VISION_GOOGLE_COMPANY_ID:'company-a',VISION_GOOGLE_ACCOUNT:'pilot@example.test',
  VISION_GOOGLE_SPREADSHEET_ID:'test_sheet',VISION_GOOGLE_RANGE:'Pilot!A1:B6',VISION_GOOGLE_FOLDER_ID:'private_folder',
  VISION_GOOGLE_CLIENT_ID:'test-client',VISION_GOOGLE_CLIENT_SECRET:'oauth-fixture-secret',VISION_GOOGLE_REFRESH_TOKEN:'oauth-fixture-refresh',
})!
const cleanup:(()=>void)[]=[]
afterEach(()=>{for(const close of cleanup.splice(0))close()})
function fixture(turn:ModelAdapter['turn'],googleFetch?:typeof fetch) {
  const store=new ExecutionStorage(':memory:')
  const google=googleFetch?new GoogleWorkspace(googleConfiguration,store,googleFetch):undefined
  const service=new ExecutionService(store,{
    model:{id:model,status:'available',runtimeAdapter:'groq-chat-completions'},maxTaskMicrousd:250000,media:false,
  },settings,{turn},google)
  cleanup.push(()=>{service.shutdown();store.close()})
  return {service,store,google}
}
function profile(name:string,grants:CapabilityId[],overrides:Partial<EmployeeInput>={}):EmployeeInput {
  return {departmentId:name,robotId:name,name,role:name,instructions:'Instructions for '+name,runtimeAdapter:'groq-chat-completions',model,
    grantedCapabilities:grants,skillRefs:[],knowledgeScope:[],approvalPolicies:[],
    executionBudget:{maxCostMicrousd:50000},...overrides}
}
function response(calls:ModelTurn['calls']=[],summary:string|null=null):ModelTurn {
  return {calls,carry:[],summary,inputTokens:20,outputTokens:10,elapsedMs:1}
}
function propose(id:CapabilityId,args:unknown,name=id) {
  return response([{operation:id,id:name,args}])
}
function submit(service:ExecutionService,employeeId:string,requestId='objective') {
  return service.enqueue('company-a',{employeeId,requestId,mode:'model',prompt:'Review the business objective.'})
}
const outcome=(status:string,summary:string,requiredOutputs:string[]=[])=>response([],JSON.stringify({status,summary,requiredOutputs}))
async function when(store:ExecutionStorage,id:string,status:Task['status']) {
  return vi.waitFor(()=>{
    const task=store.task('company-a',id)!
    expect(task.status,task.error??'').toBe(status)
    return task
  },{timeout:3000})
}

describe('Customer task outcomes',()=>{
  it('keeps one clarification on the same task and uses the existing spend and request envelopes',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
      .mockResolvedValueOnce(outcome('needs-information','How many units?'))
      .mockImplementationOnce(async(input,_employee,_signal,_activity,customer)=>{
        expect(customer).toBe(true)
        expect(JSON.stringify(input)).toContain('How many units?')
        expect(JSON.stringify(input)).toContain('Six units')
        return outcome('completed','Six units confirmed.')
      })
    const {service,store}=fixture(turn)
    const employee=service.saveEmployee('company-a',profile('Assistant',[]))
    const start=service.enqueue('company-a',{mode:'model',employeeId:employee.employeeId,requestId:'ask',
      prompt:'Confirm the requested quantity.',expectedOutputs:[]})
    const waiting=await when(store,start.taskId,'needs-information')
    expect(waiting.clarification?.question).toBe('How many units?')
    expect(waiting.events.some(event=>event.type==='task.completed')).toBe(false)
    expect(()=>service.clarify('company-b',start.taskId,{answer:'Six units'})).toThrow(/not found/i)
    service.clarify('company-a',start.taskId,{answer:'Six units'})
    expect(()=>service.clarify('company-a',start.taskId,{answer:'Eight units'})).toThrow(/another reply/i)
    const finished=await when(store,start.taskId,'completed')
    expect(finished.clarification?.answer).toBe('Six units')
    expect(finished.usage.requests).toBe(2)
    expect(finished.events.some(event=>event.type==='task.clarified')).toBe(true)
  })

  it('blocks unsupported formats and unavailable authorization before inference',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service,store}=fixture(turn)
    const employee=service.saveEmployee('company-a',profile('Assistant',[report,drive]))
    const run=(prompt:string,requestId:string)=>service.enqueue('company-a',{mode:'model',employeeId:employee.employeeId,requestId,prompt,expectedOutputs:[]})
    const pdf=await when(store,run('Create a PDF for our managers.','pdf').taskId,'unsupported')
    expect(pdf.result).toContain('plain-text report')
    const upload=await when(store,run('Upload the file to Drive.','drive').taskId,'needs-permission')
    expect(upload.missingOutputs).toEqual(['drive-upload'])
    expect(turn).not.toHaveBeenCalled()
  })

  it('requires the actual artifact even when the model claims it succeeded',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>().mockResolvedValue(outcome('completed','Your report is ready.'))
    const {service,store}=fixture(turn)
    const employee=service.saveEmployee('company-a',profile('Assistant',[report]))
    const row=service.enqueue('company-a',{mode:'model',employeeId:employee.employeeId,requestId:'missing-file',
      prompt:'Create a report describing our service.',expectedOutputs:[]})
    const done=await when(store,row.taskId,'partial')
    expect(done.missingOutputs).toEqual(['report'])
    expect(done.artifacts).toEqual([])
  })

  it('keeps a genuine artifact and verified outcome together',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
      .mockResolvedValueOnce(propose(report,{title:'Service statement',body:'Synthetic business report.'}))
      .mockResolvedValueOnce(outcome('completed','The report is attached.',['report']))
    const {service,store}=fixture(turn)
    const employee=service.saveEmployee('company-a',profile('Assistant',[report]))
    const row=service.enqueue('company-a',{mode:'model',employeeId:employee.employeeId,requestId:'actual-file',
      prompt:'Create a report describing our service.',expectedOutputs:['report']})
    const done=await when(store,row.taskId,'completed')
    expect(done.artifacts).toHaveLength(1)
    expect(done.missingOutputs).toEqual([])
    expect(done.receipts[0].artifactRefs).toEqual([done.artifacts[0].artifactId])
  })

  it('recovers once from a Groq serialization error without executing completed tool actions again',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
      .mockResolvedValueOnce(propose(calc,{unitCostMinor:2500,quantity:6,fixedCostMinor:3000}))
      .mockRejectedValueOnce(new ModelToolSerializationError('Invalid proposal'))
      .mockResolvedValueOnce(outcome('completed','Verified 18 JOD.',['calculation']))
    const {service,store}=fixture(turn)
    const employee=service.saveEmployee('company-a',profile('Assistant',[calc]))
    const row=service.enqueue('company-a',{mode:'model',employeeId:employee.employeeId,requestId:'retry-result',
      prompt:'Verify the cost with the calculator.',expectedOutputs:['calculation']})
    const done=await when(store,row.taskId,'completed')
    expect(turn.mock.calls[2][5]).toBe(true)
    expect(done.receipts).toHaveLength(1)
    expect(done.usage.requests).toBe(3)
    expect(done.usage.unconfirmedMicrousd).toBeGreaterThan(0)
  })
})

describe('Autonomous company',()=>{
  it('allows bounded rate-limit recovery on separate parent turns',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
      .mockRejectedValueOnce(new ModelRateLimitError(0))
      .mockResolvedValueOnce(propose(discover,{scope:'company'}))
      .mockRejectedValueOnce(new ModelRateLimitError(0))
      .mockResolvedValueOnce(response([],'Checked the eligible company roster.'))
    const {service,store}=fixture(turn)
    const caller=service.saveEmployee('company-a',profile('Caller',[discover]))
    const done=await when(store,submit(service,caller.employeeId).taskId,'completed')
    expect(done.usage.requests).toBe(4)
    expect(done.events.filter(event=>event.type==='model.rate-limited')).toHaveLength(2)
    expect(done.usage.unconfirmedMicrousd).toBe(0)
  })
  it('discovers company peers, invokes the receiver with its own profile and resumes with its actual result',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service,store}=fixture(turn)
    const sender=service.saveEmployee('company-a',profile('Coordinator',[discover,delegate]))
    const receiver=service.saveEmployee('company-a',profile('Estimator',[calc,delegate,drive],{acceptsDelegation:true}))
    service.saveEmployee('company-b',profile('Foreign',[calc],{acceptsDelegation:true}))
    service.saveEmployee('company-a',profile('OptedOut',[calc]))
    turn.mockResolvedValueOnce(propose(discover,{scope:'company'}))
      .mockImplementationOnce(async input=>{
        const roster=JSON.stringify(input)
        expect(roster).toContain(receiver.employeeId)
        expect(roster).not.toMatch(/Foreign|OptedOut|upload-artifacts/)
        return propose(delegate,{employeeId:receiver.employeeId,objective:'Price the job using current rates.'})
      }).mockImplementationOnce(async(input,user)=>{
        expect(user.employeeId).toBe(receiver.employeeId)
        expect(user.instructions).toBe('Instructions for Estimator')
        expect(user.grantedCapabilities).toEqual([calc])
        expect(JSON.stringify(input)).toContain('Price the job')
        return propose(calc,{unitCostMinor:1500,quantity:4,fixedCostMinor:500})
      }).mockImplementationOnce(async input=>{
        expect(JSON.stringify(input)).toContain('6500 fils')
        return response([],'Verified 6.500 JOD')
      }).mockImplementationOnce(async(input,user)=>{
        expect(user.employeeId).toBe(sender.employeeId)
        expect(JSON.stringify(input)).toContain('Verified 6.500 JOD')
        return response([],'Company quote: 6.500 JOD')
      })
    const task=submit(service,sender.employeeId)
    const done=await when(store,task.taskId,'completed')
    const child=store.task('company-a',done.childTaskIds![0])!
    expect(child).toMatchObject({parentTaskId:task.taskId,rootTaskId:task.taskId,employeeId:receiver.employeeId,status:'completed'})
    expect(child.events.find(event=>event.type==='task.received')?.correlationId).toBe(task.taskId)
    expect(done.events.map(event=>event.type)).toEqual(expect.arrayContaining(['task.delegated','task.child-returned']))
    expect(done.result).toBe('Company quote: 6.500 JOD')
  })
  it.each(['self','foreign','opted-out'])('rejects %s delegation',async target=>{
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service,store}=fixture(turn)
    const caller=service.saveEmployee('company-a',profile('Caller',[delegate]))
    const receiver=service.saveEmployee(target==='foreign'?'company-b':'company-a',
      profile('Other',[calc],{acceptsDelegation:target!=='opted-out'}))
    turn.mockResolvedValueOnce(propose(delegate,{employeeId:target==='self'?caller.employeeId:receiver.employeeId,objective:'Check costs.'}))
    const done=await when(store,submit(service,caller.employeeId).taskId,'blocked')
    expect(done.childTaskIds).toBeUndefined()
    expect(turn).toHaveBeenCalledTimes(1)
  })
  it('blocks child recursion and returns the child failure to the parent',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service,store}=fixture(turn)
    const caller=service.saveEmployee('company-a',profile('Caller',[delegate],{acceptsDelegation:true}))
    const receiver=service.saveEmployee('company-a',profile('Worker',[delegate],{acceptsDelegation:true}))
    turn.mockResolvedValueOnce(propose(delegate,{employeeId:receiver.employeeId,objective:'Check costs.'}))
      .mockResolvedValueOnce(propose(delegate,{employeeId:caller.employeeId,objective:'Delegate back.'}))
      .mockImplementationOnce(async input=>{
        expect(JSON.stringify(input)).toContain('Capability is not granted')
        return response([],'No completed quote')
      })
    const done=await when(store,submit(service,caller.employeeId).taskId,'completed')
    expect(store.tasks('company-a')).toHaveLength(2)
    expect(store.task('company-a',done.childTaskIds![0])?.status).toBe('blocked')
  })
  it('shares the parent cap across separate child usage and preserves blocked history',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service,store}=fixture(turn)
    const caller=service.saveEmployee('company-a',profile('Caller',[delegate],{executionBudget:{maxCostMicrousd:8676}}))
    const receiver=service.saveEmployee('company-a',profile('Worker',[calc],{acceptsDelegation:true}))
    turn.mockResolvedValueOnce(propose(delegate,{employeeId:receiver.employeeId,objective:'Price a quote.'}))
    const done=await when(store,submit(service,caller.employeeId).taskId,'blocked')
    expect(store.task('company-a',done.childTaskIds![0])?.error).toContain('Shared parent budget')
    expect(turn).toHaveBeenCalledTimes(1)
  })
  it('cancels the active receiver and prevents another parent provider call',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service,store}=fixture(turn)
    const caller=service.saveEmployee('company-a',profile('Caller',[delegate]))
    const receiver=service.saveEmployee('company-a',profile('Worker',[calc],{acceptsDelegation:true}))
    turn.mockResolvedValueOnce(propose(delegate,{employeeId:receiver.employeeId,objective:'Price a quote.'}))
      .mockImplementationOnce(async(_input,_user,signal)=>new Promise((_resolve,reject)=>{
        signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
      }))
    const task=submit(service,caller.employeeId)
    const waiting=await when(store,task.taskId,'waiting')
    await vi.waitFor(()=>expect(turn).toHaveBeenCalledTimes(2))
    service.cancel('company-a',task.taskId)
    await when(store,task.taskId,'cancelled')
    await when(store,waiting.childTaskIds![0],'cancelled')
    expect(turn).toHaveBeenCalledTimes(2)
  })
})

describe('Google Workspace controlled transport',()=>{
  it.each([401,429,503])('reports HTTP %d without replaying the Sheets tool',async status=>{
    const fetcher=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({access_token:'oauth-access-fixture',expires_in:3600}))
      .mockResolvedValueOnce(new Response('provider detail not for model context',{status}))
    const turn=vi.fn<ModelAdapter['turn']>().mockResolvedValueOnce(propose(sheet,{scope:'company'}))
    const {service,store}=fixture(turn,fetcher)
    const user=service.saveEmployee('company-a',profile('Analyst',[sheet],{connectedAccountRefs:[googleConfiguration.connection.id]}))
    const task=await when(store,submit(service,user.employeeId).taskId,'blocked')
    expect(task.events.some(event=>event.summary.includes('HTTP '+status))).toBe(true)
    expect(task.error).not.toContain('provider detail')
    expect(task.receipts).toEqual([])
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(turn).toHaveBeenCalledTimes(1)
  })

  it('reconciles the same preallocated file after worker loss without a second create',async()=>{
    const store=new ExecutionStorage(':memory:')
    cleanup.push(()=>store.close())
    const fetcher=vi.fn<typeof fetch>()
    const bytes=Buffer.from('Verified quote')
    const artifact={record:{artifactId:'artifact_a',schemaVersion:1 as const,companyId:'company-a',taskId:'task_a',
      name:'quote.txt',kind:'report' as const,mediaType:'text/plain',sizeBytes:bytes.length,digest:hash(bytes)},bytes}
    const workspace=()=>new GoogleWorkspace(googleConfiguration,store,fetcher)
    const folder={id:'private_folder',mimeType:'application/vnd.google-apps.folder',permissions:[{type:'user'}],
      capabilities:{canShare:true,canAddChildren:true}}
    function setup(){
      return fetcher.mockResolvedValueOnce(Response.json({access_token:'oauth-access-fixture',expires_in:3600}))
        .mockResolvedValueOnce(Response.json({user:{emailAddress:'pilot@example.test'}}))
        .mockResolvedValueOnce(Response.json(folder))
    }
    setup().mockResolvedValueOnce(Response.json({ids:['stable_id']})).mockResolvedValueOnce(new Response(null,{status:404}))
      .mockRejectedValueOnce(new Error('reply lost after submit'))
    const signal=new AbortController().signal
    const connection=googleConfiguration.connection
    await expect(workspace().upload(connection,[artifact],signal,()=>{},()=>{})).rejects.toThrow(/could not be confirmed/)
    setup().mockResolvedValueOnce(Response.json({id:'stable_id',name:'quote.txt',mimeType:'text/plain',
      size:String(bytes.length),sha256Checksum:artifact.record.digest,parents:['private_folder'],
      permissions:[{type:'user'}]}))
    const result=await workspace().upload(connection,[{...artifact,record:{...artifact.record,artifactId:'new_artifact'}}],signal,()=>{},()=>{})
    expect(result).toContain('stable_id')
    expect(fetcher.mock.calls.filter(([url])=>String(url).includes('/upload/drive/'))).toHaveLength(1)
  })

  it('does not allow a sender to reach an ungranted Google resource through a coworker',async()=>{
    const fetcher=vi.fn<typeof fetch>()
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service,store}=fixture(turn,fetcher)
    const caller=service.saveEmployee('company-a',profile('Caller',[delegate]))
    const receiver=service.saveEmployee('company-a',profile('Reader',[sheet],{
      connectedAccountRefs:[googleConfiguration.connection.id],acceptsDelegation:true,
    }))
    turn.mockResolvedValueOnce(propose(delegate,{employeeId:receiver.employeeId,objective:'Read the company sheet.'}))
      .mockImplementationOnce(async(_input,user)=>{
        expect(user.grantedCapabilities).not.toContain(sheet)
        return propose(sheet,{scope:'company'})
      })
      .mockResolvedValueOnce(response([],'The requested lookup was denied.'))
    const parent=await when(store,submit(service,caller.employeeId).taskId,'completed')
    expect(store.task('company-a',parent.childTaskIds![0])?.status).toBe('blocked')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('reads fresh scoped Sheets data and blocks revoked refs before the next request',async()=>{
    const fetcher=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({access_token:'oauth-access-fixture',expires_in:3600}))
      .mockResolvedValueOnce(Response.json({values:[['Asset budget',8000]]}))
      .mockResolvedValueOnce(Response.json({values:[['Asset budget',11000]]}))
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service,store}=fixture(turn,fetcher)
    const account=googleConfiguration.connection.id
    expect(()=>service.saveEmployee('company-b',profile('Foreign',[sheet],{connectedAccountRefs:[account]}))).toThrow(/owned by this company/)
    const user=service.saveEmployee('company-a',profile('Analyst',[sheet],{connectedAccountRefs:[account]}))
    for(const cost of [8000,11000]){
      turn.mockResolvedValueOnce(propose(sheet,{scope:'company'})).mockImplementationOnce(async input=>{
        expect(JSON.stringify(input)).toContain(String(cost))
        expect(JSON.stringify(input)).not.toMatch(/oauth-access|fixture-refresh|fixture-secret/)
        return response([],'Verified budget.')
      })
      await when(store,submit(service,user.employeeId,'sheet-'+cost).taskId,'completed')
    }
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(String(fetcher.mock.calls[1][0])).toBe('https://sheets.googleapis.com/v4/spreadsheets/test_sheet/values/Pilot!A1%3AB6?valueRenderOption=UNFORMATTED_VALUE')
    service.revokeGoogle('company-a',account)
    turn.mockResolvedValueOnce(propose(sheet,{scope:'company'}))
    await when(store,submit(service,user.employeeId,'revoked').taskId,'blocked')
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('rejects the exact Drive action at its expiry boundary and finalizes without dispatch',async()=>{
    const fetcher=vi.fn<typeof fetch>()
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service,store}=fixture(turn,fetcher)
    const user=service.saveEmployee('company-a',profile('Producer',[report,drive],{
      connectedAccountRefs:[googleConfiguration.connection.id],
    }))
    turn.mockResolvedValueOnce(propose(report,{title:'Dispatch',body:'Synthetic expiry check.'}))
      .mockImplementationOnce(async input=>{
        const artifactIds=JSON.parse((input.at(-1) as {output:string}).output).receipt.artifactRefs
        return propose(drive,{artifactIds})
      })

    // Control only the approval timeout. The execution deadline and database are real.
    const expiry=new AbortController()
    const timeout=AbortSignal.timeout.bind(AbortSignal)
    const timer=vi.spyOn(AbortSignal,'timeout').mockImplementation(ms=>ms===60_000?expiry.signal:timeout(ms))
    const now=vi.spyOn(Date,'now')
    try {
      const {taskId}=submit(service,user.employeeId)
      const {approval}=await when(store,taskId,'approval')
      expect(timer).toHaveBeenCalledWith(60_000)
      now.mockReturnValueOnce(approval!.expiresAt)
      expect(()=>service.decide('company-a',taskId,approval!.digest,true)).toThrow(/no longer valid/)
      expiry.abort(new DOMException('Expired','TimeoutError'))
      const done=await when(store,taskId,'blocked')
      expect(done.error).toContain('expired')
      expect(done.approval).toBeNull()
      expect(done.decisions).toHaveLength(0)
      expect(done.artifacts).toHaveLength(1)
      expect(done.receipts.map(item=>item.operationId)).toEqual([report])
      expect(done.remoteFiles).toBeUndefined()
      expect(fetcher).not.toHaveBeenCalled()
    } finally {
      timer.mockRestore()
      now.mockRestore()
    }
  })

  it.each(['denied','cancelled','revoked','approved'])('enforces a Drive upload decision: %s',async decision=>{
    const fetcher=vi.fn<typeof fetch>()
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service,store}=fixture(turn,fetcher)
    const account=googleConfiguration.connection.id
    const user=service.saveEmployee('company-a',profile('Producer',[report,drive],{connectedAccountRefs:[account]}))
    const draft={title:'Cost report',body:'Private synthetic campaign evidence.'}
    turn.mockResolvedValueOnce(propose(report,draft)).mockImplementationOnce(async input=>{
      const last=input.at(-1) as {output:string}
      const artifactIds=JSON.parse(last.output).receipt.artifactRefs
      return propose(drive,{artifactIds})
    }).mockResolvedValueOnce(response([],'Private file verified.'))
    const queued=submit(service,user.employeeId)
    const pending=await when(store,queued.taskId,'approval')
    const plan=pending.approval!.upload!
    expect(plan).toMatchObject({account:'pilot@example.test',folderId:'private_folder',
      files:[{name:'campaign-report.txt',digest:pending.artifacts[0].digest}]})
    expect(fetcher).not.toHaveBeenCalled()
    expect(()=>service.decide('company-b',queued.taskId,pending.approval!.digest,true)).toThrow(/not found/)
    expect(()=>service.decide('company-a',queued.taskId,'different-digest',true)).toThrow(/exact action/)
    if(decision==='cancelled')service.cancel('company-a',queued.taskId)
    else {
      if(decision==='revoked')service.revokeGoogle('company-a',account)
      if(decision==='approved'){
        fetcher.mockResolvedValueOnce(Response.json({access_token:'oauth-access-fixture',expires_in:3600}))
          .mockResolvedValueOnce(Response.json({user:{emailAddress:'pilot@example.test'}}))
          .mockResolvedValueOnce(Response.json({id:'private_folder',mimeType:'application/vnd.google-apps.folder',
            capabilities:{canShare:true,canAddChildren:true},permissions:[{type:'user'}]}))
          .mockResolvedValueOnce(Response.json({ids:['remote_file']}))
          .mockResolvedValueOnce(new Response(null,{status:404}))
          .mockImplementationOnce(async(_url,init)=>{
            expect(init?.body?.toString()).toContain('"parents":["private_folder"]')
            return Response.json({id:'remote_file'})
          }).mockResolvedValueOnce(Response.json({id:'remote_file',name:plan.files[0].name,mimeType:'text/plain',
            size:String(plan.files[0].sizeBytes),sha256Checksum:plan.files[0].digest,parents:['private_folder'],
            permissions:[{type:'user'}],webViewLink:'https://drive.google.com/open?id=remote_file'}))
      }
      service.decide('company-a',queued.taskId,pending.approval!.digest,decision!=='denied')
    }
    const done=await when(store,queued.taskId,decision==='approved'?'completed':decision==='cancelled'?'cancelled':'blocked')
    if(decision!=='approved'){
      expect(fetcher).not.toHaveBeenCalled()
      expect(done.remoteFiles).toBeUndefined()
      return
    }
    expect(done.remoteFiles).toEqual([{id:'remote_file',name:plan.files[0].name,mimeType:'text/plain',
      sizeBytes:plan.files[0].sizeBytes,digest:plan.files[0].digest,privateLink:'https://drive.google.com/open?id=remote_file'}])
    expect(done.events.find(event=>event.type==='external.responded')?.summary).toContain('HTTP 200')
  })
})
