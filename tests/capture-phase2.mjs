import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.argv[2] ?? 'http://127.0.0.1:4173'
const output = process.argv[3] ?? 'test-results/phase2'
const quick = process.argv.includes('--quick')
const args = process.platform === 'win32'
  ? ['--enable-gpu','--ignore-gpu-blocklist','--force-high-performance-gpu','--use-angle=d3d11']
  : []
const browser = await chromium.launch({channel:'chromium',args})
await mkdir(output,{recursive:true})
try {
  const page = await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  page.on('requestfailed',request=>errors.push(request.url()+': '+request.failure()?.errorText))
  await page.goto(base+'/?benchmark=1')
  await page.waitForFunction(()=>window.studioBenchmark?.sample().triangles>100)
  const results=[]
  for(const [name,next] of [
    ['initial',[]],
    ['three-departments',[['west','Business & Strategy'],['north-east','Growth & Marketing']]],
    ['six-departments',[['north-west','Finance'],['south-west','Customer Support'],['south-east','Custom Department']]],
  ]) {
    for(const [slot,template] of next) {
      await page.getByRole('button',{name:'Build preview',exact:true}).click()
      await page.getByRole('combobox',{name:'Hub connection'}).selectOption(slot)
      await page.getByRole('button',{name:template,exact:true}).click()
      await page.getByRole('button',{name:'Confirm build'}).click()
    }
    await page.getByRole('button',{name:'Reset camera',exact:true}).click()
    await page.mouse.move(1,1)
    await page.waitForTimeout(quick?1100:2300)
    if(!quick) {
      await page.evaluate(()=>window.studioBenchmark.clear())
      await page.waitForTimeout(10000)
      const {frames,position,points,...stats}=await page.evaluate(()=>window.studioBenchmark.sample())
      const sorted=frames.toSorted((a,b)=>a-b)
      results.push({name,...stats,frames:frames.length,averageFps:1000*frames.length/frames.reduce((sum,ms)=>sum+ms,0),
        medianMs:sorted[Math.floor(sorted.length/2)],p95Ms:sorted[Math.floor(sorted.length*.95)]})
    }
    await page.screenshot({path:join(output,name+'.png')})
  }
  if(!quick) {
    await page.getByRole('button',{name:'Edit department',exact:true}).click()
    await page.getByRole('button',{name:'Remove room',exact:true}).click()
    await page.getByRole('button',{name:'Confirm removal',exact:true}).click()
    await page.waitForTimeout(900)
    const {geometries,textures}=await page.evaluate(()=>window.studioBenchmark.sample())
    await writeFile(join(output,'performance.json'),JSON.stringify({browser:browser.version(),viewport:[1920,1080],quality:'high',results,afterOneRemoval:{geometries,textures},errors},null,2)+'\n')
  }
  if(errors.length)throw Error(errors.join('\n'))
  console.log(results)
} finally {
  await browser.close()
}
