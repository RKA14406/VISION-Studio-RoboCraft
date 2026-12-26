import {readFileSync} from 'node:fs'
import { spawnSync } from 'node:child_process'
import type { IncomingMessage,ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { ExecutionStorage } from './storage.ts'
import { ExecutionService } from './execution.ts'
import { readModelSettings } from './model.ts'
import { identifier,object,RequestError } from './validation.ts'
import type { ModelAdapter,ModelSettings } from './model.ts'
import type { Availability } from '../src/contracts/execution.ts'
import {ClientProjects} from './projects.ts'
import {projectEnabled,projectModel} from './projectModel.ts'
import { googleSettings,GoogleWorkspace } from './google.ts'

const prefix='/api/employee/'
const cookieName='vision_execution_owner'
function send(res:ServerResponse,status:number,value:unknown) {
  res.statusCode=status
  res.setHeader('Content-Type','application/json; charset=utf-8')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.end(JSON.stringify(value))
}
async function body(req:IncomingMessage) {
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))throw new RequestError('Expected JSON.',415)
  const chunks:Buffer[]=[]
  let length=0
  for await(const chunk of req) {
    length+=chunk.length
    if(length>16_000)throw new RequestError('Request exceeds size limit.',413)
    chunks.push(chunk)
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown}
  catch{throw new RequestError('Invalid JSON.')}
}
function mediaReady() {
  const env=Object.fromEntries(['PATH','Path','SystemRoot','WINDIR','PATHEXT'].flatMap(key=>process.env[key]===undefined?[]:[[key,process.env[key]]]))
  return [['python','--version'],['ffmpeg','-version']].every(([command,...args])=>
    spawnSync(command,args,{windowsHide:true,timeout:4000,stdio:'ignore',env}).status===0)
}
export function executionHTTP(options?:{database?:string;availability?:Availability;settings?:ModelSettings|null;adapter?:ModelAdapter}) {
  const {settings,availability}=readModelSettings(process.env)
  const store=new ExecutionStorage(options?.database??resolve(process.env.VISION_EXECUTION_DB??'.vision-local/execution.sqlite'))
  const google=googleSettings(process.env)
  const service=new ExecutionService(store,options?.availability??{...availability,media:mediaReady()},
    options?.settings===undefined?settings:options.settings,options?.adapter,google?new GoogleWorkspace(google,store):undefined)
  const projects=projectEnabled()?new ClientProjects(store):null
  function handle(req:IncomingMessage,res:ServerResponse,next:()=>void) {
    const raw=req.url??''
    if(!raw.startsWith(prefix))return next()
    void route(req,res,raw).catch(error=>{
      if(!res.headersSent)send(res,error instanceof RequestError?error.status:500,
        {error:error instanceof RequestError?error.message:'Execution service could not process the request.'})
      else res.end()
    })
  }
  async function route(req:IncomingMessage,res:ServerResponse,raw:string) {
    const host=req.headers.host??''
    if(!/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host)||
      !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress??''))
      throw new RequestError('Execution server is local-only.',403)
    if(req.headers['sec-fetch-site']&& !['same-origin','none'].includes(req.headers['sec-fetch-site']))
      throw new RequestError('Cross-site access denied.',403)
    if(req.method==='POST'&&req.headers.origin!=='http://'+host)
      throw new RequestError('Request origin does not match the local studio.',403)
    const url=new URL(raw,'http://'+host)
    const path=url.pathname.slice(prefix.length)
    const token=req.headers.cookie?.split(';').map(part=>part.trim()).find(part=>part.startsWith(cookieName+'='))?.slice(cookieName.length+1)
    let owner=store.owner(token)
    if(req.method==='GET'&&path==='snapshot') {
      if(!owner) {
        const session=store.createOwner()
        owner=session.companyId
        res.setHeader('Set-Cookie',`${cookieName}=${session.token}; HttpOnly; SameSite=Strict; Path=${prefix}; Max-Age=2592000`)
      }
    }
    if(!owner)throw new RequestError('Open your workspace to start a local owner session.',401)
    const selection=req.headers['x-vision-company']??(path.startsWith('artifacts/')?url.searchParams.get('company'):null)
    const company=selection==null?owner:identifier(selection)
    if(!store.permitsCompany(owner,company))throw new RequestError('Company is not available in this workspace.',404)
    if(req.method==='GET'&&path==='snapshot')return send(res,200,{...service.snapshot(company),
      ...(projects?{projectsEnabled:true,projectModel}:{}),homeCompanyId:owner,companies:store.companies(owner).map(({id,name})=>({id,name}))})
    if(projects&&req.method==='GET'&&path==='project-photo'){
      res.setHeader('Content-Type','image/png')
      return res.end(readFileSync('demo/tin.png'))
    }
    if(projects&&req.method==='POST'){
      if(path==='projects')return send(res,202,{taskId:projects.start(company,await body(req)).taskId})
      const ref=/^projects\/([a-f0-9-]+)\/decision$/.exec(path)
      if(ref){projects.decide(company,ref[1],await body(req));return send(res,202,{accepted:true})}
    }
    if(req.method==='POST'&&path==='companies')return send(res,201,service.createCompany(owner,await body(req)))
    if(req.method==='POST'&&path==='company-profile')return send(res,200,service.updateCompany(company,await body(req)))
    if(req.method==='POST'&&path==='configure')return send(res,200,service.createEmployee(company,await body(req)))
    if(req.method==='POST'&&path==='hire')return send(res,201,service.hireEmployee(company,await body(req)))
    const staff=/^employees\/([a-f0-9-]+)\/(edit|remove|transfer)$/.exec(path)
    if(req.method==='POST'&&staff){
      const id=identifier(staff[1])
      if(staff[2]==='edit')return send(res,200,service.updateEmployee(company,id,await body(req)))
      if(staff[2]==='transfer'){
        const {departmentId}=object(await body(req),['departmentId'])
        return send(res,200,service.transferEmployee(company,id,identifier(departmentId)))
      }
      object(await body(req),[])
      service.removeEmployee(company,id)
      return send(res,200,{removed:true})
    }
    if(req.method==='POST'&&path==='connections/google/revoke') {
      const {id}=object(await body(req),['id'])
      service.revokeGoogle(company,identifier(id))
      return send(res,200,{revoked:true})
    }
    if(req.method==='POST'&&path==='plan')return send(res,200,service.preview(company,await body(req)))
    if(req.method==='POST'&&path==='missions')return send(res,202,service.runMission(company,await body(req)))
    if(req.method==='POST'&&path==='tasks')return send(res,202,service.enqueue(company,await body(req)))
    const job=/^tasks\/([a-f0-9-]+)\/(cancel|approval|clarify)$/.exec(path)
    if(req.method==='POST'&&job) {
      const id=identifier(job[1])
      if(job[2]==='cancel')service.cancel(company,id)
      else if(job[2]==='clarify')service.clarify(company,id,await body(req))
      else {
        const decision=object(await body(req),['digest','approved'])
        if(typeof decision.digest!=='string'||!(/^[a-f0-9]{64}$/.test(decision.digest))||typeof decision.approved!=='boolean')
          throw new RequestError('Provide the exact approval reference.')
        service.decide(company,id,decision.digest,decision.approved)
      }
      return send(res,202,{accepted:true})
    }
    const artifact=/^artifacts\/([a-f0-9-]+)$/.exec(path)
    if(req.method==='GET'&&artifact) {
      const result=store.artifact(company,artifact[1])
      if(!result)throw new RequestError('Artifact not found.',404)
      res.setHeader('Content-Type',result.record.mediaType)
      res.setHeader('X-Content-Type-Options','nosniff')
      res.setHeader('Content-Disposition',`attachment; filename="${result.record.name}"`)
      res.setHeader('Cache-Control','no-store')
      return res.end(result.bytes)
    }
    throw new RequestError('Endpoint not found.',404)
  }
  return {handle,service,store}
}
