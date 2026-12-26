import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import type {Employee,ExecutionSnapshot} from '../../src/contracts/execution'
import {calculator} from './workspaceFixture'

test('a busy floor keeps every workstation selectable and relocates staff without reloading',async({page,baseURL})=>{
  const fixture=JSON.parse(await readFile('demo/offline-company.json','utf8'))
  await page.setViewportSize({width:1920,height:1080})
  await page.emulateMedia({reducedMotion:'no-preference'})
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.request.get('/api/employee/snapshot')
  const headers:Record<string,string>={origin:baseURL!}
  const post=async(path:string,data:unknown)=>{
    const res=await page.request.post('/api/employee/'+path,{data,headers})
    expect(res.ok(),await res.text()).toBeTruthy()
    return res.json()
  }
  const company=await post('companies',fixture.company)
  headers['X-Vision-Company']=company.id
  const employees:Employee[]=[]
  for(const [index,count] of [10,5,2,1,1,0].entries()){
    for(let i=0;i<count;i++)employees.push(await post('hire',{
      name:'Peer '+(employees.length+1),role:'Reviewer',departmentId:fixture.layout.departments[index].id,
      instructions:'Verify calculations',model:null,runtimeAdapter:'groq-chat-completions',
      grantedCapabilities:[calculator],skillRefs:[],knowledgeScope:[],approvalPolicies:[],connectedAccountRefs:[],
      executionBudget:{maxCostMicrousd:0}
    }))
  }
  await page.addInitScript(({id,layout})=>{
    localStorage.setItem('vision.workforce.company',id)
    localStorage.setItem('vision.company-studio.layout.'+id,JSON.stringify(layout))
  },{id:company.id,layout:fixture.layout})
  await page.goto('/?benchmark=1#company')
  const sample=()=>page.evaluate(()=>window.workforceBenchmark?.()??[])
  await expect.poll(async()=>(await sample()).length).toBe(19)
  await page.waitForTimeout(950)
  const measure=async(label:string)=>{
    await page.evaluate(()=>window.studioBenchmark!.clear())
    await page.waitForTimeout(3200)
    const stats=await page.evaluate(()=>{
      const {frames,calls,triangles,renderer,geometries}=window.studioBenchmark!.sample()
      const hz=1000*frames.length/frames.reduce((sum,dt)=>sum+dt,0)
      frames.sort((a,b)=>a-b)
      return {renderer,calls,triangles,geometries,frames:frames.length,hz,p95ms:frames[Math.floor(.95*frames.length)]}
    })
    console.log(label,JSON.stringify(stats))
    expect(stats.frames).toBeGreaterThan(10)
  }
  await measure('HD')
  const capture=async(label:string)=>page.screenshot({path:'.vision-local/final-evidence/staff-'+label+'.png'})
  await capture('busy')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const select=page.locator('.os-composer').getByLabel('Assign to')
  const canvas=(await page.locator('#studio-view canvas').first().boundingBox())!
  const missed:string[]=[]
  for(const pin of await sample()){
    await page.mouse.click(canvas.x+pin.x,canvas.y+pin.y)
    if(await select.inputValue()!==pin.employeeId)missed.push(employees.find(e=>e.employeeId===pin.employeeId)!.name)
  }
  expect(missed).toEqual([])
  await select.selectOption(employees[0].employeeId)
  await button('Transfer employee').click()
  await page.locator('.os-team select').last().selectOption(fixture.layout.departments[5].id)
  await button('Confirm transfer').click()
  const snapshot=async():Promise<ExecutionSnapshot>=>(await page.request.get('/api/employee/snapshot',{headers})).json()
  await expect.poll(async()=> (await sample()).filter(r=>r.departmentId===employees[0].departmentId).length).toBe(9)
  await expect(select).toHaveValue(employees[0].employeeId)
  const updated=(await snapshot()).employees.find(e=>e.employeeId===employees[0].employeeId)
  expect(updated).toEqual({...employees[0],departmentId:fixture.layout.departments[5].id})
  await button('Remove employee').click()
  await button('Confirm removal').click()
  await expect.poll(async()=>(await sample()).length).toBe(18)
  await button('Switch quality').click()
  await page.waitForTimeout(800)
  await measure('SD')
  await capture('contracted')
  await page.reload()
  await expect.poll(async()=>(await sample()).length).toBe(18)
  expect(errors).toEqual([])
})
