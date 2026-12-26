import {afterEach,describe,expect,it,vi} from 'vitest'
import {ExecutionService} from '../server/execution'
import {ExecutionStorage,hash} from '../server/storage'
import {GoogleWorkspace,googleSettings} from '../server/google'
import {groqAdapter,limits,type ModelSettings} from '../server/model'
import type {TaskStatus} from '../src/contracts/execution'

// Exercise the production adapters through injected fetch functions. Neither
// provider reads credentials from the host or opens a network connection.
const company='test-studio'
const model:ModelSettings={
  model:'openai/gpt-oss-120b',key:'model-fixture-only',runtimeAdapter:'groq-chat-completions',
  capMicrousd:250000,pricing:{inputMicrousdPerMillion:330000,outputMicrousdPerMillion:710000},
}
const binding=googleSettings({
  VISION_GOOGLE_COMPANY_ID:company,VISION_GOOGLE_ACCOUNT:'studio@example.test',
  VISION_GOOGLE_SPREADSHEET_ID:'test_sheet',VISION_GOOGLE_RANGE:'Test!A1:B2',
  VISION_GOOGLE_FOLDER_ID:'isolated',VISION_GOOGLE_CLIENT_ID:'fixture-client',
  VISION_GOOGLE_CLIENT_SECRET:'client-test-only',VISION_GOOGLE_REFRESH_TOKEN:'refresh-test-only',
})!
const report='documents-productivity.draft-document'
const upload='google-drive.upload-artifacts'
const draft={title:'Packaging costs',body:'Synthetic packaging inventory for review.'}
const bytes=Buffer.from(draft.title+'\n\n'+draft.body+'\n')
const proposal=(id:string,name:string,args:unknown)=>({
  type:'function',id,function:{name,arguments:JSON.stringify(args)},
})
const write=proposal('draft','create_report',draft)
function reply(calls:unknown[]=[],content:string|null=null){
  return Response.json({id:'test-turn',usage:{prompt_tokens:45,completion_tokens:18},choices:[{
    finish_reason:calls.length?'tool_calls':'stop',message:{role:'assistant',content,tool_calls:calls},
  }]})
}
const cleanups:Array<()=>void>=[]
afterEach(()=>{
  vi.restoreAllMocks()
  for(const cleanup of cleanups.splice(0))cleanup()
})
function fixture(withDrive=false) {
  const store=new ExecutionStorage(':memory:')
  const chat=vi.fn<typeof fetch>(),google=vi.fn<typeof fetch>()
  const service=new ExecutionService(store,{
    model:{id:model.model,status:'available',runtimeAdapter:model.runtimeAdapter},media:false,maxTaskMicrousd:250000,
  },model,groqAdapter(model,chat),withDrive?new GoogleWorkspace(binding,store,google):undefined)
  cleanups.push(()=>{service.shutdown();store.close()})
  const employee=service.hireEmployee(company,{
    departmentId:'operations',name:'Dispatch',role:'Document manager',instructions:'Use only approved storage.',
    model:model.model,runtimeAdapter:model.runtimeAdapter,executionBudget:{maxCostMicrousd:80000},
    grantedCapabilities:withDrive?[report,upload]:[report],knowledgeScope:[],skillRefs:[],
    connectedAccountRefs:withDrive?[binding.connection.id]:[],approvalPolicies:[],
  })
  const request={mode:'model',employeeId:employee.employeeId,requestId:'business-review',
    prompt:withDrive?'Create a text report and upload it to the private folder.':'Create a packaging report.',
    expectedOutputs:withDrive?['report','drive-upload']:['report']}
  const submit=()=>service.enqueue(company,request)
  const wait=(id:string,status:TaskStatus)=>vi.waitFor(()=>{
    const task=store.task(company,id)!
    expect(task.status,task.error??task.result??'').toBe(status)
    return task
  },{timeout:3000,interval:10})
  return {store,service,chat,google,submit,wait}
}

describe('Scenario G · interrupted model work',()=>{
  it.each([
    ['HTTP 503',()=>new Response('private upstream diagnostic',{status:503})],
    ['invalid JSON',()=>new Response('{broken')],
    ['malformed tool payload',()=>reply([{...write,function:{name:'create_report',arguments:'{incomplete'}}])],
    ['missing metering',()=>Response.json({choices:[]})],
    ['oversized body',()=>new Response('x'.repeat(limits.responseBytes+1))],
  ] as const)('retains a real file after %s without dispatching the same request twice',async(_name,failure)=>{
    const {store,chat,submit,wait}=fixture()
    chat.mockResolvedValueOnce(reply([write])).mockResolvedValueOnce(failure())
    const {taskId}=submit()
    const finished=await wait(taskId,'failed')
    expect(finished.artifacts).toHaveLength(1)
    expect(finished.receipts.map(row=>row.operationId)).toEqual([report])
    expect(finished.usage.unconfirmedMicrousd).toBeGreaterThan(0)
    expect(finished.usage.estimatedMicrousd).toBeGreaterThan(0)
    expect(JSON.stringify(finished)).not.toMatch(/private upstream|\{broken|fixture-only/)
    expect(store.artifact(company,finished.artifacts[0].artifactId)?.record.digest).toBe(hash(bytes))
    expect(submit().taskId).toBe(taskId)
    expect(chat).toHaveBeenCalledTimes(2)
    expect(store.tasks(company)).toHaveLength(1)
  })

  it('applies the request timeout and retains an uncertain reservation without an automatic replay',async()=>{
    const {chat,submit,wait}=fixture()
    const timeout=AbortSignal.timeout.bind(AbortSignal)
    const deadline=new AbortController()
    vi.spyOn(AbortSignal,'timeout').mockImplementation(ms=>ms===limits.requestMs?deadline.signal:timeout(ms))
    chat.mockImplementationOnce(async(_url,options)=>new Promise<Response>((_resolve,reject)=>{
      options!.signal!.addEventListener('abort',()=>reject(options!.signal!.reason),{once:true})
    }))
    const {taskId}=submit()
    await vi.waitFor(()=>expect(chat).toHaveBeenCalledTimes(1))
    deadline.abort(new DOMException('Provider deadline','TimeoutError'))
    const done=await wait(taskId,'failed')
    expect(chat.mock.calls[0][1]?.signal?.aborted).toBe(true)
    expect(done.usage.unconfirmedMicrousd).toBeGreaterThan(0)
    expect(done.artifacts).toEqual([])
    expect(done.receipts).toEqual([])
    expect(chat).toHaveBeenCalledTimes(1)
  })

  it('does not retry a throttle beyond the backoff ceiling or reserve another charge',async()=>{
    const {chat,submit,wait}=fixture()
    chat.mockResolvedValueOnce(reply([write]))
      .mockResolvedValueOnce(new Response(null,{status:429,headers:{'retry-after':'3600'}}))
    const done=await wait(submit().taskId,'blocked')
    expect(done.events.map(e=>e.type)).toContain('model.rate-limited')
    expect(done.artifacts).toHaveLength(1)
    expect(done.usage).toMatchObject({requests:2,unconfirmedMicrousd:0})
    expect(chat).toHaveBeenCalledTimes(2)
  })

  it('rejects duplicate tool-call IDs before the first proposed write',async()=>{
    const {chat,submit,wait}=fixture()
    chat.mockResolvedValueOnce(reply([write,write]))
    const done=await wait(submit().taskId,'failed')
    expect(done.artifacts).toEqual([])
    expect(done.receipts).toEqual([])
    expect(chat).toHaveBeenCalledTimes(1)
  })

  it('does not mistake unstructured completion prose for verified work',async()=>{
    const {chat,submit,wait}=fixture()
    chat.mockResolvedValueOnce(reply([],'The requested document is ready.'))
    const done=await wait(submit().taskId,'partial')
    expect(done.missingOutputs).toContain('report')
    expect(done.artifacts).toEqual([])
  })
})

describe('Scenario D · controlled private Drive action',()=>{
  it.each(['decline','approve','shared folder','wrong digest','shared file'])('checks owner decision and independent verification: %s',async scenario=>{
    const {service,store,chat,google,submit,wait}=fixture(true)
    chat.mockResolvedValueOnce(reply([write])).mockImplementationOnce(async(_url,options)=>{
      const result=JSON.parse(JSON.parse(String(options?.body)).messages.at(-1).content)
      return reply([proposal('upload','upload_campaign_files',{artifactIds:result.receipt.artifactRefs})])
    }).mockResolvedValueOnce(reply([],JSON.stringify({
      status:'completed',summary:'Private report verified.',requiredOutputs:['drive-upload','report'],
    })))
    const {taskId}=submit()
    const pending=await wait(taskId,'approval')
    const plan=pending.approval!
    const artifact=pending.artifacts[0]
    expect(plan.upload).toMatchObject({
      account:binding.connection.account,folderId:'isolated',connectionId:binding.connection.id,
      files:[{name:artifact.name,artifactId:artifact.artifactId,digest:hash(bytes),sizeBytes:bytes.length}],
    })
    expect(()=>service.decide(company,taskId,'1'.repeat(64),true)).toThrow()
    expect(google).not.toHaveBeenCalled()
    const privateAccess=[{type:'user'}],sharedAccess=[{type:'user'},{type:'user'}]
    google.mockResolvedValueOnce(Response.json({access_token:'injected-access-token',expires_in:3600}))
      .mockResolvedValueOnce(Response.json({user:{emailAddress:binding.connection.account}}))
      .mockResolvedValueOnce(Response.json({id:'isolated',mimeType:'application/vnd.google-apps.folder',
        capabilities:{canShare:true,canAddChildren:true},permissions:scenario==='shared folder'?sharedAccess:privateAccess}))
      .mockResolvedValueOnce(Response.json({ids:['file_1']}))
      .mockResolvedValueOnce(new Response(null,{status:404}))
      .mockResolvedValueOnce(Response.json({id:'file_1'}))
      .mockResolvedValueOnce(Response.json({id:'file_1',name:artifact.name,mimeType:'text/plain',size:String(bytes.length),
        sha256Checksum:scenario==='wrong digest'?'0'.repeat(64):hash(bytes),parents:['isolated'],
        permissions:scenario==='shared file'?sharedAccess:privateAccess}))
    service.decide(company,taskId,plan.digest,scenario!=='decline')
    expect(()=>service.decide(company,taskId,plan.digest,true)).toThrow()
    const done=await wait(taskId,scenario==='approve'?'completed':scenario==='shared folder'?'needs-permission':'blocked')
    expect(done.decisions).toMatchObject([{approved:scenario!=='decline',approval:{digest:plan.digest}}])
    expect(done.approval).toBeNull()
    expect(done.artifacts).toEqual([artifact])
    expect(store.artifact(company,artifact.artifactId)?.record.digest).toBe(hash(bytes))
    expect(submit().taskId).toBe(taskId)
    const writes=google.mock.calls.filter(([url])=>String(url).includes('/upload/drive/'))
    if(scenario==='decline'||scenario==='shared folder'){
      expect(writes).toHaveLength(0)
      if(scenario==='decline')expect(google).not.toHaveBeenCalled()
    } else {
      expect(writes).toHaveLength(1)
      expect(writes[0][1]?.body?.toString()).toContain(bytes.toString())
      expect(writes[0][1]?.body?.toString()).toContain('"parents":["isolated"]')
      expect(String(google.mock.calls.at(-1)![0])).toContain('/files/file_1?fields=')
    }
    if(scenario==='approve'){
      expect(done.remoteFiles).toMatchObject([{id:'file_1',digest:artifact.digest,sizeBytes:artifact.sizeBytes}])
      expect(done.receipts.map(r=>r.operationId)).toEqual([report,upload])
      expect(chat).toHaveBeenCalledTimes(3)
    } else {
      expect(done.remoteFiles??[]).toHaveLength(0)
      expect(done.receipts.map(r=>r.operationId)).toEqual([report])
      expect(chat).toHaveBeenCalledTimes(2)
    }
    expect(JSON.stringify(done)).not.toMatch(/injected-access-token|client-test-only|refresh-test-only/)
  })
})

describe('Company model routing · injected transport',()=>{
  it('selects an authorized writer, recovers one invalid proposal without replay and verifies a real file',async()=>{
    const {service,chat,wait,store}=fixture()
    const input={strategy:'model',objective:'Create a report on inventory',source:''}
    const plan=service.preview(company,input)
    expect(plan.modelRoute).toEqual({model:model.model,limit:80000,tools:[report]})
    expect(chat).not.toHaveBeenCalled()
    chat.mockResolvedValueOnce(reply([proposal('bad','create_report',{title:'Incomplete'})]))
      .mockResolvedValueOnce(reply([write]))
      .mockResolvedValueOnce(reply([],JSON.stringify({status:'completed',summary:'Inventory report',requiredOutputs:['report']})))
    const request={input,digest:plan.digest,requestId:'assisted-review'}
    const {taskId}=service.runMission(company,request)
    const done=await wait(taskId,'completed')
    expect(done.usage.requests).toBe(3)
    expect(done.receipts).toHaveLength(1)
    expect(done.artifacts).toHaveLength(1)
    expect(store.artifact(company,done.artifacts[0].artifactId)?.record.digest).toBe(hash(bytes))
    expect(service.runMission(company,request).taskId).toBe(taskId)
    expect(chat).toHaveBeenCalledTimes(3)
  })
})
