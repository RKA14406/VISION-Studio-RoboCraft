import {chromium} from '@playwright/test'
import {fileURLToPath} from 'node:url'
import {auditMission} from './audit-ai-mission.ts'

const [url='http://127.0.0.1:5182',taskId]=process.argv.slice(2)
if(!/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(url))throw Error('Use the Atlas loopback origin.')
const origin=new URL(url).origin
const context=await chromium.launchPersistentContext(fileURLToPath(new URL('../.vision-local/atlas-browser',import.meta.url)),
  {headless:true,channel:'chromium',serviceWorkers:'block'})
try {
  const page=await context.newPage()
  await page.route('**/*',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html>'}))
  await page.goto(origin)
  const company=await page.evaluate(()=>localStorage.getItem('vision.atlas.company'))
  if(!company)throw Error('Open the prepared Atlas profile on this port first.')
  console.log(JSON.stringify(await auditMission(context.request,origin,company,taskId),null,2))
} finally {
  await context.close()
}
