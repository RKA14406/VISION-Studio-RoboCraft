import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const selectedUrl = args.find(arg => !arg.startsWith('--')) ?? 'http://127.0.0.1:5181/'
if (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(selectedUrl)) {
  throw new Error('Use the loopback URL printed by the VISION launcher.')
}
const url = new URL(selectedUrl)
const ai=args.includes('--ai')
if(ai&&(args.includes('--offline')||args.includes('--mission')))throw Error('Select one execution route.')
const mission=args.includes('--mission')
const offline = mission||args.includes('--offline')
const fixture = JSON.parse(await readFile(new URL(ai?'../demo/ai-company.json':mission?'../demo/mission-company.json':offline ? '../demo/offline-company.json' : '../demo/competition-company.json', import.meta.url), 'utf8'))
const profile = fileURLToPath(new URL(ai?'../.vision-local/atlas-browser':mission?'../.vision-local/mission-browser':offline ? '../.vision-local/juniper-browser' : '../.vision-local/competition-browser', import.meta.url))
const browser = await chromium.launchPersistentContext(profile, {
  channel: args.includes('--chromium') ? 'chromium' : 'msedge',
  headless: args.includes('--check-and-close'),
})

try {
  const page = browser.pages()[0] ?? await browser.newPage()
  await page.goto(url.href)
  const result = await page.evaluate(async ({demo, offline, mission, ai}) => {
    const prefix = '/api/employee/'
    async function request(path, company, value) {
      const headers = new Headers(company ? { 'X-Vision-Company': company } : {})
      if (value !== undefined) headers.set('Content-Type', 'application/json')
      const response = await fetch(prefix + path, value === undefined
        ? { headers, cache: 'no-store' }
        : { method: 'POST', headers, body: JSON.stringify(value) })
      if (!response.headers.get('Content-Type')?.includes('application/json')) {
        throw new Error('Start VISION in employee mode before preparing the competition company.')
      }
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'VISION request failed.')
      return data
    }
    const home = await request('snapshot')
    if(ai&&home.availability.model.status!=='available')throw Error('Atlas requires an authorized model. No company was provisioned. Local backup is a separate --mission command.')
    const marker = ai?'vision.atlas.company':mission?'vision.mission.company':offline ? 'vision.juniper.company' : 'vision.competition.company'
    let id = localStorage.getItem(marker)
    if (!home.companies?.some(company => company.id === id)) {
      id = (await request('companies', null, demo.company)).id
      localStorage.setItem(marker, id)
    }
    const workspace = await request('snapshot', id)
    const layoutKey = 'vision.company-studio.layout.' + id
    if (!localStorage.getItem(layoutKey)) localStorage.setItem(layoutKey, JSON.stringify(demo.layout))
    for (const employee of demo.employees) {
      if ([...workspace.employees,...(workspace.formerEmployees??[])].some(item => item.robotId === employee.robotId)) continue
      const { maxCostMicrousd, ...profile } = employee
      await request('configure', id, {
        ...profile,
        runtimeAdapter: workspace.availability.model.runtimeAdapter ?? 'groq-chat-completions',
        model: offline ? null : workspace.availability.model.id,
        skillRefs: [],
        knowledgeScope: [],
        approvalPolicies: mission?profile.grantedCapabilities.filter(id=>id==='media-production.render-design'):offline ? profile.grantedCapabilities.filter(id => id === 'documents-productivity.draft-document' || id === 'media-production.compose-reel') : [],
        connectedAccountRefs: [],
        executionBudget: { maxCostMicrousd: Math.min(maxCostMicrousd, workspace.availability.maxTaskMicrousd) },
      })
    }
    localStorage.setItem('vision.workforce.company', id)
    return { id, ready: workspace.availability.model.status === 'available', google: !!workspace.google && !workspace.google.revoked }
  }, {demo:fixture, offline, mission, ai})
  console.log('Prepared ' + fixture.company.name + '. Company ID ' + result.id)
  if (ai) console.log('AI route configured. No model call has been made. Select Company and explicitly choose the configured AI route.')
  if (!offline&&!ai) console.log(result.ready ? 'Live Groq is available.' : 'Live Groq needs the configuration in README.md.')
  if (!offline) console.log(result.google ? 'Google is bound. Enable access for the participating employees in their profiles.' : 'Follow the README to authorize this company for Google.')
  await page.goto(url.href + '#company')
  if (args.includes('--check-and-close')) await browser.close()
  else {
    await page.bringToFront()
    console.log('Keep this profile for the same company and employee permissions. Close its window to return to the terminal.')
    await new Promise(resolve => browser.on('close', resolve))
  }
} catch (error) {
  await browser.close()
  throw error
}
