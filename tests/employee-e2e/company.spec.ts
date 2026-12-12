import { expect,test } from '@playwright/test'
import { preview } from 'vite'
import type { AddressInfo } from 'node:net'
import { executionHTTP } from '../../server/http'
import type { ModelAdapter } from '../../server/model'

test('renders persisted parent and child execution in Studio with a controlled model transport',async({page},info)=>{
  const model='openai/gpt-oss-120b'
  let receiver=''
  const adapter:ModelAdapter={async turn(input,employee){
    const base={carry:[],inputTokens:20,outputTokens:10,elapsedMs:1}
    if(employee.name==='Budget reviewer') {
      if(input.length===1) {
        await new Promise(resolve=>setTimeout(resolve,1600))
        return {...base,summary:null,calls:[{id:'calculate',operation:'data-bi.calculate-metric',
          args:{unitCostMinor:2500,quantity:2,fixedCostMinor:0}}]}
      }
      if(!JSON.stringify(input).includes('5000 fils'))throw new Error('Calculator receipt absent')
      return {...base,summary:'Verified 5.000 JOD',calls:[]}
    }
    if(input.length===1)return {...base,summary:null,calls:[{id:'delegate',operation:'company.delegate-task',
      args:{employeeId:receiver,objective:'Check the cost of two draft posters'}}]}
    if(!JSON.stringify(input).includes('Verified 5.000 JOD'))throw new Error('Subtask receipt absent')
    return {...base,summary:'Budget reviewed: 5.000 JOD',calls:[]}
  }}
  const api=executionHTTP({database:':memory:',settings:{key:'browser-controlled-key',model,capMicrousd:250000,
    pricing:{inputMicrousdPerMillion:330000,outputMicrousdPerMillion:710000},runtimeAdapter:'groq-chat-completions'},adapter,
    availability:{model:{id:model,status:'available',runtimeAdapter:'groq-chat-completions'},maxTaskMicrousd:250000,media:false}})
  const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:0,strictPort:true},
    plugins:[{name:'controlled-company-fixture',configurePreviewServer(instance){instance.middlewares.use(api.handle)}}]})
  const root='http://127.0.0.1:'+(server.httpServer.address() as AddressInfo).port
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  try {
    await page.goto(root+'/?classic=1&benchmark=1')
    await page.getByRole('button',{name:'Pause simulation'}).click()
    await page.getByRole('navigation',{name:'Ground floor rooms'}).getByRole('button',{name:'Build at West connection',exact:true}).click()
    await page.getByRole('button',{name:'Finance',exact:true}).click()
    await page.getByRole('button',{name:'Confirm build'}).click()
    await page.getByRole('button',{name:'Operations',exact:true}).click()
    await page.getByRole('button',{name:'Employees',exact:true}).click()
    const panel=page.getByRole('region',{name:'Employee execution'})
    await panel.getByText('Google Workspace connection',{exact:true}).click()
    await expect(panel.getByText(/Set up a dedicated account/)).toBeVisible()
    const grants=panel.getByRole('group',{name:'Granted capabilities'})
    await panel.getByLabel('Assigned department').selectOption({label:'Finance'})
    await panel.getByLabel('Employee name').fill('Budget reviewer')
    await grants.getByLabel('Calculate campaign cost',{exact:true}).check()
    await panel.getByLabel('Accept delegated subtasks').check()
    await panel.getByLabel('Task model budget (USD)').fill('0.04')
    await panel.getByRole('button',{name:'Save employee',exact:true}).click()
    await expect(panel.getByRole('heading',{name:'Assign task to Budget reviewer'})).toBeVisible()
    const record=await page.evaluate(()=>fetch('/api/employee/snapshot').then(result=>result.json()))
    const childEmployee=record.employees.find((item:{name:string})=>item.name==='Budget reviewer')
    receiver=childEmployee.employeeId
    await panel.getByLabel('Assigned department').selectOption({label:'Engineering'})
    await panel.getByLabel('Employee name').fill('Campaign coordinator')
    await grants.getByLabel('Delegate a subtask',{exact:true}).check()
    await panel.getByLabel('Task model budget (USD)').fill('0.12')
    await panel.getByRole('button',{name:'Save employee',exact:true}).click()
    await expect(panel.getByRole('heading',{name:'Assign task to Campaign coordinator'})).toBeVisible()
    await panel.getByLabel('Execution mode').selectOption('model')
    await panel.locator('.employee-task-form textarea').fill('Check the poster budget with Finance.')
    await panel.getByRole('button',{name:'Submit task',exact:true}).click()
    await page.waitForFunction(id=>window.studioBenchmark?.sample().agents.some(agent=>agent.id===id&&agent.activity==='thinking'),childEmployee.robotId)
    const history=panel.getByRole('region',{name:'Execution history'})
    const parent=history.locator('details.task-card').filter({hasText:'Check the poster budget with Finance.'})
    const summary=parent.locator('summary').first()
    await expect(summary).toContainText('completed')
    if(!await parent.evaluate((card:HTMLDetailsElement)=>card.open))await summary.click()
    const subtask=parent.getByRole('link',{name:'Subtask 1',exact:true})
    await expect(subtask).toBeVisible()
    await expect(parent.getByText('Budget reviewed: 5.000 JOD',{exact:true})).toBeVisible()
    const child=history.locator((await subtask.getAttribute('href'))!)
    if(!await child.evaluate((card:HTMLDetailsElement)=>card.open))await child.locator('summary').first().click()
    await expect(child.getByRole('link',{name:'Parent task',exact:true})).toHaveAttribute('href','#'+await parent.getAttribute('id'))
    await history.scrollIntoViewIfNeeded()
    await page.screenshot({path:info.outputPath('company-controlled.png')})
    expect(errors).toEqual([])
  } finally {
    await new Promise<void>(resolve=>server.httpServer.close(()=>resolve()))
    api.service.shutdown()
    api.store.close()
  }
})
