import {test,expect} from '@playwright/test'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import type {ExecutionSnapshot} from '../../src/contracts/execution'
import fixture from '../../demo/mission-company.json' with {type:'json'}

test('routes an owner objective through five departments, verifies delivered bytes and reloads bilingual history',async({page,baseURL})=>{
  const prefix=baseURL+'/api/employee/'
  await page.request.get(prefix+'snapshot')
  const post=async(path:string,data:unknown,company?:string)=>{
    const res=await page.request.post(prefix+path,{headers:{origin:baseURL!,...(company?{'X-Vision-Company':company}:{})},data})
    expect(res.ok(),await res.text()).toBe(true)
    return res.json()
  }
  const {id}=await post('companies',fixture.company)
  const snapshot=async():Promise<ExecutionSnapshot>=>(await page.request.get(prefix+'snapshot',{headers:{'X-Vision-Company':id}})).json()
  for(const {maxCostMicrousd,...person} of fixture.employees){
    await post('configure',{...person,runtimeAdapter:'groq-chat-completions',model:null,executionBudget:{maxCostMicrousd},
      approvalPolicies:person.name==='Pixel'?['media-production.render-design']:[],skillRefs:[],knowledgeScope:[],connectedAccountRefs:[]},id)
  }
  await page.addInitScript(({id,layout})=>{
    localStorage.setItem('vision.workforce.company',id)
    localStorage.setItem('vision.company-studio.layout.'+id,JSON.stringify(layout))
  },{id,layout:fixture.layout})
  await page.goto('/#company')
  const shot=(key:string)=>page.screenshot({path:'.vision-local/phase6/verified-'+key+'.png'})
  const btn=(name:string)=>page.getByRole('button',{name,exact:true})
  const form=page.locator('.os-composer')
  const objective=form.getByLabel('Objective',{exact:true})
  await expect(form.getByLabel('Assign to')).toHaveValue('')
  for(const [request,reason] of [['Research the web and send an email','Unsupported action'],['Use Google Drive','Connections'],['Calculate a cost','JOD']]){
    await objective.fill(request)
    await btn('Plan mission').click()
    await expect(form.getByRole('alert')).toContainText(reason)
  }
  expect((await snapshot()).tasks).toEqual([])
  await objective.fill('Research company facts, calculate 7 kits at 1.875 JOD plus 4.250 JOD, create a content calendar 2026-12-28, a poster and a PDF report for "Sora"')
  await btn('Plan mission').click()
  await expect(form.locator('.os-steps li')).toHaveCount(5)
  await shot('plan')
  await btn('Run mission').click()
  await expect(btn('Approve exact action')).toBeVisible({timeout:15000})
  const running=await snapshot()
  const root=running.tasks.find(t=>!t.parentTaskId)!
  expect(root.childTaskIds).toHaveLength(4)
  expect(running.tasks.find(t=>t.approval)?.artifacts).toEqual([])
  await btn('Network').click()
  await expect(page.locator('.network-handoff')).toHaveCount(4)
  await page.getByLabel('Filter departments').selectOption('juniper-finance')
  await expect(page.locator('.network-worker')).toHaveCount(1)
  await page.getByLabel('Filter departments').selectOption('')
  await btn('العربية').click()
  await expect(page.locator('html')).toHaveAttribute('dir','rtl')
  await shot('arabic-network')
  await btn('English').click()
  await btn('Approve exact action').click()
  await expect(page.locator('.os-file')).toHaveCount(3,{timeout:15000})
  const state=await snapshot()
  const finished=state.tasks.find(t=>t.taskId===root.taskId)!
  expect(finished.status).toBe('completed')
  expect(finished.result).toContain('17.375 JOD')
  expect(state.tasks.flatMap(t=>t.receipts)).toHaveLength(11)
  expect(state.tasks.every(t=>t.usage.requests===0)).toBe(true)
  await page.goto('/#tasks/'+finished.taskId)
  await page.reload()
  await expect(page.locator('.os-steps li[data-done=true]')).toHaveCount(5)
  await shot('delivery')
  for(const artifact of state.tasks.flatMap(t=>t.artifacts)){
    const row=page.locator('.os-file').filter({hasText:artifact.name})
    await row.locator('summary').click()
    await expect(row).toContainText('Verified bytes')
    const [download]=await Promise.all([page.waitForEvent('download'),row.locator('a').click()])
    const bytes=await readFile(await download.path())
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(artifact.digest)
    if(artifact.name.endsWith('.csv'))expect(bytes.toString()).toContain('17.375 JOD')
    if(artifact.mediaType==='application/pdf')await expect(row.locator('iframe')).toBeVisible()
    await row.locator('summary').click()
  }
})

test('reviews a rule-based team proposal without creating employees or silently granting access',async({page})=>{
  await page.goto('/')
  const btn=(name:string)=>page.getByRole('button',{name,exact:true})
  await btn('Create my company').click()
  await page.getByLabel('Company name').fill('Petra Software')
  await page.locator('[name=description]').fill('We develop software for schools.')
  const roles=page.locator('.setup-role')
  await expect(roles).toHaveCount(3)
  await roles.last().getByRole('button').click()
  await expect(roles).toHaveCount(2)
  await page.getByLabel('Add a role').selectOption('finance.pricing-analyst')
  await roles.last().locator('summary').click()
  await roles.last().getByLabel('Analyze pricing margins').uncheck()
  await btn('Create company').click()
  await expect(page.locator('.market-list button')).toHaveCount(72)
  await page.locator('.setup-return').click()
  await page.reload()
  await expect(page.locator('.setup-review-row')).toHaveCount(3)
  await expect(page.locator('.setup-review')).toContainText('0 hired employees')
  await page.locator('.setup-review-row a').last().click()
  await page.getByLabel('Employee name').fill('Tala')
  await btn('Continue').click()
  await expect(page.locator('.wf-ability-grid input:checked')).toHaveCount(0)
  await page.getByRole('button',{name:/Add abilities suggested/}).click()
  await expect(page.getByLabel('Analyze pricing margins')).not.toBeChecked()
})
