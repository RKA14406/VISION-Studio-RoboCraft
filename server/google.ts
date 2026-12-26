import { createHash,randomUUID } from 'node:crypto'
import type { Artifact,GoogleConnection,RemoteFile } from '../src/contracts/execution.ts'
import { ExecutionStorage,hash } from './storage.ts'
import { RequestError } from './validation.ts'

const drive='https://www.googleapis.com/drive/v3'
const scopes=new Set(['https://www.googleapis.com/auth/drive.file','https://www.googleapis.com/auth/spreadsheets.readonly'])
const fields='id,name,mimeType,size,md5Checksum,sha256Checksum,parents,webViewLink,trashed,driveId,permissions(type)'
const resourceId=/^[a-zA-Z0-9_-]{1,160}$/
type RecordValue=Record<string,unknown>
type Audit=(step:string,status?:number,elapsedMs?:number)=>void
type StoredArtifact={record:Artifact;bytes:Uint8Array}

interface GoogleSettings {
  companyId:string
  connection:GoogleConnection
  clientId:string
  clientSecret:string
  refreshToken:string
}
export function googleSettings(env:NodeJS.ProcessEnv):GoogleSettings|null {
  const {VISION_GOOGLE_COMPANY_ID:companyId,VISION_GOOGLE_ACCOUNT:account,VISION_GOOGLE_SPREADSHEET_ID:spreadsheetId,
    VISION_GOOGLE_RANGE:range,VISION_GOOGLE_FOLDER_ID:folderId,VISION_GOOGLE_CLIENT_ID:clientId,
    VISION_GOOGLE_CLIENT_SECRET:clientSecret,VISION_GOOGLE_REFRESH_TOKEN:refreshToken}=env
  if(!companyId||!account||!spreadsheetId||!range||!folderId||!clientId||!clientSecret||!refreshToken)return null
  if(!resourceId.test(companyId)||!resourceId.test(spreadsheetId)||!resourceId.test(folderId)||
    !/^[^\s@]{1,80}@[^\s@]{1,140}$/.test(account)||!/^'?[\p{L}\p{N} _-]{1,45}'?![A-Z]{1,2}[1-9][0-9]{0,3}:[A-Z]{1,2}[1-9][0-9]{0,3}$/u.test(range)||
    clientId===clientSecret||[account,spreadsheetId,range,folderId].some(value=>[clientSecret,refreshToken].some(secret=>value.includes(secret))))
    return null
  const id='google-'+hash(JSON.stringify([companyId,clientId,account,spreadsheetId,range,folderId])).slice(0,24)
  return {companyId,connection:{id,account,spreadsheetId,range,folderId,revoked:false},clientId,clientSecret,refreshToken}
}

async function jsonBody(response:Response):Promise<RecordValue> {
  if(!response.body)throw new RequestError('Google returned no data.',502)
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let text='',size=0
  try {
    for(;;) {
      const {value,done}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>32000)throw new RequestError('Google response exceeded the size limit.',502)
      text+=decoder.decode(value,{stream:true})
    }
    const data=JSON.parse(text+decoder.decode())
    if(!data||typeof data!=='object'||Array.isArray(data))throw new Error()
    return data
  } catch(error) {
    if(error instanceof RequestError)throw error
    throw new RequestError('Google returned an invalid or interrupted response.',502)
  } finally {await reader.cancel().catch(()=>{})}
}

export class GoogleWorkspace {
  private access?:{value:string;expiresAt:number}
  constructor(private readonly settings:GoogleSettings,private readonly store:ExecutionStorage,private readonly fetcher:typeof fetch=fetch) {}

  connection(company:string) {
    if(company!==this.settings.companyId)return undefined
    const data=this.settings.connection
    return {...data,revoked:this.store.googleRevoked(company,data.id)}
  }
  revoke(company:string,id:string) {
    if(this.connection(company)?.id!==id)throw new RequestError('Unknown company connection.',404)
    this.store.revokeGoogle(company,id)
  }

  private async send(step:string,url:string,init:RequestInit,signal:AbortSignal,audit:Audit,lookup=false) {
    signal.throwIfAborted()
    if(this.connection(this.settings.companyId)?.revoked)throw new RequestError('Google connection was revoked.',403)
    audit(step)
    const start=performance.now()
    let response:Response
    try {
      response=await this.fetcher(url,{...init,signal:AbortSignal.any([signal,AbortSignal.timeout(12000)]),redirect:'error'})
    } catch {
      signal.throwIfAborted()
      throw new RequestError('Google request could not be confirmed. Review the execution history before retrying.',502)
    }
    audit(step,response.status,Math.round(performance.now()-start))
    if(response.ok)return jsonBody(response)
    await response.body?.cancel().catch(()=>{})
    if(lookup&&response.status===404)return null
    if(response.status===401)this.access=undefined
    if(response.status===401||response.status===403)throw new RequestError('Google authorization expired or resource access was denied.',403)
    if(response.status===429)throw new RequestError('Google rate limit reached. Retry the task later.',429)
    if(response.status===409)throw new RequestError('Drive already reserved that file ID. Retry to verify its current state.',409)
    throw new RequestError(step==='OAuth token exchange'?'Google OAuth could not refresh the connection. Reauthorize the test account.':'Google could not complete the authorized operation.',502)
  }

  private async authorization(signal:AbortSignal,audit:Audit) {
    if(!this.access||this.access.expiresAt<=Date.now()) {
      const {clientId,clientSecret,refreshToken}=this.settings
      const data=await this.send('OAuth token exchange','https://oauth2.googleapis.com/token',{
        method:'POST',body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,refresh_token:refreshToken,grant_type:'refresh_token'}),
      },signal,audit)
      if(typeof data?.access_token!=='string'||typeof data.expires_in!=='number'||data.expires_in<=30||
        (typeof data.scope==='string'&&data.scope.split(/\s+/).some(scope=>!scopes.has(scope))))
        throw new RequestError('Google OAuth token could not be validated.',502)
      this.access={value:data.access_token,expiresAt:Date.now()+(data.expires_in-30)*1000}
    }
    return {Authorization:'Bearer '+this.access.value}
  }

  async readRange(connection:GoogleConnection,signal:AbortSignal,audit:Audit) {
    const headers=await this.authorization(signal,audit)
    const data=await this.send('Google Sheets values.get',
      'https://sheets.googleapis.com/v4/spreadsheets/'+connection.spreadsheetId+'/values/'+encodeURIComponent(connection.range)+'?valueRenderOption=UNFORMATTED_VALUE',
      {headers},signal,audit)
    if(data?.values!==undefined&&(!Array.isArray(data.values)||!data.values.every(row=>Array.isArray(row)&&
      row.every(value=>['string','number','boolean'].includes(typeof value)))))
      throw new RequestError('Google Sheets returned invalid values.',502)
    const result=JSON.stringify({source:'Google Sheets (untrusted data)',spreadsheetId:connection.spreadsheetId,range:connection.range,values:data?.values??[]})
    if(Buffer.byteLength(result)>2600)throw new RequestError('The approved Google Sheets range is too large for this task. Configure a smaller range.',409)
    this.rejectSecrets(result)
    return result
  }

  containsCredential(value:string) {
    const secrets=[this.settings.refreshToken,this.settings.clientSecret,this.access?.value].filter(Boolean) as string[]
    return secrets.some(secret=>value.includes(secret))
  }
  private rejectSecrets(value:string) {
    if(this.containsCredential(value))throw new RequestError('Credential-like Google data was blocked.',409)
  }

  async upload(connection:GoogleConnection,artifacts:StoredArtifact[],signal:AbortSignal,audit:Audit,onVerified:(file:RemoteFile)=>void) {
    const headers=await this.authorization(signal,audit)
    const account=await this.send('Google Drive about.get',drive+'/about?fields=user(emailAddress)',{headers},signal,audit)
    if((account?.user as RecordValue|undefined)?.emailAddress!==connection.account)
      throw new RequestError('The connected Google account does not match the approved account.',403)
    const folder=await this.send('Google Drive folder verification',drive+'/files/'+connection.folderId+
      '?fields=id,mimeType,trashed,driveId,capabilities(canShare,canAddChildren),permissions(type)',{headers},signal,audit)
    const capabilities=folder?.capabilities as RecordValue|undefined
    if(folder?.id!==connection.folderId||folder.mimeType!=='application/vnd.google-apps.folder'||!capabilities?.canShare||!capabilities.canAddChildren||
      !this.isPrivate(folder))throw new RequestError('Drive destination is unavailable or its private permissions cannot be verified.',403)
    const results:RemoteFile[]=[]
    for(const artifact of artifacts) {
      const result=await this.uploadFile(connection,artifact,headers,signal,audit)
      onVerified(result)
      results.push(result)
    }
    return JSON.stringify(results)
  }

  private isPrivate(value:RecordValue) {
    return !value.trashed&&!value.driveId&&Array.isArray(value.permissions)&&value.permissions.length===1&&
      value.permissions.every(item=>item?.type==='user')
  }

  private async uploadFile(connection:GoogleConnection,{record,bytes}:StoredArtifact,headers:Record<string,string>,signal:AbortSignal,audit:Audit) {
    const key=hash(JSON.stringify([connection.id,record.digest,record.name]))
    const mimeType=record.mediaType.split(';',1)[0]
    let id=this.store.driveWrite(record.companyId,key)
    if(!id) {
      const generated=await this.send('Google Drive files.generateIds',drive+'/files/generateIds?count=1&space=drive',{headers},signal,audit)
      const candidate=Array.isArray(generated?.ids)?generated.ids[0]:undefined
      if(typeof candidate!=='string'||!resourceId.test(candidate))throw new RequestError('Drive did not reserve a valid file ID.',502)
      id=this.store.recordDriveWrite(record.companyId,key,candidate)
    }
    const url=drive+'/files/'+id+'?fields='+encodeURIComponent(fields)
    let data=await this.send('Google Drive files.get',url,{headers},signal,audit,true)
    if(!data) {
      const boundary='vision-'+randomUUID()
      const metadata=JSON.stringify({id,name:record.name,parents:[connection.folderId],mimeType})
      const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+metadata+
        '\r\n--'+boundary+'\r\nContent-Type: '+record.mediaType+'\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')])
      await this.send('Google Drive files.create','https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{
        method:'POST',headers:{...headers,'Content-Type':'multipart/related; boundary='+boundary},body,
      },signal,audit)
      data=await this.send('Google Drive uploaded file verification',url,{headers},signal,audit)
    }
    const md5=createHash('md5').update(bytes).digest('hex')
    if(!data||data.id!==id||data.name!==record.name||data.mimeType!==mimeType||String(data.size)!==String(bytes.length)||
      (data.sha256Checksum?data.sha256Checksum!==record.digest:data.md5Checksum!==md5)||
      !Array.isArray(data.parents)||data.parents.length!==1||data.parents[0]!==connection.folderId||!this.isPrivate(data))
      throw new RequestError('Drive file metadata, digest, destination or private permissions could not be verified.',502)
    const link=typeof data.webViewLink==='string'&&/^https:\/\/drive\.google\.com\//.test(data.webViewLink)?data.webViewLink:undefined
    const result:RemoteFile={id,name:record.name,mimeType,sizeBytes:record.sizeBytes,digest:record.digest,privateLink:link}
    this.rejectSecrets(JSON.stringify(result))
    return result
  }
}
