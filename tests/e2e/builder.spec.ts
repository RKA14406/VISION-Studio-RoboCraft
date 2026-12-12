import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { departments } from '../../src/studio/templates'
import type { CompanyLayout } from '../../src/contracts/studio'

const sample=(page:Page)=>page.evaluate(()=>window.studioBenchmark!.sample())
const nav=(page:Page)=>page.getByRole('navigation',{name:'Ground floor rooms'})
async function enter(page:Page) {
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/?benchmark=1')
  await expect.poll(()=>page.evaluate(()=>window.studioBenchmark?.sample().triangles ?? 0)).toBeGreaterThan(100)
  await page.getByRole('button',{name:'Pause simulation'}).click()
}
async function addDepartment(page:Page, slot:string, name:string) {
  await nav(page).getByRole('button',{name:'Build at '+slot+' connection',exact:true}).click()
  await page.getByRole('button',{name,exact:true}).click()
  await page.getByRole('button',{name:'Confirm build'}).click()
  await expect(page.getByRole('heading',{name,exact:true})).toBeVisible()
}

test('builds Strategy at the west connection, edits it and restores its exported company',async({page})=>{
  test.setTimeout(180_000)
  await enter(page)
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  const original=await sample(page)
  await addDepartment(page,'West','Business & Strategy')
  await expect.poll(async()=>(await sample(page)).triangles).toBeGreaterThan(original.triangles)
  await page.getByRole('button',{name:'Edit department'}).click()
  const dialog=page.getByRole('dialog',{name:'Edit department'})
  await dialog.getByLabel('Room name').fill('Research lab')
  await dialog.getByLabel('Robot name').fill('Iris')
  await dialog.getByLabel('Robot role').fill('Analyst')
  await dialog.getByLabel('Simulated activity').selectOption('thinking')
  await dialog.getByRole('button',{name:'Save changes'}).click()
  await expect(page.getByRole('heading',{name:'Research lab'})).toBeVisible()
  await expect(page.getByText('Iris',{exact:true})).toBeVisible()
  const settings=page.getByRole('button',{name:'Company settings'})
  await settings.click()
  const form=page.getByRole('dialog',{name:'Company settings'})
  await form.getByLabel('Company name').fill('Vision workshop')
  await form.getByRole('button',{name:'Save name'}).click()
  const downloading=page.waitForEvent('download')
  await form.getByRole('button',{name:'Export JSON'}).click()
  const downloaded=await downloading
  const file=await downloaded.path()
  const bytes=await readFile(file!)
  const saved:CompanyLayout=JSON.parse(bytes.toString())
  expect(saved.companyName).toBe('Vision workshop')
  expect(saved.departments).toHaveLength(2)
  expect(saved.departments.find(d=>d.slot==='west')?.robot).toMatchObject({name:'Iris',role:'Analyst',activity:'thinking'})
  await form.getByRole('button',{name:'Reset company'}).click()
  await form.getByRole('button',{name:'Confirm reset'}).click()
  await expect(nav(page).getByRole('button',{name:'Select Research lab'})).toHaveCount(0)
  await settings.click()
  await form.getByLabel('Import layout file').setInputFiles({name:'layout.json',mimeType:'application/json',buffer:bytes})
  await expect(nav(page).getByRole('button',{name:'Select Research lab'})).toBeVisible()
  await page.reload()
  await nav(page).getByRole('button',{name:'Select Research lab'}).click()
  await expect(page.getByText('Iris',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Edit department'}).click()
  await page.getByRole('button',{name:'Remove room',exact:true}).click()
  await page.getByRole('button',{name:'Confirm removal'}).click()
  await expect(nav(page).getByRole('button',{name:'Select Research lab'})).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(nav(page).getByRole('button',{name:'Select Research lab'})).toBeVisible()
  await page.keyboard.press('Control+y')
  await expect(nav(page).getByRole('button',{name:'Select Research lab'})).toHaveCount(0)
  expect(errors).toEqual([])
})

test('fills six hub connections using the catalog and frames the assembled floor plan',async({page},testInfo)=>{
  test.setTimeout(240_000)
  await enter(page)
  const initial=await sample(page)
  const available=departments.filter(dept=>dept.id!=='engineering')
  expect(available).toHaveLength(5)
  const slots=['West','Northwest','Northeast','Southwest','Southeast']
  for (const [index,slot] of slots.entries()) await addDepartment(page,slot,available[index].name)
  await expect(nav(page).getByRole('button',{name:/^Build at /})).toHaveCount(0)
  await expect(nav(page).getByRole('button',{name:/^Select /})).toHaveCount(7)
  await page.getByRole('button',{name:'Reset camera'}).click()
  await expect.poll(async()=>(await sample(page)).zoom).toBeLessThan(initial.zoom)
  const full=await sample(page)
  expect(Object.keys(full.points)).toHaveLength(7)
  expect(full.triangles).toBeGreaterThan(initial.triangles)
  const viewport=page.viewportSize()!
  for (const [x,y] of Object.values(full.points)) {
    expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(viewport.width)
    expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(viewport.height)
  }
  await testInfo.attach('full-floor-render.json',{body:JSON.stringify({
    renderer:full.renderer,dpr:full.dpr,drawCalls:full.calls,triangles:full.triangles,
    geometries:full.geometries,textures:full.textures,viewport,
  },null,2),contentType:'application/json'})
  await nav(page).getByRole('button',{name:'Select '+available[0].name,exact:true}).click()
  await page.getByRole('button',{name:'Focus selected room'}).click()
  await expect.poll(async()=>(await sample(page)).zoom).toBeGreaterThan(full.zoom)
})

test('releases GPU geometry and textures when construction is repeatedly undone',async({page},testInfo)=>{
  test.setTimeout(180_000)
  await enter(page)
  const retired: { geometries:number; textures:number }[]=[]
  for (let round=0;round<3;round++) {
    await addDepartment(page,'West','Business & Strategy')
    await page.keyboard.press('Control+z')
    await expect(nav(page).getByRole('button',{name:'Build at West connection'})).toBeVisible()
    await page.getByRole('button',{name:'Reset camera'}).click()
    // Three/R3F may retire detached GPU resources during an idle callback.
    await page.evaluate(()=>new Promise<void>(resolve=>{
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if ('requestIdleCallback' in window) requestIdleCallback(()=>resolve(),{timeout:500})
        else resolve()
      }))
    }))
    const current=await sample(page)
    retired.push({geometries:current.geometries,textures:current.textures})
  }
  await testInfo.attach('resource-retirement.json',{body:JSON.stringify(retired),contentType:'application/json'})
  expect(retired[2].geometries).toBeLessThanOrEqual(retired[0].geometries+2)
  expect(retired[2].textures).toBeLessThanOrEqual(retired[0].textures+1)
})
