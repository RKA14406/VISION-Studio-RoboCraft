import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {unlinkSync} from 'node:fs'
import {afterEach,describe,expect,it,vi} from 'vitest'
import {ExecutionService} from '../server/execution'
import {ExecutionStorage} from '../server/storage'
import type {ModelAdapter} from '../server/model'
import type {EmployeeInput,TaskStatus} from '../src/contracts/execution'

const company='oak'
const other='cedar'
const model='controlled-only'
const report='documents-productivity.draft-document'
const calculator='data-bi.calculate-metric'

type Hire=Omit<EmployeeInput,'robotId'>
const profile=(fields:Partial<Hire>={}):Hire=>({
  name:'Iris',role:'Budget Analyst',instructions:'Verify the supplied costs.',departmentId:'finance',
  model:null,runtimeAdapter:'groq-chat-completions',executionBudget:{maxCostMicrousd:0},
  grantedCapabilities:[],skillRefs:[],knowledgeScope:[],approvalPolicies:[],connectedAccountRefs:[],
  acceptsDelegation:false,...fields,
})

const cleanup:Array<()=>void>=[]
afterEach(()=>{for(const close of cleanup.splice(0))close()})
function start(){
  const store=new ExecutionStorage(':memory:')
  const turn=vi.fn<ModelAdapter['turn']>()
  const service=new ExecutionService(store,{
    model:{status:'available',id:model,runtimeAdapter:'groq-chat-completions'},media:false,maxTaskMicrousd:250000,
  },{key:'controlled-only-key',model,runtimeAdapter:'groq-chat-completions',capMicrousd:250000,
    pricing:{inputMicrousdPerMillion:330000,outputMicrousdPerMillion:710000}},{turn})
  cleanup.push(()=>{service.shutdown();store.close()})
  const when=(taskId:string,status:TaskStatus)=>vi.waitFor(()=>{
    const task=store.task(company,taskId)!
    expect(task.status,task.error??'').toBe(status)
    return task
  },{timeout:3000})
  return {service,store,turn,when}
}

describe('Shared department staffing',()=>{
  it('allocates distinct server identities for 0, 1, 2, 5 and 10 identical hires without changing the original profile',()=>{
    const {service}=start()
    let original:ReturnType<typeof service.saveEmployee>|undefined
    for(const count of [0,1,2,5,10]){
      if(count===1)original=service.saveEmployee(company,{...profile(),robotId:'existing-finance-robot'})
      const before=service.snapshot(company).employees.length
      for(let i=before;i<count;i++)service.hireEmployee(company,profile())
      const staff=service.snapshot(company).employees
      if(original)expect(staff).toContainEqual(original)
      expect(staff).toHaveLength(count)
      expect(new Set(staff.map(e=>e.employeeId)).size).toBe(count)
      expect(new Set(staff.map(e=>e.robotId)).size).toBe(count)
      expect(staff.every(e=>e.departmentId==='finance'&&e.role==='Budget Analyst')).toBe(true)
    }
  })

  it('edits and transfers one employee independently and refuses foreign or mismatched identities',()=>{
    const {service}=start()
    const first=service.hireEmployee(company,profile({grantedCapabilities:[calculator]}))
    const second=service.hireEmployee(company,profile({grantedCapabilities:[report],approvalPolicies:[report]}))
    const foreign=service.hireEmployee(other,profile())
    const move={...profile({name:'Analyst 2',departmentId:'operations',instructions:'Summarize costs.'}),robotId:second.robotId}
    expect(()=>service.updateEmployee(other,second.employeeId,move)).toThrow()
    expect(()=>service.updateEmployee(company,second.employeeId,{...move,robotId:first.robotId})).toThrow()
    expect(()=>service.removeEmployee(other,second.employeeId)).toThrow()
    expect(service.snapshot(other).employees).toEqual([foreign])
    expect(service.snapshot(company).employees).toContainEqual(second)
    const updated=service.updateEmployee(company,second.employeeId,move)
    expect(updated).toMatchObject({...move,employeeId:second.employeeId,robotId:second.robotId})
    expect(service.snapshot(company).employees).toContainEqual(first)
    expect(()=>service.enqueue(company,{requestId:'revoked',employeeId:second.employeeId,mode:'local-tool',
      operationId:report,args:{title:'Summary',body:'Synthetic report.'}})).toThrow()
    service.removeEmployee(company,second.employeeId)
    expect(service.snapshot(company).employees).toEqual([first])
    expect(service.snapshot(other).employees).toEqual([foreign])
  })

  it('protects existing identities from create requests and keeps scoped grants on an explicit transfer',()=>{
    const {service}=start()
    const value=profile({grantedCapabilities:[report],approvalPolicies:[report],acceptsDelegation:true,
      executionBudget:{maxCostMicrousd:28000},model})
    const original=service.hireEmployee(company,value)
    const injected={...profile(),robotId:original.robotId}
    expect(()=>service.hireEmployee(company,injected)).toThrow()
    expect(()=>service.createEmployee(company,injected)).toThrow()
    expect(()=>service.transferEmployee(other,original.employeeId,'operations')).toThrow()
    expect(()=>service.transferEmployee(company,original.employeeId,'hub')).toThrow()
    expect(service.snapshot(company).employees).toEqual([original])
    const transferred=service.transferEmployee(company,original.employeeId,'operations')
    expect(transferred).toEqual({...original,departmentId:'operations'})
    service.removeEmployee(company,original.employeeId)
    expect(()=>service.createEmployee(company,injected)).toThrow()
    expect(()=>service.transferEmployee(company,original.employeeId,'finance')).toThrow()
    expect(service.snapshot(company).employees).toEqual([])
  })

  it('protects a pending approval then keeps the original task, decision and file after removal and rehire',async()=>{
    const {service,store,when}=start()
    const original=profile({grantedCapabilities:[report],approvalPolicies:[report]})
    const worker=service.hireEmployee(company,original)
    const peer=service.hireEmployee(company,profile())
    const job={requestId:'historical',mode:'local-tool',operationId:report,employeeId:worker.employeeId,
      args:{title:'Handover',body:'Retain these verified notes.'}}
    const {taskId}=service.enqueue(company,job)
    expect(()=>service.removeEmployee(company,worker.employeeId)).toThrow()
    const pending=await when(taskId,'approval')
    expect(()=>service.removeEmployee(company,worker.employeeId)).toThrow()
    expect(()=>service.transferEmployee(company,worker.employeeId,'operations')).toThrow()
    expect(()=>service.updateEmployee(company,worker.employeeId,{...profile(),robotId:worker.robotId})).toThrow()
    expect(()=>service.decide(other,taskId,pending.approval!.digest,true)).toThrow()
    expect(service.snapshot(company).employees).toContainEqual(worker)
    expect(store.task(company,taskId)?.approval).toEqual(pending.approval)
    service.decide(company,taskId,pending.approval!.digest,true)
    const finished=await when(taskId,'completed')
    expect(finished.artifacts).toHaveLength(1)
    const file=finished.artifacts[0]
    const ledger=service.snapshot(company).usageTotal
    service.removeEmployee(company,worker.employeeId)
    expect(service.snapshot(company).employees).toEqual([peer])
    expect(store.formerEmployees(company)).toEqual([{employeeId:worker.employeeId,name:worker.name,robotId:worker.robotId}])
    expect(store.formerEmployees(other)).toEqual([])
    expect(service.snapshot(company).usageTotal).toEqual(ledger)
    const replacement=service.hireEmployee(company,original)
    expect(replacement.employeeId).not.toBe(worker.employeeId)
    expect(replacement.robotId).not.toBe(worker.robotId)
    expect(()=>service.enqueue(company,{...job,requestId:'obsolete-worker'})).toThrow()
    expect(service.snapshot(company).tasks).toMatchObject([{taskId,employeeId:worker.employeeId,robotId:worker.robotId,
      receipts:finished.receipts,artifacts:[file],decisions:finished.decisions}])
    const artifact=store.artifact(company,file.artifactId)!
    expect(Buffer.from(artifact.bytes).toString('utf8')).toContain(job.args.body)
    expect(store.artifact(other,file.artifactId)).toBeNull()
  })

  it('preserves the option to answer a pending clarification and keeps its model ledger after removal',async()=>{
    const {service,when,turn}=start()
    const worker=service.hireEmployee(company,profile({model,executionBudget:{maxCostMicrousd:50000}}))
    const {taskId}=service.enqueue(company,{requestId:'clarify',mode:'model',employeeId:worker.employeeId,
      prompt:'Please do the thing we discussed.',expectedOutputs:[]})
    await when(taskId,'needs-information')
    expect(()=>service.removeEmployee(company,worker.employeeId)).toThrow()
    expect(turn).not.toHaveBeenCalled()
    turn.mockResolvedValueOnce({carry:[],calls:[],inputTokens:110,outputTokens:25,elapsedMs:8,
      summary:JSON.stringify({status:'completed',summary:'Check SKU and quantity before packing.',requiredOutputs:[]})})
    service.clarify(company,taskId,{answer:'Suggest one packing check.'})
    await when(taskId,'completed')
    const ledger=service.snapshot(company).usageTotal
    expect(ledger.requests).toBe(1)
    expect(ledger.estimatedMicrousd).toBeGreaterThan(0)
    service.removeEmployee(company,worker.employeeId)
    expect(service.snapshot(company).employees).toEqual([])
    expect(service.snapshot(company).usageTotal).toEqual(ledger)
  })
})

it('reopens the SQLite roster with duplicate names, a transfer and one retired identity',()=>{
  const file=join(tmpdir(),'vision-restart-'+randomUUID()+'.sqlite')
  const open=()=>new ExecutionService(new ExecutionStorage(file),{
    model:{status:'unconfigured',id:null},media:false,maxTaskMicrousd:0
  },null)
  let api=open()
  try{
    const staff=[0,1,2].map(()=>api.hireEmployee(company,profile({grantedCapabilities:[calculator]})))
    api.transferEmployee(company,staff[1].employeeId,'operations')
    api.removeEmployee(company,staff[2].employeeId)
    const before=api.snapshot(company)
    api.shutdown()
    api.store.close()
    api=open()
    expect(api.snapshot(company)).toEqual(before)
    expect(api.store.employees(company)).toEqual([staff[0],{...staff[1],departmentId:'operations'}])
    expect(api.store.formerEmployees(company)[0].employeeId).toBe(staff[2].employeeId)
  } finally {
    api.shutdown()
    api.store.close()
    unlinkSync(file)
  }
})
