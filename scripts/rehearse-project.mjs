// Only run on the isolated rehearsal service. Never drives the operator window.
import {randomUUID,createHash} from 'node:crypto'
import {mkdir,writeFile} from 'node:fs/promises'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {company,profiles} from './madar.mjs'
import {requestExample} from '../src/contracts/project.ts'
const root='http://127.0.0.1:5194',prefix=root+'/api/employee/'
const output=process.argv[2]||'.vision-local/trial-'+Date.now()
await mkdir(output,{recursive:true})
let cookie='',id=''
async function call(path,data,expect){
 const r=await fetch(prefix+path,{headers:{origin:root,cookie,...id?{'X-Vision-Company':id}:{},'Content-Type':'application/json'},method:data?'POST':'GET',body:data?JSON.stringify(data):undefined})
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 if(expect){assert.equal(r.status,expect,path);return}
 if(!r.ok)throw Error(path+': '+r.status+' '+await r.text())
 if(path.startsWith('artifacts/'))return Buffer.from(await r.arrayBuffer())
 return r.json()
}
const meta=await call('snapshot')
id=(await call('companies',company)).id
for(const p of profiles(meta.projectModel))await call('configure',p)
let req={requestId:randomUUID(),goal:requestExample.replace('1500',process.argv[3]||'1500')}
const {taskId}=await call('projects',req)
assert.equal((await call('projects',req)).taskId,taskId)
let last='',removed=false
for(let k=0;k<1200;k++){
 const s=await call('snapshot'),t=s.tasks.find(x=>x.taskId===taskId),p=t.project
 if(p.stage!==last){
   console.log(new Date().toISOString().slice(11,19),p.stage,p.total||'',p.error||'')
   last=p.stage
   await writeFile(output+'/tasks.json',JSON.stringify(s.tasks,null,2))
 }
 if(t.status==='failed'){console.log(s.tasks.map(x=>x.events.at(-1).summary));throw Error(t.error)}
 if(t.status==='completed'||t.status==='cancelled'){
   if(process.argv[4]==='decline'){assert.equal(t.status,'cancelled');assert(!p.receipt);break}
   assert(p.receipt&&p.receipt.count===t.artifacts.length&&p.total<=p.brief.budget)
   assert(removed&&p.previous.total>p.total)
   for(const f of t.artifacts){
     const bytes=await call('artifacts/'+f.artifactId+'?company='+id)
     assert.equal(createHash('sha256').update(bytes).digest('hex'),f.digest)
     await writeFile(output+'/'+f.name,bytes)
   }
   const owner=cookie;cookie='';const selection=id;id='';await call('snapshot');id=selection
   await call('artifacts/'+t.artifacts[0].artifactId,null,404);cookie=owner
   console.log('PASS · isolated SMTP receipt, pricing revision, duplicate request, stale approval, downloads, owner isolation');break
 }
 if(p.review){
   const path='projects/'+taskId+'/decision'
   const action=process.argv[4]==='decline'&&p.stage==='delivery'?'decline':p.stage==='scope'&&!removed?'remove':'accept'
   if(action==='remove')removed=true
   const data={reference:p.review.digest,action}
   await call(path,{...data,reference:'a'.repeat(64)},409)
   await call(path,data)
   await call(path,data,409)
 }
 if(k===1199)throw Error('Timeout')
 await sleep(500)
}
