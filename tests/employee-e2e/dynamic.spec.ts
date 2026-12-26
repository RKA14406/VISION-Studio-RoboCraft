import {test,expect,type Page} from '@playwright/test'
import type {Employee,ExecutionSnapshot} from '../../src/contracts/execution'

type Marker={employeeId:string;robotId:string;departmentId:string;x:number;y:number}
const sample=(page:Page)=>page.evaluate(()=>
  (window as Window & {workforceBenchmark?:()=>Marker[]}).workforceBenchmark?.()??null)

test('staffs a shared office from zero to ten analysts and keeps each robot attached to the right person',async({page,baseURL})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.setViewportSize({width:1920,height:1080})
  await page.emulateMedia({reducedMotion:'reduce'})
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const proceed=()=>button('Continue').click()
  const office='/?benchmark=1#company'
  const composer=page.locator('.os-composer')
  const assign=composer.getByLabel('Assign to',{exact:true})
  const capture=async(label:string)=>{
    await page.screenshot({path:'.vision-local/final-evidence/staff-'+label+'.png',animations:'disabled'})
  }
  await page.goto('/?benchmark=1')
  await button('Create my company').click()
  await page.getByLabel('Company name').fill('Elm Packaging')
  await page.getByLabel('Guided starter').selectOption({label:'Business operations'})
  await button('Create company').click()
  await expect(page.locator('.market-list')).toBeVisible()
  const company=await page.evaluate(()=>localStorage.getItem('vision.workforce.company')!)
  const headers={'X-Vision-Company':company}
  const snapshot=async():Promise<ExecutionSnapshot>=>(await page.request.get('/api/employee/snapshot',{headers})).json()
  const canvas=page.locator('#studio-view canvas').first()
  async function roster(count:number) {
    await expect(canvas).toBeVisible({timeout:15_000})
    await expect.poll(async()=>(await sample(page))?.length,{timeout:15_000}).toBe(count)
    const staff=(await snapshot()).employees
    const markers=(await sample(page))!
    expect(staff).toHaveLength(count)
    expect(new Set(staff.map(person=>person.employeeId)).size).toBe(count)
    expect(new Set(staff.map(person=>person.robotId)).size).toBe(count)
    const box=(await canvas.boundingBox())!
    for(const person of staff) {
      const pin=markers.find(item=>item.employeeId===person.employeeId)!
      expect(pin).toMatchObject({robotId:person.robotId,departmentId:person.departmentId})
      expect(pin.x).toBeGreaterThan(0)
      expect(pin.x).toBeLessThan(box.width)
      expect(pin.y).toBeGreaterThan(0)
      expect(pin.y).toBeLessThan(box.height)
    }
    return staff
  }
  async function clickRobot(person:Employee){
    const pin=(await sample(page))!.find(row=>row.employeeId===person.employeeId)!
    const box=(await canvas.boundingBox())!
    await page.mouse.click(box.x+pin.x,box.y+pin.y)
    await expect(assign,'Select the robot of '+person.name).toHaveValue(person.employeeId)
  }

  await page.goto(office)
  await roster(0)
  const saved=await page.evaluate(id=>JSON.parse(localStorage.getItem('vision.company-studio.layout.'+id)!),company)
  expect(saved.version).toBe(3)
  expect(saved.departments[0]).not.toHaveProperty('robot')
  await capture('0')
  let department=''
  for(let i=1;i<=10;i++) {
    await page.goto('/?benchmark=1#employees/hire/finance.budget-analyst')
    await expect(page.getByLabel('Job title')).toHaveValue('Budget Analyst')
    const room=page.getByLabel('Office',{exact:true})
    if(i===1){
      department=await room.inputValue()
      expect(department).not.toBe('new')
    }
    await room.selectOption(department)
    await page.getByLabel('Employee name').fill('Analyst '+i)
    await proceed()
    const abilities=page.getByRole('group',{name:'Available abilities'})
    await expect(abilities.locator('input:checked')).toHaveCount(0)
    if(i===1)await abilities.getByRole('checkbox',{name:/Calculate costs/}).check()
    await proceed()
    await proceed()
    await button('Confirm and hire').click()
    await expect(page).toHaveURL(/#company$/)
    if([1,2,5,10].includes(i)){
      const staff=await roster(i)
      expect(staff.every(worker=>worker.departmentId===department&&worker.role==='Budget Analyst')).toBe(true)
      const latest=staff.find(person=>person.name==='Analyst '+i)!
      await expect(assign).toHaveValue(latest.employeeId)
      await capture(String(i))
    }
  }
  await page.reload()
  const staff=await roster(10)
  const first=staff.find(person=>person.name==='Analyst 1')!
  const fifth=staff.find(person=>person.name==='Analyst 5')!
  expect(first.grantedCapabilities).toEqual(['data-bi.calculate-metric'])
  expect(staff.filter(worker=>worker!==first).every(worker=>worker.grantedCapabilities.length===0)).toBe(true)
  await clickRobot(first)
  await expect(composer.locator('option[value="data-bi.calculate-metric"]')).toHaveCount(1)
  await clickRobot(fifth)
  await expect(composer.locator('option[value="data-bi.calculate-metric"]')).toHaveCount(0)
  await button('Network').click()
  await expect(page.locator('.os-network')).toContainText('Analyst 10')
  await capture('network')
  await button('3D Company').click()
  await roster(10)
  await expect(assign).toHaveValue(fifth.employeeId)
  await button('View employee').click()
  await button('Edit employee').click()
  const officePicker=page.getByLabel('Office',{exact:true})
  await officePicker.selectOption({label:'Management'})
  const destination=await officePicker.inputValue()
  expect(destination).not.toBe(department)
  await proceed()
  await proceed()
  await proceed()
  await button('Save employee').click()
  await expect.poll(async()=>(await snapshot()).employees.find(worker=>worker.employeeId===fifth.employeeId)?.departmentId).toBe(destination)
  await page.goto(office)
  await roster(10)
  await clickRobot(fifth)
  await capture('transfer')
  await button('View employee').click()
  const foreign=(await page.request.get('/api/employee/snapshot'))
  const other:ExecutionSnapshot=await foreign.json()
  expect(other.companyId).not.toBe(company)
  const endpoint='/api/employee/employees/'+fifth.employeeId+'/remove'
  expect((await page.request.post(endpoint,{headers:{origin:baseURL!},data:{}})).status()).toBe(404)
  await button('Remove employee').click()
  await button('Confirm removal').click()
  await expect.poll(async()=>(await snapshot()).employees.length).toBe(9)
  await page.goto(office)
  await page.reload()
  const remaining=await roster(9)
  expect(remaining).toEqual(staff.filter(person=>person.employeeId!==fifth.employeeId))
  await expect(assign.locator('option[value="'+fifth.employeeId+'"]')).toHaveCount(0)
  await clickRobot(first)
  await capture('removed')
  expect(errors).toEqual([])
})
