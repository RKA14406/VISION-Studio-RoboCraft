import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createServer} from 'vite'
const app=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true},appType:'custom'})
try {
  const {constraints,price,schedule}=await app.ssrLoadModule('/server/projectModel.ts')
  const {requestExample}=await app.ssrLoadModule('/src/contracts/project.ts')
  const rows=JSON.parse(await readFile(new URL('../demo/services.json',import.meta.url),'utf8')).map(([code,name,fils,detail])=>({code,name,fils,detail}))
  const original=constraints(requestExample)
  assert.equal(original.days,14)
  assert.equal(original.budget,1500000)
  assert.equal(constraints(requestExample.replace('1500','١٬٥٠٠')).budget,1500000)
  assert.equal(price(original,rows,'photo').total,1380000)
  assert.equal(price(original,rows,'none').total,1200000)
  assert.equal(price({...original,budget:1379999},rows,'photo').total,1200000)
  assert.throws(()=>price({...original,budget:1199999},rows,'none'))
  const noCampaign=constraints('متجر بدون حملة بميزانية ٩٠٠ دينار خلال ١٢ يوم')
  assert.equal(noCampaign.campaign,false)
  assert.equal(price(noCampaign,rows,'none').total,890000)
  for(const invalid of [requestExample+' و 500 دينار','متجر 1300 دينار خلال 7 أيام','متجر خلال أسبوعين','متجر 2000 دينار 46 يوم'])assert.throws(()=>constraints(invalid))
  for(let d=10;d<=45;d++){
    const stages=schedule(d,'platform','acceptance','constraint').stages
    const days=stages.flatMap(s=>Array.from({length:s.to-s.from+1},(_,i)=>s.from+i))
    assert.ok(stages.every(s=>s.to>=s.from))
    assert.deepEqual(days,Array.from({length:d},(_,i)=>i+1))
  }
  console.log('PASS · Arabic numerals, budgets, service exclusion, optional cost boundary, invalid briefs, all 36 supported schedule lengths')
} finally {await app.close()}

