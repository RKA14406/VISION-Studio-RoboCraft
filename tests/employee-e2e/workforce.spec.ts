import { expect,test } from '@playwright/test'
import { preview } from 'vite'
import type { AddressInfo } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import { executionHTTP } from '../../server/http'
import type { ModelAdapter } from '../../server/model'

test('takes a new company from onboarding to exact approval and an isolated report download',async({page,browser},info)=>{
  const model='openai/gpt-oss-120b'
  const adapter:ModelAdapter={async turn(input,_employee,signal){
    const base={carry:[],inputTokens:20,outputTokens:10,elapsedMs:1}
    const objective=(input[0] as {content:string}).content
    if(objective.startsWith('Controlled failure'))throw Error('Controlled worker failure')
    if(objective.startsWith('Controlled cancellation')){
      await wait(30000,undefined,{signal})
      return {...base,summary:null,calls:[]}
    }
    if(!input.some(item=>typeof item==='object'&&item&&Object.hasOwn(item,'call_id')))
      return {...base,summary:null,calls:[{operation:'documents-productivity.draft-document',id:'report',
        args:{title:'Store handover',body:'Check quantities before dispatch.'}}]}
    return {...base,summary:JSON.stringify({status:'completed',summary:'Report created.',requiredOutputs:['report']}),calls:[]}
  }}
  const api=executionHTTP({database:':memory:',adapter,
    settings:{model,key:'controlled-fixture',runtimeAdapter:'groq-chat-completions',capMicrousd:250000,
      pricing:{inputMicrousdPerMillion:330000,outputMicrousdPerMillion:710000}},
    availability:{model:{id:model,status:'available',runtimeAdapter:'groq-chat-completions'},maxTaskMicrousd:250000,media:false}})
  const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:0,strictPort:true},
    plugins:[{name:'workforce-browser-fixture',configurePreviewServer(instance){instance.middlewares.use(api.handle)}}]})
  const root='http://127.0.0.1:'+(server.httpServer.address() as AddressInfo).port
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const outsider=await browser.newContext()
  try {
    await page.setViewportSize({width:1280,height:720})
    await page.goto(root)
    await expect(button('Create my company')).toBeVisible()
    await button('Create my company').click()
    await page.getByRole('textbox',{name:'Company name'}).fill('Cedar QA')
    await button('Create company').click()
    await page.getByRole('textbox',{name:'Employee name'}).fill('Maya')
    await expect(button('Continue')).toBeInViewport({ratio:1})
    await page.screenshot({path:info.outputPath('hire-at-1280.png')})
    await button('Continue').click()
    await button('Add abilities suggested for Business assistant').click()
    await button('Continue').click()
    await page.getByRole('group',{name:'Ask me first'}).getByLabel('Create text reports',{exact:true}).check()
    await button('Continue').click()
    await button('Confirm and hire').click()
    await expect(page.getByRole('heading',{name:'Maya'})).toBeVisible()
    await button('Assign task').click()
    await page.getByRole('textbox',{name:'What would you like done?'}).fill('Create a downloadable text report about store handover.')
    await button('Assign task').click()
    await expect(page.getByRole('heading',{name:'Task details'})).toBeVisible()
    await expect(button('Approve exact action')).toBeVisible()
    await expect(page.getByRole('link',{name:'Download campaign-report.txt'})).toHaveCount(0)
    const selection=await page.evaluate(()=>localStorage.getItem('vision.workforce.company')!)
    const forbidden=await outsider.request.get(root+'/api/employee/snapshot',{headers:{'X-Vision-Company':selection}})
    expect(forbidden.status()).toBe(404)
    const taskId=new URL(page.url()).hash.split('/').at(-1)
    const bad=await page.request.post(root+'/api/employee/tasks/'+taskId+'/approval',{
      headers:{origin:root,'X-Vision-Company':selection},data:{digest:'f'.repeat(64),approved:true}})
    expect(bad.status()).toBe(409)
    await page.getByRole('navigation',{name:'Company navigation'}).getByRole('link',{name:/Approvals/}).click()
    await page.screenshot({path:info.outputPath('approval.png')})
    await button('Approve exact action').click()
    await expect(page.getByText("You're up to date")).toBeVisible()
    await page.goto(root+'/#tasks/'+taskId)
    const artifact=page.getByRole('link',{name:'Download campaign-report.txt'})
    await expect(artifact).toBeVisible()
    const download=await page.request.get(new URL((await artifact.getAttribute('href'))!,root).href)
    expect(await download.text()).toContain('Check quantities before dispatch.')
    const forbiddenArtifact=await outsider.request.get(new URL((await artifact.getAttribute('href'))!,root).href)
    expect([401,404]).toContain(forbiddenArtifact.status())
    await page.reload()
    await expect(artifact).toBeVisible()
    await expect(page.getByRole('heading',{name:'Task details'})).toBeVisible()
    async function submitNext(prompt:string) {
      await page.getByRole('navigation',{name:'Company navigation'}).getByRole('link',{name:'Tasks',exact:true}).click()
      await button('New task').click()
      await page.getByRole('textbox',{name:'What would you like done?'}).fill(prompt)
      await button('Assign task').click()
      await expect(page.getByRole('heading',{name:'Task details'})).toBeVisible()
    }
    await submitNext('Controlled failure: prepare a response.')
    await expect(page.getByText('Failed',{exact:true})).toBeVisible()
    await submitNext('Controlled cancellation: prepare a response.')
    await button('Cancel task').click()
    await button('Confirm cancellation').click()
    await expect(page.getByText('Cancelled',{exact:true})).toBeVisible()
    await page.getByRole('link',{name:'Explore demo',exact:true}).click()
    await expect(page.getByText('Demo company · simulated work',{exact:true})).toBeVisible()
    await button('Exit demo company').click()
    await expect(page.getByRole('heading',{name:'Cedar QA',exact:true})).toBeVisible()
    await expect(page.getByRole('button',{name:/1 Enabled employees/})).toBeVisible()
  } finally {
    await outsider.close()
    await new Promise<void>(resolve=>server.httpServer.close(()=>resolve()))
    api.service.shutdown()
    api.store.close()
  }
})
