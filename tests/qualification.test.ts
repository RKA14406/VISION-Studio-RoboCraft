import {afterEach,describe,expect,it,vi} from 'vitest'
import {randomUUID} from 'node:crypto'
import {capabilityIds,capabilityCatalog,businessOutputs,taskActive,type Task,type CapabilityId,type Employee} from '../src/contracts/execution'
import {businessCatalog,github} from '../src/contracts/business'
import {ExecutionStorage,hash} from '../server/storage'
import {ExecutionService} from '../server/execution'
import {explicitOutputs,missingOutputs,requestedCoworkers} from '../server/customerOutcome'
import {authorizedOperations,delegate,discover} from '../server/capabilities'
import {modelTools} from '../server/tools'
import {groqAdapter,openAIAdapter,limits,type ModelSettings} from '../server/model'
import demo from '../demo/ai-company.json'

// Protocol tests only. Never contact a provider or authorize an action. The injected
// transports propose single calls, then interrupt or return an unverified outcome.
const settings:ModelSettings={model:'openai/gpt-oss-120b',runtimeAdapter:'groq-chat-completions',key:'unit-test-transport-key',
  pricing:{inputMicrousdPerMillion:330000,outputMicrousdPerMillion:710000},capMicrousd:250000}
const cleanups:Array<()=>void>=[]
afterEach(()=>{for(const stop of cleanups.splice(0))stop();vi.unstubAllGlobals()})
function lab(){
  const calls=vi.fn<typeof fetch>()
  const store=new ExecutionStorage(':memory:')
  const server=new ExecutionService(store,{media:true,model:{status:'available',id:settings.model,runtimeAdapter:settings.runtimeAdapter},
    maxTaskMicrousd:settings.capMicrousd},settings,groqAdapter(settings,calls))
  cleanups.push(()=>{server.shutdown();store.close()})
  const {id}=server.createCompany('test-owner',demo.company)
  function hire(name:string,grants:string[],acceptsDelegation=true){
    return server.hireEmployee(id,{name,departmentId:'testing',role:name,instructions:'Perform only requested, granted work.',
      grantedCapabilities:grants,acceptsDelegation,runtimeAdapter:settings.runtimeAdapter,model:settings.model,
      approvalPolicies:[],knowledgeScope:[],skillRefs:[],executionBudget:{maxCostMicrousd:125000}})
  }
  function start(objective:string){
    const input={strategy:'model',objective,source:''}
    const plan=server.preview(id,input)
    const payload={requestId:randomUUID(),input,digest:plan.digest}
    return {task:server.runMission(id,payload),payload}
  }
  async function settled(task:Task,gate=false){
    return vi.waitFor(()=>{
      const current=store.task(id,task.taskId)!
      if(gate)expect(current.status).toBe('approval')
      else expect(taskActive(current.status)).toBe(false)
      return current
    },{timeout:10000,interval:10})
  }
  function propose(operation:CapabilityId,args:object){
    const fn={name:capabilityCatalog[operation].tool,arguments:JSON.stringify(args)}
    calls.mockResolvedValueOnce(Response.json({usage:{prompt_tokens:55,completion_tokens:25},choices:[
      {finish_reason:'tool_calls',message:{role:'assistant',tool_calls:[{type:'function',id:randomUUID(),function:fn}]}}]}))
  }
  function interrupt(){calls.mockResolvedValueOnce(new Response(null,{status:503}))}
  function incomplete(){calls.mockResolvedValueOnce(Response.json({usage:{prompt_tokens:55,completion_tokens:25},choices:[
    {finish_reason:'stop',message:{role:'assistant',content:'Unverified test output'}}]}))}
  return {server,id,store,hire,calls,propose,start,settled,interrupt,incomplete}
}
describe('AI qualification · structured proposals and receipt enforcement',()=>{
  it('maps all 23 tools to distinct strict schemas, filtering unavailable media, external scope and child authority',()=>{
    const {hire}=lab()
    const all=hire('Caller',capabilityIds)
    const peer=hire('Peer',capabilityIds)
    const schemas=modelTools(all.grantedCapabilities)
    expect(schemas.length).toBe(23)
    expect(new Set(schemas.map(tool=>tool.name)).size).toBe(23)
    for(const tool of schemas){
      expect(tool.strict).toBe(true)
      expect(tool.parameters.additionalProperties).toBe(false)
      expect(tool.parameters.required.sort()).toEqual(Object.keys(tool.parameters.properties).sort())
    }
    const delegated=authorizedOperations(peer,{media:false,delegator:all,modelObjective:'Inspect GitHub example/repo'})
    expect(delegated).toContain('documents.pdf')
    expect(delegated.some(id=>/google-|media-production|github|company\./.test(id))).toBe(false)
    expect(authorizedOperations({...peer,companyId:'different'},{media:true,delegator:all})).toEqual([])
    expect(authorizedOperations(all,{media:true,modelObjective:'Review details'})).not.toContain(github)
    expect(authorizedOperations(all,{media:true,modelObjective:'Inspect GitHub example/repo'})).toContain(github)
    expect(Object.keys(businessCatalog).sort()).toEqual(Object.values(businessOutputs).sort())
  })
  it.each(Object.entries(businessOutputs).filter(([,id])=>id!==github))('executes a real %s artifact under a model proposal and preserves it on provider interruption',async(kind,op)=>{
    const {hire,calls,start,propose,interrupt,settled,store,id}=lab()
    hire('Specialist',[op])
    propose(op,{title:'Delivery',source:businessCatalog[op].sample})
    interrupt()
    const {task}=start('Review my supporting information')
    const done=await settled(task)
    expect(done.status).toBe('failed')
    expect(done.error).toContain('503')
    expect(done.receipts).toHaveLength(1)
    expect(done.receipts[0].operationId).toBe(op)
    expect(done.usage.unconfirmedMicrousd).toBeGreaterThan(0)
    const file=done.artifacts[0]
    expect(hash(store.artifact(id,file.artifactId)!.bytes)).toEqual(file.digest)
    const required=kind as keyof typeof businessOutputs
    expect(missingOutputs([required],[done])).toEqual([])
    expect(missingOutputs([required],[{...done,receipts:[]}])).toEqual([kind])
    expect(JSON.stringify(calls.mock.calls[1][1]!.body)).toContain(file.artifactId)
  },15000)
  it('fits all 23 granted definitions on both wires without expanding the 12 KB business data limit',async()=>{
    const {hire}=lab()
    const caller=hire('Specialist',capabilityIds)
    for(const adapter of [openAIAdapter,groqAdapter]){
      const transport=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:503}))
      const send=(content:string)=>adapter(settings,transport).turn([{role:'user',content}],caller,new AbortController().signal,()=>{},true)
      await expect(send('Review the operation using our authorized records.')).rejects.toThrow(/refused/)
      expect(transport).toHaveBeenCalledTimes(1)
      const bytes=String(transport.mock.calls[0][1]?.body)
      expect(JSON.parse(bytes).tools).toHaveLength(23)
      expect(Buffer.byteLength(bytes)).toBeLessThanOrEqual(limits.bodyBytes+limits.extraSchemaBytes)
      await expect(send('x'.repeat(limits.bodyBytes))).rejects.toThrow(/ceiling/)
      expect(transport).toHaveBeenCalledTimes(1)
    }
  })
  it('exposes the same PDF schema in OpenAI Responses and Groq, without a network connection',async()=>{
    const {hire}=lab()
    const user=hire('Reporter',['documents.pdf'])
    for(const adapter of [openAIAdapter,groqAdapter]){
      const transport=vi.fn<typeof fetch>().mockResolvedValue(new Response(null,{status:503}))
      await expect(adapter(settings,transport).turn([],user,new AbortController().signal,()=>{},true)).rejects.toThrow()
      const form=JSON.parse(String(transport.mock.calls[0][1]?.body))
      const tool=form.tools[0].function??form.tools[0]
      expect(tool.name).toBe('pdf_report')
      expect(tool.parameters.required).toEqual(['title','source'])
      expect(tool.parameters.additionalProperties).toBe(false)
    }
    expect(explicitOutputs('Create a PDF report.')).toEqual(['pdf'])
  })
  it('discovers and dispatches four different hired specialists, carries their real receipts, and bounds a fifth',async()=>{
    const {id,store,calls,hire,propose,start,settled,incomplete}=lab()
    const lead=hire('Coordinator',[discover,delegate])
    const peers:Employee[]=[]
    propose(discover,{scope:'company'})
    for(const op of ['finance.variance','operations.schedule','customer.triage','data.analyze','marketing.calendar'] as const){
      const worker=hire(op,[op])
      peers.push(worker)
      propose(delegate,{employeeId:worker.employeeId,objective:'Use '+op+' on the provided input'})
      if(peers.length<5){
        propose(op,{title:'Review',source:businessCatalog[op].sample})
        incomplete()
      }
    }
    const {task,payload}=start('Delegate different reviews to our team')
    expect(task.employeeId).toBe(lead.employeeId)
    const done=await settled(task)
    expect(done.error).toContain('cannot delegate again')
    expect(done.childTaskIds).toHaveLength(4)
    const children=done.childTaskIds!.map(t=>store.task(id,t)!)
    expect(children.map(c=>c.employeeId)).toEqual(peers.slice(0,4).map(e=>e.employeeId))
    expect(children.every(c=>c.status==='partial'&&c.artifacts.length===1)).toBe(true)
    expect(done.events.filter(e=>e.type==='task.child-returned')).toHaveLength(4)
    expect(String(calls.mock.calls.at(-1)![1]!.body)).toContain(children[0].artifacts[0].digest)
    expect(store.usageTotal(id).requests).toBe(14)
    expect(Math.max(...calls.mock.calls.map(c=>Buffer.byteLength(String(c[1]!.body))))).toBeLessThanOrEqual(limits.bodyBytes)
    expect(payload.input.strategy).toBe('model')
  },15000)
  it('resolves Atlas capabilities and requires distinct specialist receipts for an explicit handoff',()=>{
    const {server,id,calls}=lab()
    const objective="Discover coworkers and delegate to two different specialists. Read company records for the pilot. Calculate budget variance by category using those figures. Inspect GitHub RKA14406/VISION-Studio-RoboCraft with my approval. Use the receipts to create a PDF report with the total overrun, escalation decision and verified default branch."
    expect(requestedCoworkers(objective)).toBe(2)
    expect(explicitOutputs('Read company records. Do not upload.')).toEqual(['knowledge'])
    expect(explicitOutputs('Check my invoice')).toEqual([])
    expect(explicitOutputs('Classify customer messages')).toEqual(['triage'])
    expect(explicitOutputs(objective)).toEqual(['knowledge','variance','github-read','pdf'])
    const lead=demo.employees.map(({maxCostMicrousd,...profile})=>server.createEmployee(id,{...profile,
      runtimeAdapter:settings.runtimeAdapter,model:settings.model,skillRefs:[],knowledgeScope:[],
      executionBudget:{maxCostMicrousd},approvalPolicies:[],connectedAccountRefs:[]}))[0]
    const input={objective,source:'',strategy:'model'}
    expect(server.preview(id,input).leadId).toBe(lead.employeeId)
    expect(()=>server.preview(id,{...input,objective:'Delegate to 5 specialists'})).toThrow(/four direct coworkers/)
    const surprise="Work with a colleague. Before tomorrow's opening, which of these messages needs the duty manager first? Prepare a handover sheet for \"A duplicate charge\", \"My delivery is late\", and \"I suspect login fraud\"."
    expect(()=>server.preview(id,{objective:surprise,source:''})).toThrow(/No supported operation/)
    expect(server.preview(id,{...input,objective:surprise}).leadId).toBe(lead.employeeId)
    expect(calls).not.toHaveBeenCalled()
  })
  it('propagates the lead review policy and stops the tree after a denied coworker action',async()=>{
    const {id,store,calls,hire,propose,start,settled,server}=lab()
    const lead=hire('Coordinator',[discover,delegate,'finance.variance'])
    const worker=hire('Finance',['finance.variance'])
    store.saveEmployee(id,{...lead,approvalPolicies:['finance.variance']})
    propose(discover,{scope:'company'})
    propose(delegate,{employeeId:worker.employeeId,objective:'Compare category totals'})
    propose('finance.variance',{title:'Pilot',source:'Category,Planned,Actual\nTesting,100,90'})
    const {task}=start('Delegate to a colleague to check the budget variance')
    const childId=await vi.waitFor(()=>{
      const target=store.task(id,task.taskId)?.childTaskIds?.[0]
      expect(target).toBeTruthy()
      return target!
    })
    const pending=await settled(store.task(id,childId)!,true)
    expect(pending.approval!.operationId).toBe('finance.variance')
    expect(pending.employeeId).toBe(worker.employeeId)
    server.decide(id,childId,pending.approval!.digest,false)
    const root=await settled(task)
    expect(root.status).toBe('blocked')
    expect(store.task(id,childId)!.artifacts).toEqual([])
    expect(calls).toHaveBeenCalledTimes(3)
  })
  it('denies undeclared tools, prevents guessing coworkers and rejects implicit fallback',async()=>{
    const {server,id,calls,hire,propose,start,settled}=lab()
    const peer=hire('Analyst',['finance.margin'])
    expect(()=>start('Create a PDF report')).toThrow(/authorized model employee/)
    expect(calls).not.toHaveBeenCalled()
    hire('Lead',[discover,delegate])
    propose(delegate,{employeeId:peer.employeeId,objective:'Review the prices'})
    expect((await settled(start('Delegate to the team').task)).status).toBe('needs-permission')
    propose('documents.pdf',{title:'Review',source:'No grant'})
    const result=await settled(start('Evaluate data').task)
    expect(result.status).toBe('needs-permission')
    expect(result.artifacts).toEqual([])
    expect(()=>server.preview(id,{objective:'Research company facts',source:'',strategy:'guess'})).toThrow()
  })
  it('will not send a different repository or execute a denied GitHub request, even after retry',async()=>{
    const network=vi.fn()
    vi.stubGlobal('fetch',network)
    const {server,id,hire,start,propose,settled}=lab()
    hire('Lead',[github])
    const inspect='Inspect GitHub Example/Sample'
    propose(github,{title:'Review',source:'Other/Sample'})
    const mismatch=await settled(start(inspect).task)
    expect(mismatch.status).toBe('needs-permission')
    propose(github,{title:'Review',source:'Example/Sample'})
    const {task,payload}=start(inspect)
    const waiting=await settled(task,true)
    expect(waiting.receipts).toEqual([])
    expect(()=>server.decide(id,task.taskId,'0'.repeat(64),true)).toThrow()
    server.decide(id,task.taskId,waiting.approval!.digest,false)
    expect((await settled(task)).status).toBe('blocked')
    expect(server.runMission(id,payload).taskId).toBe(task.taskId)
    expect(network).not.toHaveBeenCalled()
  })
})
