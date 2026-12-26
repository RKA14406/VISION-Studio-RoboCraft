import {describe,it,expect} from 'vitest'
import {randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {ExecutionService} from '../server/execution'
import {ExecutionStorage,hash} from '../server/storage'
import {taskActive,type CapabilityId,type Task} from '../src/contracts/execution'
import {businessCatalog,github,type BusinessId} from '../src/contracts/business'
import {table} from '../server/business'
import {toolArgs} from '../server/validation'
import fixture from '../demo/mission-company.json'

function setup(){
  const storage=new ExecutionStorage(':memory:')
  const service=new ExecutionService(storage,{model:{status:'unconfigured',id:null},media:true,maxTaskMicrousd:0},null)
  const {id}=service.createCompany('owner',fixture.company)
  const hire=(grantedCapabilities:string[],name:string,approvalPolicies:string[]=[])=>service.hireEmployee(id,{
    departmentId:'office',name,role:name,instructions:'Use only approved tools',grantedCapabilities,approvalPolicies,
    acceptsDelegation:true,model:null,runtimeAdapter:'groq-chat-completions',executionBudget:{maxCostMicrousd:0},knowledgeScope:[],skillRefs:[]})
  const staff=()=>fixture.employees.map(e=>hire(e.grantedCapabilities,e.name,e.name==='Pixel'?['media-production.render-design']:[]))
  const start=(objective:string,source='')=>{
    const input={objective,source}
    const plan=service.preview(id,input)
    const request={requestId:randomUUID(),digest:plan.digest,input}
    const task=service.runMission(id,request)
    return {task,plan,request}
  }
  async function wait(task:Task,approval=false){
    for(let i=0;i<1200;i++){
      const rows=storage.tasks(id)
      const found=rows.find(t=>approval?!!t.approval:t.taskId===task.taskId&&!taskActive(t.status))
      if(found)return found
      if(approval&&!taskActive(task.status))throw Error(task.error??'No approval')
      await delay(10)
    }
    throw Error('Task timeout')
  }
  return {storage,service,id,hire,start,wait,staff}
}
const local=(Object.keys(businessCatalog) as BusinessId[]).filter(id=>id!==github)
const objective='Research company facts, calculate 9 kits at 1.875 JOD plus 4.250 JOD, create a content calendar 2026-12-28, a poster and a PDF report for "Sora"'
describe('Owner-authorized business operations',()=>{
  it.each(local)('uses real execution, authorization, receipts and artifact verification for %s',async operationId=>{
    const {storage,id,hire,service,wait}=setup()
    const args={title:'Delivery',source:businessCatalog[operationId].sample}
    const run=(employeeId:string)=>service.enqueue(id,{mode:'local-tool',employeeId,requestId:randomUUID(),operationId,args})
    expect(()=>run(hire([],'Denied').employeeId)).toThrow(/not granted/)
    expect(()=>toolArgs(operationId,{...args,source:' '})).toThrow()
    const result=await wait(run(hire([operationId],'Specialist').employeeId))
    expect(result.error).toBeNull()
    expect(result.status).toBe('completed')
    const file=result.artifacts[0]
    expect(result.receipts[0]).toMatchObject({operationId,args,artifactRefs:[file.artifactId]})
    const bytes=storage.artifact(id,file.artifactId)!.bytes
    expect(hash(bytes)).toBe(file.digest)
    expect(storage.artifact('unrelated',file.artifactId)).toBeNull()
    const output=Buffer.from(bytes).toString()
    const check:Partial<Record<CapabilityId,string>>={'finance.margin':'30','finance.variance':'3.000','documents.invoice':'26.250',
      'data.analyze':'345','research.extract':'Store survey','data.export-csv':'Coffee','engineering.types':'name?: string',
      'customer.triage':'Billing','operations.schedule':'2026-12-30','marketing.calendar':'2026-12-29','data.import-csv':'Tea',
      'data.chart':'PNG','documents.pdf':'%PDF'}
    expect(result.result+output).toContain(check[operationId])
    storage.close()
  },20000)
  it('parses quoted cells, rejects broken tables, neutralizes spreadsheet formulas and rejects invalid financial data',async()=>{
    expect(table('a,b\r\n"x,y","a""b"')[1]).toEqual(['x,y','a"b'])
    for(const raw of ['a,b\n1','a,a\n1,2','a,b\n1,"no'])expect(()=>table(raw)).toThrow()
    const {start,hire,wait,storage,id}=setup()
    hire(['data.export-csv','finance.margin'],'Analyst')
    const done=await wait(start('Export CSV','[{"label":"=HYPERLINK()"}]').task)
    expect(Buffer.from(storage.artifact(id,done.artifacts[0].artifactId)!.bytes).toString()).toContain("'=HYPERLINK")
    expect((await wait(start('Pricing margin','item,cost,price\nX,0.0004,1').task)).status).toBe('blocked')
    storage.close()
  })
  it('discovers a colleague in the same office, verifies cost, passes actual evidence downstream and gates a poster',async()=>{
    const {storage,id,staff,start,wait,service}=setup()
    const employees=staff()
    const {task,request}=start(objective)
    expect(service.runMission(id,request).taskId).toBe(task.taskId)
    const gate=await wait(task,true)
    expect(gate.artifacts).toHaveLength(0)
    expect(()=>service.decide('unrelated',gate.taskId,gate.approval!.digest,true)).toThrow()
    expect(()=>service.decide(id,gate.taskId,'0'.repeat(64),true)).toThrow()
    expect(()=>service.removeEmployee(id,employees[5].employeeId)).toThrow()
    service.decide(id,gate.taskId,gate.approval!.digest,true)
    const done=await wait(task)
    expect(done.status).toBe('completed')
    expect(done.result).toContain('21.125 JOD')
    const steps=done.childTaskIds!.map(key=>storage.task(id,key)!)
    expect(new Set(steps.map(s=>s.employeeId)).size).toBe(5)
    expect(steps.every(s=>s.status==='completed'&&s.receipts.length===1)).toBe(true)
    expect(steps[2].receipts[0].args).toMatchObject({source:expect.stringContaining('21.125 JOD')})
    expect(steps[3].receipts[0].args).toMatchObject({caption:fixture.company.knowledge})
    expect(steps[4].receipts[0].args).toMatchObject({source:expect.stringContaining(steps[3].artifacts[0].digest)})
    expect(done.usage.requests).toBe(0)
    expect(service.runMission(id,request).taskId).toBe(done.taskId)
    storage.close()
  },25000)
  it('retains partial receipts after refusal and prevents downstream work',async()=>{
    const {service,storage,id,wait,start,staff}=setup()
    staff()
    const {task}=start(objective)
    const gate=await wait(task,true)
    service.decide(id,gate.taskId,gate.approval!.digest,false)
    const result=await wait(task)
    expect(result.status).toBe('blocked')
    expect(result.childTaskIds).toHaveLength(4)
    expect(storage.tasks(id).flatMap(s=>s.artifacts).map(a=>a.name)).toEqual(['worksheet.csv'])
    storage.close()
  })
  it('rejects stale previews, missing integrations, ambiguous requests and unsupported operations',async()=>{
    const {service,storage,id,wait,start,staff,hire}=setup()
    staff()
    const input={objective:'Calculate 12 units at 2.5 JOD',source:''}
    const {digest}=service.preview(id,input)
    hire(['data-bi.calculate-metric'],'Other')
    expect(()=>service.runMission(id,{input,digest,requestId:randomUUID()})).toThrow(/changed/)
    expect(()=>start('Send a WhatsApp payment notice')).toThrow(/Connections/)
    expect(()=>start('Reserve a meeting room in Aqaba')).toThrow(/No supported/)
    expect(()=>start('Calculate fuel cost')).toThrow(/JOD/)
    expect(()=>start('Buy stock and create a PDF')).toThrow(/Unsupported/)
    expect((await wait(start('احسب ٣ × ٢٫٥').task)).result).toContain('7.500 JOD')
    storage.close()
  })
  it('requires a reviewed public repository path, never requests GitHub on denial',async()=>{
    const {service,storage,id,wait,start,hire}=setup()
    hire([github],'Developer')
    for(const source of ['x/..','a/b?a=2','//x/b','a/b/c','https://example.org'])expect(()=>toolArgs(github,{title:'Repo',source})).toThrow()
    const {task}=start('Inspect GitHub octocat/Hello-World')
    const gate=await wait(task,true)
    expect(gate.approval?.args).toMatchObject({source:'octocat/Hello-World'})
    service.decide(id,gate.taskId,gate.approval!.digest,false)
    expect((await wait(task)).events.some(e=>e.type==='external.requested')).toBe(false)
    storage.close()
  })
})

it('enforces owner-selected modes on the server and does not implicitly grant model access',async()=>{
  const {service,storage,id,start,wait}=setup()
  const hire=(operatingMode:string,grantedCapabilities:string[],maxCostMicrousd=0)=>service.hireEmployee(id,{
    departmentId:'ops',name:'Kim',instructions:'Draft only',role:'Writer',runtimeAdapter:'groq-chat-completions',
    operatingMode,grantedCapabilities,executionBudget:{maxCostMicrousd},model:null,knowledgeScope:[],skillRefs:[],approvalPolicies:[]})
  expect(()=>hire('bounded',[github])).toThrow(/outside/)
  expect(()=>hire('bounded',['documents.pdf'],1)).toThrow(/zero/)
  expect(()=>hire('human-led',['company.delegate-task'])).toThrow(/outside/)
  expect(()=>hire('human-led',['google-drive.upload-artifacts'])).toThrow(/outside/)
  expect(()=>hire('auto',[])).toThrow(/mode/)
  expect(()=>service.preview(id,{objective:'Generate a report',source:'',strategy:'model'})).toThrow(/authorized model/)
  const writer=hire('human-led',['documents-productivity.draft-document'])
  expect(writer.approvalPolicies).toEqual(writer.grantedCapabilities)
  const {task}=start('Prepare a report','A local draft only')
  const gate=await wait(task,true)
  service.decide(id,task.taskId,gate.approval!.digest,false)
  expect((await wait(task)).status).toBe('blocked')
  hire('bounded',['data-bi.calculate-metric'])
  const done=await wait(start('Calculate 8 units at 2 JOD').task)
  expect(done.status).toBe('completed')
  expect(done.usage.requests).toBe(0)
  storage.close()
})
