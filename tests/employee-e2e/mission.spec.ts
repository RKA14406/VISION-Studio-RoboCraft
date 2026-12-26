import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { preview } from 'vite'
import { executionHTTP } from '../../server/http'
import type { ModelAdapter, ModelTurn } from '../../server/model'
import type { CapabilityId, Task } from '../../src/contracts/execution'

import { calculator, delegate, discover, prepareCompany, report } from './workspaceFixture'

// Only inference is controlled. Parse the supplied line items and pass actual tool
// results between turns. The adapter never computes a total or writes an artifact.
function budgetAdapter(handoff:Promise<void>):ModelAdapter {
  const base={carry:[],inputTokens:40,outputTokens:20,elapsedMs:1}
  const call=(operation:CapabilityId,args:unknown):ModelTurn=>({
    ...base,calls:[{operation,args,id:operation}],summary:null,
  })
  const done=(summary:string,requiredOutputs:string[]):ModelTurn=>({
    ...base,calls:[],summary:JSON.stringify({summary,requiredOutputs,status:'completed'}),
  })
  return {async turn(input,employee) {
    const prompt=(input[0] as {content:string}).content
    const line=prompt.match(/(\d+) packs at (\d+) fils each plus (\d+) fils/)
    if(!line)throw Error('No line item supplied to controlled adapter')
    const last=input.at(-1) as {call_id?:string;output?:string}
    const result=last.output?JSON.parse(last.output).result:null
    if(employee.grantedCapabilities.includes(calculator)){
      if(last.call_id===calculator)return done(result,['calculation'])
      await handoff
      return call(calculator,{quantity:Number(line[1]),unitCostMinor:Number(line[2]),fixedCostMinor:Number(line[3])})
    }
    if(last.call_id===discover){
      const reviewer=JSON.parse(result).find((peer:{capabilities:string[]})=>peer.capabilities.includes(calculator))
      return call(delegate,{employeeId:reviewer.id,objective:'Verify the cost of '+line[0]+' with the calculator.'})
    }
    if(last.call_id===delegate){
      const returned=JSON.parse(result)
      if(returned.status!=='completed')throw Error('Missing finance result')
      return call(report,{title:'Packaging estimate',body:returned.employee+' verified '+returned.result})
    }
    if(last.call_id===report)return done(result,['report','calculation'])
    return call(discover,{scope:'company'})
  }}
}

for(const sameRoom of [false,true])test((sameRoom?'within one department · ':'')+'shows delegation, verifies changing calculator results and enforces exact report approval',async({page})=>{
  let release!:()=>void
  const adapter=budgetAdapter(new Promise<void>(resolve=>{release=resolve}))
  const model='controlled-test'
  const runtimeAdapter='groq-chat-completions'
  const api=executionHTTP({database:':memory:',adapter,
    settings:{model,key:'injected-transport-only',runtimeAdapter,capMicrousd:250000,
      pricing:{inputMicrousdPerMillion:330000,outputMicrousdPerMillion:710000}},
    availability:{model:{id:model,status:'available',runtimeAdapter},maxTaskMicrousd:250000,media:false}})
  const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:0,strictPort:true},
    plugins:[{name:'mission-test',configurePreviewServer(instance){instance.middlewares.use(api.handle)}}]})
  const root='http://127.0.0.1:'+(server.httpServer.address() as AddressInfo).port
  const endpoint=root+'/api/employee/'
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',event=>{if(event.type()==='error')errors.push(event.text())})
  const capture=async(name:string)=>{
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await page.screenshot({path:'.vision-local/final-evidence/'+(sameRoom?'staff-team-':'controlled-')+name+'.png',animations:'disabled'})
  }
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const go=async(route:string)=>{await page.goto(root+'/#'+route)}
  try {
    await page.setViewportSize({width:1920,height:1080})
    await page.emulateMedia({reducedMotion:'reduce'})
    const {home,snapshot,coordinator,reviewer}=await prepareCompany(page,root,model)
    if(sameRoom){
      const tenant=(await snapshot()).companyId!
      const moved=await page.request.post(endpoint+'employees/'+coordinator.employeeId+'/transfer',{
        data:{departmentId:reviewer.departmentId},headers:{origin:root,'X-Vision-Company':tenant}})
      expect(moved.status()).toBe(200)
      expect((await snapshot()).employees.every(e=>e.departmentId===reviewer.departmentId)).toBe(true)
    }
    const task=async(taskId:string):Promise<Task>=>(await snapshot()).tasks.find(t=>t.taskId===taskId)!
    const results:string[]=[]
    for(const [index,quantity] of [6,11,15].entries()){
      const expected=quantity*2500+3000
      const objective='Ask Finance to verify '+quantity+' packs at 2500 fils each plus 3000 fils setup. Create a text report.'
      const submit=async(selector:ReturnType<typeof button>)=>{
        const [response]=await Promise.all([
          page.waitForResponse(r=>r.url()===endpoint+'tasks'&&r.request().method()==='POST'),
          selector.click(),
        ])
        expect(response.status()).toBe(202)
        return (await response.json()).taskId as string
      }
      let taskId:string
      if(index===0){
        await go('company')
        await expect(button('Resume ambient movement')).toBeVisible()
        const composer=page.locator('.os-composer')
        await composer.getByLabel('Assign to').selectOption(coordinator.employeeId)
        await composer.getByLabel('Objective',{exact:true}).fill(objective)
        taskId=await submit(composer.getByRole('button',{name:'Assign task'}))
      } else {
        await go('tasks/new/'+coordinator.employeeId)
        await page.getByRole('textbox',{name:'What would you like done?'}).fill(objective)
        taskId=await submit(button('Assign task'))
        await expect(page).toHaveURL(/#tasks\/[0-9a-f-]+$/)
      }
      if(index===0){
        await expect.poll(async()=>(await task(taskId)).status).toBe('waiting')
        await expect(page.locator('.work-pin [data-status="waiting"]')).toBeVisible({timeout:15000})
        await expect(page.locator('.work-edge').first()).toHaveAttribute('d',/.+/)
        await capture('office-handoff')
        await button('Network').click()
        const network=page.locator('.os-network')
        const edge=network.locator('[data-handoff]')
        await expect(edge).toHaveAttribute('data-handoff','delegation')
        await expect(network).toContainText(reviewer.name)
        await expect(network).toContainText(coordinator.name)
        await capture('handoff')
        await button('Show grants').click()
        await expect(network.locator('[data-handoff]')).toHaveCount(0)
        await expect(network.locator('.os-legend')).toContainText('Eligible')
        await button('Show mission').click()
        const filter=network.getByRole('searchbox')
        await filter.fill(reviewer.name)
        await expect(network).not.toContainText(coordinator.name)
        await expect(edge).toHaveCount(0)
        await filter.clear()
        const finance=network.locator('.os-node').filter({hasText:'Finance'})
        const toggle=finance.locator('[aria-expanded]')
        await toggle.click()
        await expect(finance).not.toContainText(reviewer.name)
        await toggle.click()
        await finance.getByRole('button',{name:/Finance reviewer/}).click()
        await expect(page.locator('.os-composer').getByLabel('Assign to')).toHaveValue(reviewer.employeeId)
        await button('Zoom in').click()
        await button('Fit').click()
        release()
        await expect(network).toContainText(/approval/i,{timeout:10000})
        await expect(edge).toHaveAttribute('data-handoff','receipt')
        await network.getByRole('button',{name:/approval/i}).click()
        await expect(page.locator('.os-inspector')).toContainText(objective)
        await capture('network-approval')
        await button('3D Company').click()
        await expect(page.locator('.os-composer').getByLabel('Assign to')).toHaveValue(coordinator.employeeId)
        const approval=page.locator('.work-pin [data-status="approval"]')
        await expect(approval).toBeVisible({timeout:15000})
        await expect(page.locator('.work-edge').first()).toHaveAttribute('marker-end',/receipt/)
        await expect(button('Resume ambient movement')).toBeVisible()
        await approval.click()
        await expect(page.locator('.os-inspector')).toContainText(objective)
        await expect(button('Approve exact action')).toBeVisible()
        await capture('office-approval')
      }
      await expect.poll(async()=>(await task(taskId)).status).toBe('approval')
      const parent=await task(taskId)
      expect(parent.childTaskIds).toHaveLength(1)
      const child=await task(parent.childTaskIds![0])
      expect(child).toMatchObject({parentTaskId:taskId,employeeId:reviewer.employeeId,status:'completed',
        receipts:[{operationId:calculator,args:{quantity,unitCostMinor:2500,fixedCostMinor:3000}}]})
      expect(child.receipts[0].result).toContain(expected+' fils')
      expect(parent.events.map(e=>e.type)).toEqual(expect.arrayContaining(['task.delegated','task.child-returned','approval.required']))
      expect(parent.receipts.map(r=>r.operationId)).toEqual([discover,delegate])
      expect(JSON.parse(parent.receipts[1].result)).toMatchObject({taskId:child.taskId,result:child.result})
      expect(parent.artifacts).toHaveLength(0)
      expect(parent.approval?.args).toMatchObject({body:reviewer.name+' verified '+child.result})
      await go('approvals')
      await expect(button('Approve exact action')).toBeVisible()
      await expect(page.getByText(new RegExp(expected+' fils')).first()).toBeVisible()
      if(index===0)await capture('approval')
      const approved=index!==2
      await button(approved?'Approve exact action':'Decline').click()
      await expect.poll(async()=>(await task(taskId)).status).toBe(approved?'completed':'blocked')
      const finished=await task(taskId)
      expect(finished.decisions).toMatchObject([{approved,approval:{digest:parent.approval!.digest}}])
      await go('tasks/'+taskId)
      if(!approved){
        expect(finished.artifacts).toHaveLength(0)
        expect(finished.receipts.some(r=>r.operationId===report)).toBe(false)
        await expect(page.getByText(/Owner declined/).first()).toBeVisible()
        await capture('declined')
        continue
      }
      const link=page.getByRole('link',{name:'Download campaign-report.txt'})
      await expect(link).toBeVisible()
      const download=new URL((await link.getAttribute('href'))!,root)
      const file=await page.request.get(download.href)
      expect(file.status()).toBe(200)
      const bytes=await file.body()
      expect(finished.artifacts).toMatchObject([{sizeBytes:bytes.length,digest:createHash('sha256').update(bytes).digest('hex'),taskId}])
      expect(bytes.toString('utf8')).toContain(reviewer.name+' verified '+expected+' fils')
      results.push(bytes.toString('utf8'))
      download.searchParams.set('company',home.companyId!)
      expect((await page.request.get(download.href)).status()).toBe(404)
      if(index===0){
        await capture('result')
        await page.setViewportSize({width:1366,height:768})
      } else await capture('changed-input')
    }
    expect(new Set(results).size).toBe(2)
    expect(errors).toEqual([])
  } finally {
    api.service.shutdown()
    release()
    // Abort pending approvals before closing the store if an assertion failed.
    await new Promise<void>(resolve=>setImmediate(resolve))
    await page.close()
    await new Promise<void>(resolve=>server.httpServer.close(()=>resolve()))
    api.store.close()
  }
})
