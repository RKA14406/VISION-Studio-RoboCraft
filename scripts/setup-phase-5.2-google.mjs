import { createHash,randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'

const env=process.env
const account=env.VISION_GOOGLE_ACCOUNT
const clientId=env.VISION_GOOGLE_CLIENT_ID
const clientSecret=env.VISION_GOOGLE_CLIENT_SECRET
let spreadsheetId=env.VISION_GOOGLE_SPREADSHEET_ID
let folderId=env.VISION_GOOGLE_FOLDER_ID
const provision=process.argv.includes('--create-fixtures')

async function google(url,options,step,token) {
  const headers=token?{...options.headers,Authorization:'Bearer '+token}:options.headers
  const result=await fetch(url,{...options,headers,signal:AbortSignal.timeout(15000),redirect:'error'})
  if(!result.ok){
    await result.body?.cancel()
    throw new Error(step+' returned HTTP '+result.status+'. Check project APIs, OAuth consent and test resource permissions.')
  }
  return result.json()
}

async function consent() {
  const state=randomBytes(32).toString('base64url')
  const verifier=randomBytes(48).toString('base64url')
  const result=Promise.withResolvers()
  const server=createServer((req,res)=>{
    const callback=new URL(req.url??'/','http://127.0.0.1')
    const code=callback.searchParams.get('code')
    if(req.method!=='GET'||callback.pathname!=='/oauth-callback'||callback.searchParams.get('state')!==state)
      return res.writeHead(400).end('Invalid authorization callback.')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Type','text/html; charset=utf-8')
    res.end('<meta charset="utf-8"><script>history.replaceState(null,"","/oauth-callback")</script>Return to the VISION terminal.')
    if(!code)result.reject(new Error('Google authorization was declined or incomplete.'))
    else result.resolve(code)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const redirect='http://127.0.0.1:'+server.address().port+'/oauth-callback'
  const url=new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search=new URLSearchParams({client_id:clientId,redirect_uri:redirect,response_type:'code',
    scope:'https://www.googleapis.com/auth/drive.file',access_type:'offline',prompt:'consent',state,
    code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',login_hint:account})
  console.log('Open this Google consent URL and choose the dedicated test account.\n'+url)
  const timer=setTimeout(()=>result.reject(new Error('Local Google authorization timed out.')),180000)
  try {
    const code=await result.promise
    return google('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({
      code,client_id:clientId,client_secret:clientSecret,redirect_uri:redirect,grant_type:'authorization_code',code_verifier:verifier,
    })},'Google token exchange')
  } finally {
    clearTimeout(timer)
    server.close()
  }
}

const json=(method,body)=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
try {
  const vite=fileURLToPath(new URL('../node_modules/vite/bin/vite.js',import.meta.url))
  if(!existsSync(vite))throw new Error('Install the VISION dependencies with npm ci before Google setup.')
  if(!clientId||!clientSecret||!account||!env.VISION_GOOGLE_COMPANY_ID)
    throw new Error('Configure the Google OAuth client, dedicated account and Studio company ID first.')
  if(provision&&(spreadsheetId||folderId))throw new Error('Unset both existing resource IDs before asking to create new test fixtures.')
  if(!provision&&(!spreadsheetId||!folderId))throw new Error('Provide both designated resource IDs or run with --create-fixtures.')
  const portProbe=createServer()
  try {
    portProbe.listen(5181,'127.0.0.1')
    await once(portProbe,'listening')
  } catch {
    throw new Error('Stop the existing VISION server on port 5181 before Google setup.')
  } finally {
    if(portProbe.listening)await new Promise(resolve=>portProbe.close(resolve))
  }
  const token=await consent()
  if(typeof token.refresh_token!=='string'||typeof token.access_token!=='string')
    throw new Error('Google did not issue both required tokens. Reauthorize the dedicated account.')
  const identity=await google('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)',{},'Google account verification',token.access_token)
  if(identity.user?.emailAddress!==account)throw new Error('Google signed in to a different account.')
  if(provision) {
    const sheet=await google('https://sheets.googleapis.com/v4/spreadsheets?fields=spreadsheetId',
      json('POST',{properties:{title:'VISION synthetic campaign data'},sheets:[{properties:{title:'Pilot'}}]}),'Create synthetic sheet',token.access_token)
    spreadsheetId=sheet.spreadsheetId
    const rows=[['Field','Value'],['product','Summit Cold Brew'],['facts','250 mL unsweetened cold coffee'],
      ['poster cost (JOD)',2.5],['reel cost (JOD)',5],['campaign budget (JOD)',12],['currency','JOD'],
      ['brand note','Use factual copy in approachable Jordanian Arabic. Staff time only, no ad spending.']]
    await google('https://sheets.googleapis.com/v4/spreadsheets/'+spreadsheetId+'/values/Pilot!A1%3AB8?valueInputOption=RAW',
      json('PUT',{values:rows}),'Populate synthetic sheet',token.access_token)
    const folder=await google('https://www.googleapis.com/drive/v3/files?fields=id',
      json('POST',{name:'VISION private pilot artifacts',mimeType:'application/vnd.google-apps.folder'}),
      'Create private Drive folder',token.access_token)
    folderId=folder.id
  }
  if(!/^[\w-]+$/.test(spreadsheetId??'')||!/^[-\w]+$/.test(folderId??''))throw new Error('Google did not return valid resource IDs.')
  console.log('Sheets ID '+spreadsheetId+'\nPrivate Drive folder ID '+folderId)
  const child=spawn(process.execPath,[vite,'--host','127.0.0.1','--port','5181','--strictPort','--mode','employee'],{
    stdio:'inherit',
    env:{...env,VISION_GOOGLE_REFRESH_TOKEN:token.refresh_token,VISION_GOOGLE_SPREADSHEET_ID:spreadsheetId,
      VISION_GOOGLE_FOLDER_ID:folderId,VISION_GOOGLE_RANGE:env.VISION_GOOGLE_RANGE??'Pilot!A1:B8'},
  })
  const [code]=await once(child,'exit')
  process.exitCode=code??1
} catch(error) {
  console.error(error instanceof Error?error.message:'Google setup did not finish.')
  process.exitCode=1
}
