import {expect,test,type Page} from '@playwright/test'
import {defaultLayout,instantiateDepartment,layoutKey} from '../../src/studio/layout'
import {attachments} from '../../src/studio/attachments'
import {departments} from '../../src/studio/templates'

const full={...defaultLayout(),departments:attachments.map((port,i)=>instantiateDepartment(departments[i],port.id,'living-'+i))}
const sample=(page:Page)=>page.evaluate(()=>window.studioBenchmark!.sample())
async function open(page:Page,populated=false){
  if(populated)await page.addInitScript(({key,layout})=>localStorage.setItem(key,JSON.stringify(layout)),{key:layoutKey,layout:full})
  await page.goto('/?benchmark=1')
  await expect.poll(()=>page.evaluate(()=>window.studioBenchmark?.sample().agents.length??0)).toBe(populated?6:1)
  await page.getByRole('button',{name:'Operations',exact:true}).click()
}

test('explains missing departments without constructing rooms',async({page})=>{
  await open(page)
  await page.getByRole('button',{name:'Start demonstration'}).click()
  await expect(page.getByText('Build the required departments to start.')).toBeVisible()
  const panel=page.getByRole('region',{name:'Company simulation'})
  for(const name of ['Customer Support','Business & Strategy','Finance']) {
    await expect(panel.getByText(name,{exact:true})).toBeVisible()
  }
  expect((await sample(page)).agents).toHaveLength(1)
})

test('moves, pauses in place, collaborates and completes local mock quotation approval',async({page})=>{
  test.setTimeout(90000)
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await open(page,true)
  await page.getByLabel('Simulation speed').selectOption('2')
  await page.getByRole('button',{name:'Start demonstration'}).click()
  await expect.poll(async()=>(await sample(page)).agents.filter(a=>a.activity==='walking').length,{timeout:15000}).toBeGreaterThan(0)
  await page.getByRole('button',{name:'Pause simulation',exact:true}).click()
  const before=(await sample(page)).agents.map(a=>a.position)
  await page.waitForTimeout(450)
  expect((await sample(page)).agents.map(a=>a.position)).toEqual(before)
  await page.getByRole('button',{name:'Resume simulation',exact:true}).click()
  await expect.poll(async()=>(await sample(page)).agents.filter(a=>a.activity==='collaborating').length,{timeout:25000}).toBe(2)
  await expect(page.getByRole('list',{name:'Activity feed'}).getByText(/started the hub feasibility review/)).toBeVisible()
  await expect(page.getByRole('region',{name:'Mock quotation'})).toBeVisible({timeout:50000})
  await expect(page.getByText('280 JOD',{exact:true})).toBeVisible()
  const tasks=page.getByRole('list',{name:'Task handoffs'})
  await expect(tasks.getByText(/· Complete/)).toHaveCount(5)
  await page.getByRole('button',{name:'Approve mock quotation'}).click()
  await expect(page.locator('.simulation-message')).toHaveText('Mock quotation approved.')
  expect(errors).toEqual([])
})

test('cancels the scenario after removing a moving department and restores its robot with undo',async({page})=>{
  test.setTimeout(60000)
  await open(page,true)
  await page.getByLabel('Simulation speed').selectOption('2')
  await page.getByRole('button',{name:'Start demonstration'}).click()
  await expect.poll(async()=>(await sample(page)).agents.some(a=>a.id==='robot-living-0'&&a.activity==='walking'),{timeout:15000}).toBe(true)
  await page.getByRole('button',{name:'Observe',exact:true}).click()
  await page.getByRole('button',{name:'Select Engineering',exact:true}).click()
  await page.getByRole('button',{name:'Edit department',exact:true}).click()
  await page.getByRole('button',{name:'Remove room',exact:true}).click()
  await page.getByRole('button',{name:'Confirm removal',exact:true}).click()
  await page.getByRole('button',{name:'Operations',exact:true}).click()
  await expect(page.locator('.simulation-message')).toHaveText(/layout changed/)
  expect((await sample(page)).agents.some(a=>a.id==='robot-living-0')).toBe(false)
  await page.getByRole('button',{name:'Undo',exact:true}).click()
  await expect.poll(async()=>(await sample(page)).agents.length).toBe(6)
  await page.getByRole('button',{name:'Reset simulation',exact:true}).click()
  await expect(page.getByRole('list',{name:'Task handoffs'})).toHaveCount(0)
})
