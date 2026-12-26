import { test, expect } from '@playwright/test'
import { prepareCompany, calculator, report } from './workspaceFixture'

// Real Chromium process with GPU canvas support disabled. Keep DOM, API, SQLite,
// localization, reporting and authorization on their standard application paths.
test.use({
  launchOptions:{args:['--disable-webgl','--disable-webgl2']},
  viewport:{width:1366,height:768},reducedMotion:'reduce',
})

test('runs approved local work without WebGL or model and preserves the locale',async({page,baseURL})=>{
  const {coordinator,reviewer,snapshot}=await prepareCompany(page,baseURL!,null)
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  const capture=(name:string)=>page.screenshot({path:'.vision-local/final-evidence/local-'+name+'.png',animations:'disabled'})
  const inspector=page.locator('.os-inspector')
  const composer=page.locator('.os-composer')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})

  await page.goto('/#company')
  expect(await page.evaluate(()=>document.createElement('canvas').getContext('webgl2')===null)).toBe(true)
  await expect(page.getByText('3D view unavailable').or(page.locator('.os-network')).first()).toBeVisible({timeout:15000})
  await inspector.getByRole('button',{name:/Finance reviewer/}).click()
  await expect(composer.getByLabel('Assign to')).toHaveValue(reviewer.employeeId)
  await expect(composer.getByRole('button',{name:'Assign task'})).toBeDisabled()
  await composer.getByLabel('Execution mode').selectOption(calculator)
  await composer.getByLabel('Unit price (JOD)').fill('3.125')
  await composer.getByLabel('Quantity').fill('8')
  await composer.getByLabel('Fixed cost (JOD)').fill('1.5')
  await capture('no-webgl')
  await button('Run tool').click()
  await expect(inspector).toContainText('26.500 JOD')
  const first=(await snapshot()).tasks[0]
  expect(first).toMatchObject({employeeId:reviewer.employeeId,status:'completed',mode:'local-tool',usage:{requests:0}})

  await button('العربية').click()
  const html=page.locator('html')
  await expect(html).toHaveAttribute('dir','rtl')
  await expect(html).toHaveAttribute('lang','ar')
  await page.reload()
  await expect(html).toHaveAttribute('dir','rtl')
  await expect(button('English')).toBeVisible()
  await expect(inspector).toContainText('مركز المهام')
  await composer.getByLabel('تكليف',{exact:true}).selectOption(coordinator.employeeId)
  await composer.getByLabel('طريقة التنفيذ').selectOption(report)
  await composer.getByLabel('العنوان',{exact:true}).fill('تكاليف التعبئة')
  await composer.getByLabel('نص التقرير').fill(first.result!)
  await button('تشغيل الأداة').click()
  await expect.poll(async()=>(await snapshot()).tasks.find(t=>t.employeeId===coordinator.employeeId)?.status).toBe('approval')
  await expect(inspector).toContainText('تكاليف التعبئة')
  await capture('arabic-approval')
  await button('English').click()
  await expect(html).toHaveAttribute('dir','ltr')
  await expect(button('Approve exact action')).toBeVisible()
  await button('Approve exact action').click()
  const link=inspector.getByRole('link',{name:'Download campaign-report.txt'})
  await expect(link).toBeVisible()
  const file=await page.request.get((await link.getAttribute('href'))!)
  expect(file.status()).toBe(200)
  expect(await file.text()).toBe('تكاليف التعبئة\n\n'+first.result+'\n')
  expect((await snapshot()).tasks.find(t=>t.employeeId===coordinator.employeeId)).toMatchObject({
    status:'completed',usage:{requests:0,estimatedMicrousd:0},decisions:[{approved:true}],
  })
  await inspector.getByText('Preview and verify').click()
  await expect(inspector.locator('.os-file pre')).toContainText(first.result!)
  await capture('offline-result')
  expect(errors).toEqual([])
})
