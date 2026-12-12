import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const [url='http://127.0.0.1:4173', output='test-results/phase-4', mode='review'] = process.argv.slice(2)
const performanceRun=mode==='performance'
const viewport=performanceRun?{width:1920,height:1080}:{width:1440,height:900}
const args=process.platform==='win32'?['--enable-gpu','--ignore-gpu-blocklist','--force-high-performance-gpu','--use-angle=d3d11']:[]
const browser=await chromium.launch({channel:'chromium',args})
await mkdir(output,{recursive:true})
const context=await browser.newContext({viewport,deviceScaleFactor:1,
  ...(mode==='record'?{recordVideo:{dir:output,size:viewport}}:{})})
const page=await context.newPage()
const errors=[], timings={}
page.on('pageerror',error=>errors.push(error.message))
page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
const button=name=>page.getByRole('button',{name,exact:true})
const sample=()=>page.evaluate(()=>window.studioBenchmark.sample())
const screenshot=name=>page.screenshot({path:join(output,name+'.png')})
const waitForActivity=(activity,count=1,timeout=90000)=>page.waitForFunction(
  ([label,min])=>window.studioBenchmark?.sample().agents.filter(agent=>agent.activity===label).length>=min,
  [activity,count],{polling:100,timeout})
const waitForAgent=(id,activity)=>page.waitForFunction(
  ([agentId,state])=>window.studioBenchmark.sample().agents.some(agent=>agent.id===agentId&&agent.activity===state),
  [id,activity],{polling:100,timeout:65000})
const click=async name=>button(name).click()
const wait=ms=>page.waitForTimeout(ms)
const start=Date.now()
function mark(name){timings[name]=(Date.now()-start)/1000}
async function capture(name){mark(name);await screenshot(name)}

async function measure(name,operation) {
  const samples=[]
  let running=true
  await page.evaluate(()=>window.studioBenchmark.clear())
  async function collect(){
    while(running){
      await wait(1000)
      const interval=await page.evaluate(()=>{
        const value=window.studioBenchmark.sample()
        window.studioBenchmark.clear()
        return {frames:value.frames,calls:value.calls,triangles:value.triangles,geometries:value.geometries,textures:value.textures,
          renderer:value.renderer,heap:performance.memory?.usedJSHeapSize??null,time:value.simulationTime}
      })
      samples.push(interval)
    }
  }
  const sampler=collect()
  try{await operation()}finally{running=false;await sampler}
  console.log(name+' completed ('+samples.length+' sample windows)')
  const intervals=samples.flatMap(item=>item.frames).sort((a,b)=>a-b)
  const percentile=ratio=>intervals[Math.floor(intervals.length*ratio)]
  return {
    name, frames:intervals.length,p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),
    calls:[Math.min(...samples.map(s=>s.calls)),Math.max(...samples.map(s=>s.calls))],
    triangles:[Math.min(...samples.map(s=>s.triangles)),Math.max(...samples.map(s=>s.triangles))],
    resources:samples.filter((_,i)=>i%60===0||i===samples.length-1).map(({geometries,textures,heap,time})=>({geometries,textures,heap,time})),
    renderer:samples[0].renderer,
  }
}
try {
  await page.goto(url+'/?benchmark=1')
  await waitForActivity('working')
  if(!performanceRun) {
    await wait(600)
    await capture('starter-observe')
    await click('Build')
    await click('Business & Strategy')
    await wait(700)
    await capture('build-preview')
  }
  if(mode!=='startup'){
    await click('Operations')
    await click('Load showcase company')
    await page.waitForFunction(()=>window.studioBenchmark.sample().agents.length===6)
    await wait(900)

    if(performanceRun){
      const results=[]
      results.push(await measure('six active robots',()=>wait(4000)))
      await waitForActivity('walking',2)
      results.push(await measure('simultaneous walking',()=>wait(3500)))
      await click('Reset simulation')
      const demoStart=Date.now()
      let demoSeconds
      results.push(await measure('complete demonstration',async()=>{
        await click('Start demonstration')
        await page.getByRole('region',{name:'Mock quotation'}).waitFor({timeout:110000})
        demoSeconds=(Date.now()-demoStart)/1000
      }))
      await click('Approve mock quotation')
      await click('Reset simulation')
      await click('Start demonstration')
      await waitForActivity('collaborating',2)
      results.push(await measure('hub collaboration',()=>wait(3000)))
      await click('Cancel demonstration')
      await click('Observe')
      results.push(await measure('frequent selection and camera transitions',async()=>{
        const names=['Engineering','Business & Strategy','Finance','Customer Support','Growth & Marketing','Custom Department']
        for(const name of [...names,...names]){
          await click('Select '+name)
          await click('Focus robot')
          await wait(380)
        }
        await click('Reset camera')
      }))
      const before=await sample()
      results.push(await measure('live room edits',async()=>{
        for(let i=0;i<5;i++){
          await click('Select Custom Department')
          await click('Edit department')
          await click('Remove room')
          await click('Confirm removal')
          await click('Undo')
        }
        await click('Reset camera')
        await wait(2500)
      }))
      const after=await sample()
      console.log('Starting the isolated ten-minute simulation')
      const sustainedStart=Date.now()
      results.push(await measure('ten-minute active company',()=>wait(600000)))
      const sustainedSeconds=(Date.now()-sustainedStart)/1000
      const last=await sample()
      await writeFile(join(output,'performance.json'),JSON.stringify({
        browser:browser.version(),viewport,demoSeconds,sustainedSeconds,results,
        resources:{before:[before.geometries,before.textures],after:[after.geometries,after.textures],end:[last.geometries,last.textures]},
        errors,
      },null,2)+'\n')
    }else{
      await capture('expanded-operations')
      await click('Observe')
      await click('Reset camera')
      await wait(650)
      await capture('expanded-observe')
      const pip=(await sample()).agents.find(agent=>agent.id==='robot-engineering')
      if(pip?.screen.length)await page.mouse.click(...pip.screen)
      await click('Select Engineering')
      await click('Focus robot')
      await wait(650)
      await capture('selected-robot')
      await click('Follow robot')
      await waitForAgent('robot-engineering','walking')
      await wait(1100)
      await capture('follow')
      await waitForAgent('robot-engineering','resting')
      await click('Select Central hub')
      await click('Focus room')
      await wait(620)
      await capture('resting')
      await wait(1600)
      await waitForAgent('robot-engineering','working')
      await capture('return-to-work')
      await click('Operations')
      await click('Reset camera')
      await click('Reset simulation')
      mark('demo-start')
      await click('Start demonstration')
      await page.locator('.scene-handoff:not([hidden])').waitFor({timeout:20000})
      await capture('task-handoff')
      await waitForActivity('collaborating',2)
      await page.getByRole('button',{name:/Review engineering feasibility/}).click()
      await wait(700)
      await capture('hub-collaboration')
      await page.getByRole('region',{name:'Mock quotation'}).waitFor({timeout:105000})
      await click('Prepare owner review')
      await wait(600)
      await capture('approval')
      await click('Approve mock quotation')
      await capture('approved')
      await click('Clean view')
      await click('Reset camera')
      await wait(650)
      await capture('clean-view')
      await click('Exit clean view')
      for(const variant of [{width:1920,height:1080},{width:1366,height:768},{width:390,height:844}]){
        await page.setViewportSize(variant)
        await click('Reset camera')
        await wait(650)
        await capture('operations-'+variant.width)
      }
      await writeFile(join(output,'review.json'),JSON.stringify({timings,errors},null,2)+'\n')
    }
  }
  if(errors.length)throw Error(errors.join('\n'))
}finally{
  const video=page.video()
  await context.close()
  if(video)await video.saveAs(join(output,'studio.webm'))
  await browser.close()
}
