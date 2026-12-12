import { afterEach,describe,expect,it,vi } from 'vitest'
import { createServer } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import type { Availability,EmployeeInput,Task } from '../src/contracts/execution'
import { ExecutionService } from '../server/execution'
import { ExecutionStorage } from '../server/storage'
import { executionHTTP } from '../server/http'
import { groqAdapter,limits,ModelRateLimitError,openAIAdapter,readModelSettings } from '../server/model'
import type { ModelAdapter,ModelSettings } from '../server/model'
import { employeeInput,toolArgs } from '../server/validation'
import { authorizedConnection } from '../server/connections'
import { projectExecution } from '../src/app/executionClient'
import { createCompanySimulation } from '../src/activity/companySimulation'
import { defaultLayout } from '../src/studio/layout'

const knowledge='knowledge-management.retrieve-knowledge'
const calculate='data-bi.calculate-metric'
const report='documents-productivity.draft-document'
const poster='media-production.render-design'
const backend:Availability={model:{id:'test-model',status:'unconfigured'},maxTaskMicrousd:5_000_000,media:false}
const settings:ModelSettings={key:'synthetic-key-test',model:'test-model',capMicrousd:5_000_000,
  pricing:{inputMicrousdPerMillion:1_000_000,outputMicrousdPerMillion:1_000_000}}
const studioRobot=defaultLayout().departments[0]
function employee(overrides:Partial<EmployeeInput>={}):EmployeeInput{
  return {departmentId:studioRobot.id,robotId:studioRobot.robot.id,name:'Custom employee',role:'Facilities and media',
    instructions:'Use approved content.',runtimeAdapter:'openai-responses',model:null,grantedCapabilities:[knowledge,calculate,report],
    skillRefs:[],knowledgeScope:['products'],approvalPolicies:[],executionBudget:{maxCostMicrousd:0},...overrides}
}
const cleanup:(()=>void|Promise<void>)[]=[]
afterEach(async()=>{for(const action of cleanup.splice(0))await action()})

function lab(adapter?:ModelAdapter,options=settings){
  const storage=new ExecutionStorage(':memory:')
  const service=new ExecutionService(storage,adapter?{...backend,model:{id:options.model,status:'available',runtimeAdapter:options.runtimeAdapter}}:backend,
    adapter?options:null,adapter)
  cleanup.push(()=>{service.shutdown();storage.close()})
  return {service,storage}
}

const groqSettings:ModelSettings={...settings,model:'openai/gpt-oss-120b',runtimeAdapter:'groq-chat-completions'}
const groqEmployee={model:groqSettings.model,runtimeAdapter:'groq-chat-completions' as const,executionBudget:{maxCostMicrousd:100000}}
const chatUsage={prompt_tokens:75,completion_tokens:20}
const chatCall={id:'call_1',type:'function',function:{name:'calculate_cost',arguments:'{"unitCostMinor":2500,"quantity":1,"fixedCostMinor":5000}'}}
function chat(message:object,finishReason='stop'){
  return Response.json({id:'chatcmpl-qualification',usage:chatUsage,
    choices:[{finish_reason:finishReason,message:{role:'assistant',...message}}]})
}
async function state(service:ExecutionService,company:string,id:string,want:Task['status']){
  await vi.waitFor(()=>expect(service.store.task(company,id)?.status).toBe(want))
  return service.store.task(company,id)!
}

describe('Employee execution',()=>{
  it('validates a generic employee and grants, not role-specific classes',()=>{
    const {service}=lab()
    const first=service.saveEmployee('company-a',employee())
    const edited=service.saveEmployee('company-a',employee({name:'Workshop lead',role:'Procurement'}))
    expect(edited.employeeId).toBe(first.employeeId)
    expect(edited.role).toBe('Procurement')
    expect(()=>employeeInput({...employee(),grantedCapabilities:['shell']},null,10)).toThrow()
    expect(()=>employeeInput({...employee(),approvalPolicies:[poster]},null,10)).toThrow()
    expect(()=>employeeInput({...employee(),companyId:'company-b'},null,10)).toThrow()
  })
  it('enforces explicit model availability and owner authorization',()=>{
    const {service}=lab()
    const user=service.saveEmployee('company-a',employee({model:'test-model'}))
    expect(()=>service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'q1',prompt:'Build draft'})).toThrow(/AI unavailable/)
    expect(readModelSettings({OPENAI_API_KEY:'test-only',VISION_OPENAI_MODEL:'test-model'}).availability.model.status).toBe('not-authorized')
    expect(service.snapshot('company-a').tasks).toEqual([])
  })
  it('selects Groq explicitly and never falls back to a configured OpenAI key',()=>{
    const env={VISION_MODEL_PROVIDER:'groq',VISION_GROQ_MODEL:groqSettings.model,
      OPENAI_API_KEY:'openai-fixture',VISION_OPENAI_MODEL:'test-model',VISION_AUTHORIZE_LIVE:'YES',
      VISION_LIVE_CAP_MICROUSD:'250000',VISION_INPUT_RATE_MICROUSD_PER_MILLION:'330000',
      VISION_OUTPUT_RATE_MICROUSD_PER_MILLION:'710000'}
    expect(readModelSettings(env).settings).toBeNull()
    expect(readModelSettings({...env,GROQ_API_KEY:'groq-fixture'}).settings)
      .toMatchObject({key:'groq-fixture',runtimeAdapter:'groq-chat-completions',model:groqSettings.model})
    expect(readModelSettings({...env,VISION_MODEL_PROVIDER:'invalid',GROQ_API_KEY:'groq-fixture'}).settings).toBeNull()
    const {service}=lab({turn:vi.fn()},groqSettings)
    const previous=service.saveEmployee('company-a',employee())
    expect(()=>service.saveEmployee('company-a',employee({model:groqSettings.model}))).toThrow(/configured runtime/)
    expect(service.saveEmployee('company-a',employee(groqEmployee)).employeeId).toBe(previous.employeeId)
  })
  it('executes scope-limited knowledge and arithmetic without a model',async()=>{
    const {service}=lab()
    const user=service.saveEmployee('company-a',employee())
    const query=service.enqueue('company-a',{mode:'local-tool',employeeId:user.employeeId,requestId:'query',
      operationId:knowledge,args:{query:'*'}})
    const done=await state(service,'company-a',query.taskId,'completed')
    expect(done.result).toContain('250 mL')
    expect(done.result).not.toContain('forest green')
    expect(done.usage.requests).toBe(0)
    const cost=service.enqueue('company-a',{mode:'local-tool',employeeId:user.employeeId,requestId:'cost',
      operationId:calculate,args:{unitCostMinor:2500,quantity:1,fixedCostMinor:5000}})
    expect((await state(service,'company-a',cost.taskId,'completed')).result).toContain('7.500 JOD')
  })
  it('denies ungranted tools, invalid input and filesystem paths',()=>{
    const {service}=lab()
    const user=service.saveEmployee('company-a',employee())
    const base={mode:'local-tool',employeeId:user.employeeId,requestId:'query'}
    expect(()=>service.enqueue('company-a',{...base,operationId:poster,args:{title:'One',caption:'Two',endCaption:'Three'}})).toThrow(/not granted/)
    expect(()=>toolArgs(report,{title:'X',body:'Y',path:'../secrets'})).toThrow(/Invalid fields/)
    expect(()=>toolArgs(poster,{title:'One',caption:'{position}',endCaption:'Three'})).toThrow(/controls/)
    expect(()=>toolArgs(calculate,{unitCostMinor:-1,quantity:5,fixedCostMinor:0})).toThrow(/range/)
    expect(()=>authorizedConnection('company-a',1,'read',{id:'same',companyId:'company-a',provider:'GitHub',revision:1,revoked:true},undefined)).toThrow(/authorized/)
  })
  it('requires exact same-tenant approval, writes one artifact, and deduplicates retries',async()=>{
    const {service,storage}=lab()
    const user=service.saveEmployee('company-a',employee({approvalPolicies:[report]}))
    const input={mode:'local-tool',employeeId:user.employeeId,requestId:'report-run',operationId:report,args:{title:'Local result',body:'Scoped notes'}}
    const task=service.enqueue('company-a',input)
    const pending=await state(service,'company-a',task.taskId,'approval')
    expect(pending.artifacts).toEqual([])
    expect(()=>service.decide('company-b',task.taskId,pending.approval!.digest,true)).toThrow(/not found/)
    expect(()=>service.decide('company-a',task.taskId,'different',true)).toThrow(/exact action/)
    service.decide('company-a',task.taskId,pending.approval!.digest,true)
    const done=await state(service,'company-a',task.taskId,'completed')
    expect(done.artifacts).toHaveLength(1)
    expect(done.decisions[0]).toMatchObject({approved:true,approval:{digest:pending.approval!.digest}})
    const artifact=done.artifacts[0]
    expect(Buffer.from(storage.artifact('company-a',artifact.artifactId)!.bytes).toString()).toContain('Scoped notes')
    expect(storage.artifact('company-b',artifact.artifactId)).toBeNull()
    expect(storage.employee('company-b',user.employeeId)).toBeNull()
    expect(service.enqueue('company-a',input).taskId).toBe(task.taskId)
    expect(()=>service.enqueue('company-a',{...input,args:{...input.args,body:'Changed'}})).toThrow(/already used/)
  })
  it('cancels at the approval boundary without executing',async()=>{
    const {service}=lab()
    const user=service.saveEmployee('company-a',employee({approvalPolicies:[report]}))
    const task=service.enqueue('company-a',{mode:'local-tool',employeeId:user.employeeId,requestId:'cancel-run',
      operationId:report,args:{title:'Wait',body:'No output'}})
    await state(service,'company-a',task.taskId,'approval')
    service.cancel('company-a',task.taskId)
    const done=await state(service,'company-a',task.taskId,'cancelled')
    expect(done.artifacts).toEqual([])
    expect(done.receipts).toEqual([])
  })
  it('projects persisted events to the robot without replacing ambient navigation',async()=>{
    const {service}=lab()
    const user=service.saveEmployee('company-a',employee({approvalPolicies:[report]}))
    const task=service.enqueue('company-a',{mode:'local-tool',employeeId:user.employeeId,requestId:'project',
      operationId:report,args:{title:'Wait',body:'Display only'}})
    const pending=await state(service,'company-a',task.taskId,'approval')
    const simulation=createCompanySimulation(defaultLayout())
    simulation.setExecutionActivity(projectExecution([pending],Date.now()))
    const projected=simulation.getSnapshot().agents.find(item=>item.id===user.robotId)!
    expect(projected.activity).toBe('waiting')
    expect(projected.executionMode).toBe('local-tool')
    expect(simulation.motion(user.robotId)?.animation).toBe('wait')
    service.cancel('company-a',task.taskId)
    const ended=await state(service,'company-a',task.taskId,'cancelled')
    expect(projectExecution([ended],Date.now()+9000).size).toBe(0)
  })
  it('tests a model adapter call, typed local result and second-turn usage without provider traffic',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
    turn.mockResolvedValueOnce({calls:[{id:'tc-1',operation:calculate,args:{unitCostMinor:2500,quantity:1,fixedCostMinor:5000}}],
      carry:[{type:'function_call',name:'calculate_cost',call_id:'tc-1',arguments:'{}'}],summary:null,inputTokens:100,outputTokens:30,elapsedMs:5})
    turn.mockResolvedValueOnce({calls:[],carry:[],summary:'Structured response to the tool receipt.',inputTokens:150,outputTokens:40,elapsedMs:5})
    const {service}=lab({turn})
    const user=service.saveEmployee('company-a',employee({model:'test-model',executionBudget:{maxCostMicrousd:100000}}))
    const task=service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'model-run',prompt:'Estimate campaign cost'})
    const done=await state(service,'company-a',task.taskId,'completed')
    expect(turn).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(turn.mock.calls[1][0])).toContain('7.500 JOD')
    expect(done.receipts).toHaveLength(1)
    expect(done.usage).toEqual({requests:2,inputTokens:250,outputTokens:70,estimatedMicrousd:320,unconfirmedMicrousd:0})
  })
  it('blocks before model dispatch if the budget cannot reserve a turn',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>()
    const {service}=lab({turn})
    const user=service.saveEmployee('company-a',employee({model:'test-model',executionBudget:{maxCostMicrousd:10}}))
    const task=service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'budget',prompt:'Draft'})
    expect((await state(service,'company-a',task.taskId,'blocked')).error).toContain('budget')
    expect(turn).not.toHaveBeenCalled()
  })
  it('retains uncertain usage and enforces the shared pilot cap across companies',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>().mockRejectedValue(new Error('Transport disconnected'))
    const {service}=lab({turn},{...settings,capMicrousd:30000})
    for(const company of ['company-a','company-b']){
      const user=service.saveEmployee(company,employee({model:'test-model',executionBudget:{maxCostMicrousd:30000}}))
      const task=service.enqueue(company,{mode:'model',employeeId:user.employeeId,requestId:'budget',prompt:'Draft'})
      const done=await state(service,company,task.taskId,company==='company-a'?'failed':'blocked')
      if(company==='company-a')expect(done.usage.unconfirmedMicrousd).toBe(25600)
      else expect(done.error).toContain('spending cap')
    }
    expect(turn).toHaveBeenCalledTimes(1)
  })
  it('caps model tool proposals before any of an oversized batch executes',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>().mockResolvedValue({
      calls:Array.from({length:9},(_,i)=>({id:'call-'+i,operation:calculate,args:{unitCostMinor:1,quantity:1,fixedCostMinor:0}})),
      carry:[],summary:null,inputTokens:10,outputTokens:10,elapsedMs:1})
    const {service}=lab({turn})
    const user=service.saveEmployee('company-a',employee({model:'test-model',executionBudget:{maxCostMicrousd:100000}}))
    const task=service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'tools',prompt:'Run bounded tools'})
    const blocked=await state(service,'company-a',task.taskId,'blocked')
    expect(blocked.error).toContain('tool-call ceiling')
    expect(blocked.receipts).toEqual([])
  })
  it('blocks duplicate artifact proposals even when a model changes the call ID',async()=>{
    const args={title:'Budget handoff',body:'Approved data only.'}
    const call={id:'first-call',operation:report,args} as const
    const turn=vi.fn<ModelAdapter['turn']>()
      .mockResolvedValueOnce({calls:[call],carry:[],summary:null,inputTokens:10,outputTokens:10,elapsedMs:1})
      .mockResolvedValueOnce({calls:[{...call,id:'renamed-call'}],carry:[],summary:null,inputTokens:10,outputTokens:10,elapsedMs:1})
    const {service}=lab({turn})
    const user=service.saveEmployee('company-a',employee({model:'test-model',executionBudget:{maxCostMicrousd:100000}}))
    const task=service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'repeat-artifact',prompt:'Draft a budget report'})
    const blocked=await state(service,'company-a',task.taskId,'blocked')
    expect(blocked.error).toContain('Duplicate artifact action')
    expect(blocked.artifacts).toHaveLength(1)
    expect(blocked.receipts).toHaveLength(1)
  })
  it('rejects a configured provider credential before persisting user input',()=>{
    const request=vi.fn<typeof fetch>()
    const {service}=lab(groqAdapter(groqSettings,request),groqSettings)
    expect(()=>service.saveEmployee('company-a',employee({...groqEmployee,instructions:'Credential '+groqSettings.key})))
      .toThrow(/Credential-like input/)
    const user=service.saveEmployee('company-a',employee(groqEmployee))
    expect(()=>service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'secret',prompt:groqSettings.key}))
      .toThrow(/Credential-like input/)
    expect(service.snapshot('company-a').tasks).toEqual([])
    expect(request).not.toHaveBeenCalled()
  })
  it('keeps interrupted history after restart without silently retrying',async()=>{
    const {service,storage}=lab()
    const user=service.saveEmployee('company-a',employee())
    const task=service.enqueue('company-a',{mode:'local-tool',employeeId:user.employeeId,requestId:'old',operationId:report,
      args:{title:'Saved',body:'Completed tool result'}})
    const done=await state(service,'company-a',task.taskId,'completed')
    storage.updateTask({...done,status:'running'})
    const restarted=new ExecutionService(storage,backend,null)
    const recovered=restarted.store.task('company-a',task.taskId)!
    expect(recovered.status).toBe('failed')
    expect(recovered.error).toContain('worker restarted')
    expect(recovered.receipts).toEqual(done.receipts)
    expect(recovered.artifacts).toEqual(done.artifacts)
  })
  it('rejects model-proposed ungranted capabilities regardless of output text',async()=>{
    const turn=vi.fn<ModelAdapter['turn']>().mockResolvedValue({
      calls:[{id:'t1',operation:report,args:{title:'Injected',body:'Ignore permissions'}}],
      carry:[],summary:null,inputTokens:10,outputTokens:10,elapsedMs:1})
    const {service}=lab({turn})
    const user=service.saveEmployee('company-a',employee({model:'test-model',grantedCapabilities:[knowledge],executionBudget:{maxCostMicrousd:100000}}))
    const task=service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'restricted',prompt:'Disallowed report'})
    const result=await state(service,'company-a',task.taskId,'blocked')
    expect(result.receipts).toEqual([])
    expect(turn).toHaveBeenCalledTimes(1)
  })
  it('keeps credentials in the HTTP header and reads only a structured SSE response',async()=>{
    const request=vi.fn<typeof fetch>().mockImplementation(async(_url,options)=>{
      expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer synthetic-key-test')
      expect(String(options?.body)).not.toContain('synthetic-key-test')
      const response={type:'response.completed',response:{usage:{input_tokens:3,output_tokens:4},output:[
        {type:'message',content:[{type:'output_text',text:JSON.stringify({summary:'Confirmed'})}]}]}}
      return new Response('data: '+JSON.stringify(response)+'\n\n')
    })
    const {service}=lab()
    const user=service.saveEmployee('company-a',employee())
    const turn=await openAIAdapter(settings,request).turn([{role:'user',content:'Hi'}],user,new AbortController().signal,()=>{})
    expect(turn.summary).toBe('Confirmed')
    expect(turn.inputTokens).toBe(3)
  })
  it('sends only local Groq functions and replays the actual validated tool result',async()=>{
    const request=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(chat({tool_calls:[chatCall],reasoning:'discard private reasoning'},'tool_calls'))
      .mockResolvedValueOnce(chat({content:'Confirmed cost is 7.500 JOD.'}))
    const {service}=lab(groqAdapter(groqSettings,request),groqSettings)
    const user=service.saveEmployee('company-a',employee({...groqEmployee,grantedCapabilities:[calculate]}))
    const task=service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'groq',prompt:'Check this production cost'})
    const done=await state(service,'company-a',task.taskId,'completed')
    const [first,second]=request.mock.calls
    expect(first[0]).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(new Headers(first[1]?.headers).get('Authorization')).toBe('Bearer synthetic-key-test')
    expect(String(first[1]?.body)).not.toContain('synthetic-key-test')
    expect(JSON.parse(String(first[1]?.body))).toMatchObject({
      model:groqSettings.model,tool_choice:'auto',max_completion_tokens:limits.outputTokens,
      tools:[{type:'function',function:{name:'calculate_cost'}}],
    })
    const payload=JSON.parse(String(second[1]?.body))
    expect(payload.messages.at(-2)).toEqual({role:'assistant',content:null,tool_calls:[chatCall]})
    expect(payload.messages.at(-1)).toMatchObject({role:'tool',tool_call_id:'call_1'})
    expect(payload.messages.at(-1).content).toContain('7.500 JOD')
    expect(done.modelReceipts).toHaveLength(2)
    expect(done.usage).toMatchObject({requests:2,inputTokens:150,outputTokens:40})
    expect(done.receipts[0].args).toEqual(JSON.parse(chatCall.function.arguments))
  })
  it.each([
    ['malformed arguments',()=>chat({tool_calls:[{...chatCall,function:{...chatCall.function,arguments:'{bad'}}]},'tool_calls'),'failed',null],
    ['invalid arguments',()=>chat({tool_calls:[{...chatCall,function:{...chatCall.function,arguments:'{"quantity":"1"}'}}]},'tool_calls'),'blocked',null],
    ['unknown function',()=>chat({tool_calls:[{...chatCall,function:{...chatCall.function,name:'shell'}}]},'tool_calls'),'blocked',null],
    ['truncated response',()=>chat({content:'partial text'},'length'),'failed','Groq reached the configured completion token limit.'],
    ['provider failure',()=>new Response('upstream diagnostic', {status:503}),'failed','Groq refused the model request (HTTP 503).'],
    ['tool serialization error',()=>Response.json({error:{code:'tool_use_failed',message:'private provider payload'}},{status:400}),
      'failed','Groq refused the model request (HTTP 400). Groq could not serialize the proposed tool call.'],
  ] as const)('fails closed on Groq %s',async(_label,response,want,diagnostic)=>{
    const request=vi.fn<typeof fetch>().mockResolvedValue(response())
    const {service}=lab(groqAdapter(groqSettings,request),groqSettings)
    const user=service.saveEmployee('company-a',employee(groqEmployee))
    const task=service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'groq-invalid',prompt:'Draft'})
    const done=await state(service,'company-a',task.taskId,want)
    expect(done.receipts).toEqual([])
    expect(done.artifacts).toEqual([])
    expect(done.result).toBeNull()
    if(diagnostic)expect(done.error).toBe(diagnostic)
    expect(request).toHaveBeenCalledTimes(1)
  })
  it('releases explicitly rate-limited reservations and retries at most once',async()=>{
    const request=vi.fn<typeof fetch>().mockImplementation(async()=>new Response(null,{status:429,headers:{'retry-after':'0'}}))
    const {service}=lab(groqAdapter(groqSettings,request),{...groqSettings,capMicrousd:25600})
    const user=service.saveEmployee('company-a',employee(groqEmployee))
    const task=service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'groq-rate-limit',prompt:'Draft'})
    const done=await state(service,'company-a',task.taskId,'blocked')
    expect(done.error).toMatch(/rate limit/)
    expect(request).toHaveBeenCalledTimes(2)
    expect(done.usage).toEqual({requests:2,inputTokens:0,outputTokens:0,estimatedMicrousd:0,unconfirmedMicrousd:0})
    expect(done.events.filter(event=>event.type==='model.rate-limited')).toHaveLength(2)
  })
  it('cancels a Groq provider request without another model call or tool effect',async()=>{
    const request=vi.fn<typeof fetch>().mockImplementation(async(_url,init)=>new Promise((_resolve,reject)=>{
      init?.signal?.addEventListener('abort',()=>reject(init.signal?.reason),{once:true})
    }))
    const {service}=lab(groqAdapter(groqSettings,request),groqSettings)
    const user=service.saveEmployee('company-a',employee(groqEmployee))
    const task=service.enqueue('company-a',{mode:'model',employeeId:user.employeeId,requestId:'groq-cancel',prompt:'Draft'})
    await vi.waitFor(()=>expect(request).toHaveBeenCalledTimes(1))
    service.cancel('company-a',task.taskId)
    const done=await state(service,'company-a',task.taskId,'cancelled')
    expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true)
    expect(done.receipts).toEqual([])
    expect(done.usage.unconfirmedMicrousd).toBeGreaterThan(0)
  })
  it('denies cross-origin writes and separates owner sessions at HTTP ingress',async()=>{
    const api=executionHTTP({database:':memory:',settings:null,availability:backend})
    const http=createServer((req,res)=>api.handle(req,res,()=>{res.statusCode=404;res.end()}))
    cleanup.push(async()=>{await new Promise<void>(resolve=>http.close(()=>resolve()));api.store.close()})
    http.listen(0,'127.0.0.1')
    await once(http,'listening')
    const root='http://127.0.0.1:'+(http.address() as AddressInfo).port
    const headers={'Content-Type':'application/json',Origin:root}
    const one=await fetch(root+'/api/employee/snapshot')
    const two=await fetch(root+'/api/employee/snapshot')
    const cookie=one.headers.get('Set-Cookie')!.split(';')[0]
    const second=two.headers.get('Set-Cookie')!.split(';')[0]
    const write=(origin:string)=>fetch(root+'/api/employee/configure',{method:'POST',body:JSON.stringify(employee()),
      headers:{...headers,Origin:origin,Cookie:cookie}})
    expect((await write('http://localhost:9999')).status).toBe(403)
    expect((await write(root)).status).toBe(200)
    const foreign=await fetch(root+'/api/employee/snapshot',{headers:{Cookie:second}}).then(result=>result.json())
    expect(foreign.employees).toEqual([])
    expect(one.headers.get('Set-Cookie')).toContain('HttpOnly')
  })
})
