import {chromium} from '@playwright/test'
import {writeFile,mkdir} from 'node:fs/promises'
import {dirname} from 'node:path'

const [base='http://127.0.0.1:5181',out='test-results-employee/render-profile.json']=process.argv.slice(2)
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist',
  '--force-high-performance-gpu','--use-angle=d3d11']})
try {
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  await page.goto(base+'/?benchmark=1')
  await page.waitForFunction(()=>window.studioBenchmark?.sample().frames.length>20)
  await page.evaluate(()=>fetch('/api/employee/snapshot').then(res=>{
    if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))throw Error('Employee server required.')
  }))
  async function measure(label){
    await page.evaluate(()=>window.studioBenchmark.clear())
    await page.waitForTimeout(6000)
    const result=await page.evaluate(()=>window.studioBenchmark.sample())
    const times=result.frames.sort((a,b)=>a-b)
    const percentile=value=>Number(times[Math.ceil(times.length*value)-1].toFixed(2))
    return {label,frames:times.length,p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),
      calls:result.calls,geometries:result.geometries,textures:result.textures,renderer:result.renderer,dpr:result.dpr}
  }
  const idle=await measure('Starter studio with employee server idle')
  const task=await page.evaluate(async()=>{
    const request=async(path,value)=>{
      const response=await fetch('/api/employee/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)})
      if(!response.ok)throw Error('Fixture request rejected.')
      return response.json()
    }
    const id='documents-productivity.draft-document'
    const employee=await request('configure',{departmentId:'engineering',robotId:'robot-engineering',name:'Render profiler',
      role:'Media Producer',instructions:'Create reviewed local reports.',runtimeAdapter:'openai-responses',model:null,
      grantedCapabilities:[id],skillRefs:[],knowledgeScope:[],approvalPolicies:[id],executionBudget:{maxCostMicrousd:0}})
    return request('tasks',{employeeId:employee.employeeId,requestId:crypto.randomUUID(),mode:'local-tool',
      operationId:id,args:{title:'Profiling fixture',body:'Waiting for owner approval'}})
  })
  await page.getByRole('button',{name:'Operations',exact:true}).click()
  await page.getByRole('button',{name:'Employees',exact:true}).click()
  await page.getByRole('heading',{name:'Assign task to Render profiler'}).waitFor()
  await page.getByRole('button',{name:'Observe',exact:true}).click()
  await page.waitForFunction(()=>window.studioBenchmark.sample().agents.some(agent=>agent.id==='robot-engineering'&&agent.activity==='waiting'))
  const waiting=await measure('Projecting real local approval while idle animation runs')
  await page.evaluate(id=>fetch('/api/employee/tasks/'+id+'/cancel',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}),task.taskId)
  const report={environment:'Hardware-enabled headless Chromium browser frame intervals, 1920 × 1080, 6 seconds per sample',browser:browser.version(),samples:[idle,waiting]}
  await mkdir(dirname(out),{recursive:true})
  await writeFile(out,JSON.stringify(report,null,2)+'\n')
  console.log(JSON.stringify(report))
} finally {
  await browser.close()
}
