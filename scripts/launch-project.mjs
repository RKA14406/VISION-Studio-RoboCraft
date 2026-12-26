import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {resolve} from 'node:path'
import {once} from 'node:events'
import {createServer,preview} from 'vite'
import {createServer as httpServer} from 'node:http'
process.env.VISION_PROJECTS='1'
process.env.VISION_RATE_TOKEN=randomBytes(24).toString('hex')
const apiOnly=process.argv.includes('--test-api')
process.env.VISION_EXECUTION_DB=resolve('.vision-local/'+(apiOnly?'rehearsals':'client-projects')+'.sqlite')
process.env.VISION_AUTHORIZE_LIVE='NO'
for(const k of Object.keys(process.env))if(k.startsWith('VISION_GOOGLE_')||['OPENAI_API_KEY','GROQ_API_KEY','VISION_OPENAI_MODEL','VISION_GROQ_MODEL'].includes(k))delete process.env[k]
const tools=spawn('python',['-X','utf8','scripts/project-tools.py'],{windowsHide:true,stdio:['ignore','pipe','inherit'],
  env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,USERPROFILE:process.env.USERPROFILE,VISION_RATE_TOKEN:process.env.VISION_RATE_TOKEN}})
process.on('exit',()=>tools.kill())
tools.once('exit',()=>process.exit(1))
await once(tools.stdout,'data')
const port=apiOnly?5194:5193
if(apiOnly){
 const compiler=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom'})
 const {executionHTTP}=await compiler.ssrLoadModule('/server/http.ts')
 const api=executionHTTP()
 httpServer((req,res)=>api.handle(req,res,()=>{res.statusCode=404;res.end()})).listen(port,'127.0.0.1')
}else{
 await preview({mode:'employee',preview:{port,host:'127.0.0.1',strictPort:true}})
}
console.log('VISION · http://127.0.0.1:'+port)
