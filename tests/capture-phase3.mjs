import { chromium } from '@playwright/test'
import { mkdir,writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const base=process.argv[2]??'http://127.0.0.1:4173'
const output=process.argv[3]??'test-results/phase3'
const mode=process.argv[4]??'review'
const args=process.platform==='win32'?['--enable-gpu','--ignore-gpu-blocklist','--force-high-performance-gpu','--use-angle=d3d11']:[]
const browser=await chromium.launch({channel:'chromium',args})
await mkdir(output,{recursive:true})
const layout={version:2,companyName:'VISION Company',departments:[
  ['north-west','finance','Finance','#e8b86b','Tally','Finance analyst'],
  ['east','engineering','Engineering','#78acff','Pip','Build engineer'],
  ['west','strategy','Business & Strategy','#af86ec','Sage','Strategy analyst'],
  ['south-west','support','Customer Support','#78ca9b','Lumi','Support specialist'],
  ['north-east','marketing','Growth & Marketing','#ed829a','Pixel','Campaign designer'],
  ['south-east','custom','Custom Department','#8ebdc3','Mica','Department specialist'],
].map(([slot,templateId,name,accent,robotName,role])=>({slot,templateId,name,accent,id:templateId,robot:{id:'robot-'+templateId,name:robotName,role,activity:'auto'}}))}
const viewport=mode==='performance'?{width:1920,height:1080}:{width:1440,height:900}
const context=await browser.newContext({viewport,deviceScaleFactor:1,
  ...(mode==='review'?{recordVideo:{dir:output,size:viewport}}:{})})
const page=await context.newPage()
const errors=[], timings={}
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const sample=()=>page.evaluate(()=>window.studioBenchmark.sample())
const waitFor=(filter,count=1,timeout=75_000)=>page.waitForFunction(
  ([activity,n])=>window.studioBenchmark?.sample().agents.filter(a=>a.activity===activity).length>=n,[filter,count],{polling:120,timeout})
const clear=()=>page.evaluate(()=>window.studioBenchmark.clear())
const frameWindow=()=>page.evaluate(()=>{
  const result=window.studioBenchmark.sample()
  window.studioBenchmark.clear()
  return result
})
function summary(name,samples){
  const last=samples.at(-1)
  const f=samples.flatMap(sample=>sample.frames).toSorted((a,b)=>a-b)
  return {name,frames:f.length,p50Ms:f[Math.floor(f.length*.50)],p95Ms:f[Math.floor(f.length*.95)],
    calls:last.calls,triangles:last.triangles,geometries:last.geometries,textures:last.textures,renderer:last.renderer}
}
async function collect(operation){
  await clear()
  const windows=[]
  let pending=Promise.resolve()
  const timer=setInterval(()=>{
    pending=pending.then(async()=>windows.push(await frameWindow()))
  },1000)
  try{await operation()}finally{clearInterval(timer);await pending}
  windows.push(await frameWindow())
  return windows
}
async function metrics(name,wait){
  return summary(name,await collect(()=>page.waitForTimeout(wait)))
}
try{
  await page.addInitScript(layout=>localStorage.setItem('vision.company-studio.layout',JSON.stringify(layout)),layout)
  const started=Date.now()
  await page.goto(base+'/?benchmark=1')
  await page.waitForFunction(()=>window.studioBenchmark?.sample().agents.length===6)
  const panel=page.getByRole('button',{name:'Simulation controls',exact:true})
  await panel.click()
  await page.waitForTimeout(500)
  if(mode==='review'){
    await waitFor('walking',2)
    timings.walking=(Date.now()-started)/1000
    await page.screenshot({path:join(output,'walking.png')})
    await waitFor('resting')
    timings.resting=(Date.now()-started)/1000
    await page.getByRole('button',{name:'Select Central hub',exact:true}).click()
    await page.getByRole('button',{name:'Focus selected room',exact:true}).click()
    await page.waitForTimeout(850)
    await page.screenshot({path:join(output,'resting.png')})
    await page.waitForTimeout(2200)
    await page.getByRole('button',{name:'Reset camera',exact:true}).click()
    await page.getByRole('button',{name:'Reset simulation',exact:true}).click()
  }
  const results=[]
  if(mode==='performance')results.push(await metrics('six working robots',4000))
  if(mode==='performance'){
    await waitFor('walking',2)
    results.push(await metrics('simultaneous walking',3500))
    await page.getByRole('button',{name:'Reset simulation',exact:true}).click()
  }
  const demoStarted=Date.now()
  await page.getByRole('button',{name:'Start demonstration',exact:true}).click()
  const approval=()=>page.getByRole('region',{name:'Mock quotation'}).waitFor({timeout:105000})
  if(mode==='review'){
    await waitFor('collaborating',2)
    timings.collaboration=(Date.now()-started)/1000
    await page.getByRole('button',{name:'Select Central hub',exact:true}).click()
    await page.getByRole('button',{name:'Focus selected room',exact:true}).click()
    await page.waitForTimeout(760)
    await page.screenshot({path:join(output,'collaboration.png')})
    await approval()
  }else{
    const samples=await collect(approval)
    const meeting=samples.filter(s=>s.agents.filter(a=>a.activity==='collaborating').length>=2)
    results.push(summary('complete demonstration',samples))
    if(meeting.length)results.push(summary('hub collaboration',meeting))
  }
  const demoDurationSeconds=(Date.now()-demoStarted)/1000
  timings.approval=(Date.now()-started)/1000
  await page.getByRole('button',{name:'Reset camera',exact:true}).click()
  if(mode==='review')await page.screenshot({path:join(output,'approval.png')})
  await page.getByRole('button',{name:'Approve mock quotation',exact:true}).click()
  if(mode==='performance'){
    const before=await sample()
    for(let i=0;i<3;i++){
      await page.getByRole('button',{name:'Select Custom Department',exact:true}).click()
      await page.getByRole('button',{name:'Edit department',exact:true}).click()
      await page.getByRole('button',{name:'Remove room',exact:true}).click()
      await page.getByRole('button',{name:'Confirm removal',exact:true}).click()
      await page.getByRole('button',{name:'Build at Southeast connection',exact:true}).click()
      await page.getByRole('button',{name:'Custom Department',exact:true}).click()
      await page.getByRole('button',{name:'Confirm build',exact:true}).click()
    }
    await page.waitForTimeout(2000)
    const after=await sample()
    // The sustained sample runs while ambient work and resting continue.
    const sustained=await metrics('sustained active company',120000)
    const final=await sample()
    await writeFile(join(output,'performance.json'),JSON.stringify({browser:browser.version(),viewport,results,
      demoDurationSeconds,
      cycles:{before:[before.geometries,before.textures],after:[after.geometries,after.textures]},
      sustained,finalResources:[final.geometries,final.textures],errors},null,2)+'\n')
  }else await writeFile(join(output,'review.json'),JSON.stringify({timings,errors},null,2)+'\n')
  if(errors.length)throw Error(errors.join('\n'))
}finally{
  const video=page.video()
  await context.close()
  if(video)await video.saveAs(join(output,'simulation.webm'))
  await browser.close()
}
