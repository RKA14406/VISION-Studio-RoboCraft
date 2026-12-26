import {expect,test} from '@playwright/test'
import {auditMission} from '../../scripts/audit-ai-mission.ts'
import {preview} from 'vite'
import type {AddressInfo} from 'node:net'
import {executionHTTP} from '../../server/http'
import {groqAdapter,type ModelSettings} from '../../server/model'
import {readFile} from 'node:fs/promises'
import type {ExecutionSnapshot} from '../../src/contracts/execution'

test('Company AI previews Atlas without inference, preserves both provider failures and never silently runs rules',async({page})=>{
  const fixture=JSON.parse(await readFile('demo/ai-company.json','utf8'))
  const settings:ModelSettings={key:'isolated-failure-test',model:'controlled-failure',runtimeAdapter:'groq-chat-completions',
    capMicrousd:250000,pricing:{inputMicrousdPerMillion:330000,outputMicrousdPerMillion:710000}}
  const requests:string[][]=[]
  const api=executionHTTP({database:':memory:',settings,adapter:groqAdapter(settings,async(_url,init)=>{
    const body=JSON.parse(String(init?.body))
    requests.push(body.tools.map((item:{function:{name:string}})=>item.function.name))
    return new Response(null,{status:503})
  }),availability:{media:false,maxTaskMicrousd:250000,model:{status:'available',id:settings.model,runtimeAdapter:settings.runtimeAdapter}}})
  const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:0,strictPort:true},
    plugins:[{name:'qualification-failure',configurePreviewServer(s){s.middlewares.use(api.handle)}}]})
  const root='http://127.0.0.1:'+(server.httpServer.address() as AddressInfo).port
  const endpoint=root+'/api/employee/'
  try{
    await page.request.get(endpoint+'snapshot')
    const name='Controlled interruption · Atlas'
    const response=await page.request.post(endpoint+'companies',{headers:{origin:root},data:{...fixture.company,name}})
    expect(response.ok()).toBe(true)
    const {id}=await response.json()
    const headers={origin:root,'X-Vision-Company':id}
    const snapshot=async():Promise<ExecutionSnapshot>=>(await page.request.get(endpoint+'snapshot',{headers})).json()
    for(const {maxCostMicrousd,...profile} of fixture.employees){
      const worker=await page.request.post(endpoint+'configure',{headers,data:{...profile,runtimeAdapter:settings.runtimeAdapter,
        model:settings.model,skillRefs:[],knowledgeScope:[],approvalPolicies:[],connectedAccountRefs:[],executionBudget:{maxCostMicrousd}}})
      expect(worker.ok(),await worker.text()).toBe(true)
    }
    await page.addInitScript(({id,layout})=>{
      localStorage.setItem('vision.workforce.company',id)
      localStorage.setItem('vision.company-studio.layout.'+id,JSON.stringify(layout))
    },{id,layout:{...fixture.layout,companyName:name}})
    const prompts=["Discover coworkers and delegate to two different specialists. Read company records for the pilot. Calculate budget variance by category using those figures. Inspect GitHub RKA14406/VISION-Studio-RoboCraft with my approval. Use the receipts to create a PDF report with the total overrun, escalation decision and verified default branch.","Work with a colleague. Before tomorrow's opening, which of these messages needs the duty manager first? Prepare a handover sheet for \"A duplicate charge\", \"My delivery is late\", and \"I suspect login fraud\"."]
    for(const [index,objective] of prompts.entries()){
      await page.goto(root+'/#company')
      await page.reload()
      const form=page.locator('.os-composer')
      await form.getByLabel('Assign to').selectOption('')
      await form.getByRole('checkbox',{name:/Use configured AI/}).check()
      await form.getByLabel('Objective').fill(objective)
      await form.getByRole('button',{name:'Plan mission'}).click()
      await expect(form.locator('.os-plan')).toContainText('Atlas · controlled-failure')
      await expect(form.locator('.os-plan')).toContainText('18 requests')
      expect(requests).toHaveLength(index)
      if(index===0)await page.screenshot({path:'.vision-local/qualification/controlled-preview.png'})
      await form.getByRole('button',{name:'Run mission'}).click()
      await expect.poll(async()=>(await snapshot()).tasks.filter(t=>t.status==='failed').length).toBe(index+1)
      const task=(await snapshot()).tasks.find(t=>t.label===objective)!
      const audit=await auditMission(page.request,root,id,task.taskId)
      expect(audit.total.requests).toBe(1)
      expect(audit.tasks[0].providerReceipts).toEqual([])
      expect(task.error).toContain('503')
      expect(task.mode).toBe('model')
      expect(task.receipts).toHaveLength(0)
      expect(task.usage.unconfirmedMicrousd).toBeGreaterThan(0)
      expect(requests[index]).toContain('pdf_report')
      expect(requests[index].includes('inspect_public_repo')).toBe(index===0)
    }
    expect(requests).toHaveLength(2)
  } finally {
    api.service.shutdown()
    await page.close()
    await new Promise<void>(resolve=>server.httpServer.close(()=>resolve()))
    api.store.close()
  }
})
