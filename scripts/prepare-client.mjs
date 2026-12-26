import {chromium} from '@playwright/test'
import {company,profiles,layout} from './madar.mjs'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
export const url='http://127.0.0.1:5193/'
export async function prepare(page){
  await page.goto(url)
  const model=await page.evaluate(async()=> (await (await fetch('/api/employee/snapshot',{cache:'no-store'})).json()).projectModel)
  if(!model)throw Error('Launch the client projects server before preparing a company.')
  const compiler=await createServer({cacheDir:'.vision-local/setup-cache',optimizeDeps:{noDiscovery:true},root:fileURLToPath(new URL('..',import.meta.url)),configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom'})
  const {validateLayout}=await compiler.ssrLoadModule('/src/studio/layout.ts')
  const config={company,staff:profiles(model),layout:validateLayout(layout)}
  await compiler.close()
  await page.evaluate(async input=>{
    let id=localStorage.getItem('madar-company')
    async function call(path,body){
      const response=await fetch('/api/employee/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(id?{'X-Vision-Company':id}:{})},body:body?JSON.stringify(body):undefined})
      if(!response.ok)throw Error('Preparation failed: '+path+' '+response.status)
      return response.json()
    }
    if(!id){
      id=(await call('companies',input.company)).id
      localStorage.setItem('madar-company',id)
    }
    const existing=await call('snapshot')
    for(const employee of input.staff){
      if(![...existing.employees,...(existing.formerEmployees??[])].some(x=>x.robotId===employee.robotId))await call('configure',employee)
    }
    const key='vision.company-studio.layout.'+id
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(input.layout))
    localStorage.setItem('vision.workforce.company',id)
  },config)
  await page.goto(url+'#projects')
  await page.reload()
  await page.locator('.pr canvas').waitFor({timeout:14000})
}
if(process.argv[1]?.endsWith('prepare-client.mjs')){
  const ctx=await chromium.launchPersistentContext('.vision-local/clients',{headless:false,channel:'chromium',viewport:null,args:['--start-maximized']})
  await prepare(ctx.pages()[0]??await ctx.newPage())
  console.log('Ready. Open Client projects to run a new quote.')
}
