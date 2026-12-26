import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import type { Employee, ExecutionSnapshot } from '../../src/contracts/execution'

export const discover='company.discover-employees'
export const delegate='company.delegate-task'
export const calculator='data-bi.calculate-metric'
export const report='documents-productivity.draft-document'

// Configure only the minimum grants for this run. Nothing is bound to an account.
export async function prepareCompany(page:Page,root:string,model:string|null) {
  const endpoint=root+'/api/employee/'
  const fixture=JSON.parse(await readFile('demo/competition-company.json','utf8'))
  const companyName=model?'Controlled test · Summit Roastery':'Offline · Summit Roastery'
  const post=async(path:string,data:unknown,id?:string)=>{
    const res=await page.request.post(endpoint+path,{headers:{origin:root,...(id?{'X-Vision-Company':id}:{})},data})
    expect(res.ok(),await res.text()).toBe(true)
    return res.json()
  }
  const home:ExecutionSnapshot=await (await page.request.get(endpoint+'snapshot')).json()
  const {id}=await post('companies',{...fixture.company,name:companyName})
  const snapshot=async():Promise<ExecutionSnapshot>=>
    (await page.request.get(endpoint+'snapshot',{headers:{'X-Vision-Company':id}})).json()
  const workers:Employee[]=[]
  for(const {maxCostMicrousd,...profile} of fixture.employees) {
    workers.push(await post('configure',{...profile,runtimeAdapter:'groq-chat-completions',model,
      grantedCapabilities:profile.acceptsDelegation?[calculator]:model?[discover,delegate,report]:[report],
      skillRefs:[],knowledgeScope:[],approvalPolicies:profile.acceptsDelegation?[]:[report],connectedAccountRefs:[],
      executionBudget:{maxCostMicrousd:model?maxCostMicrousd:0}},id))
  }
  await page.addInitScript(({id,layout})=>{
    localStorage.setItem('vision.workforce.company',id)
    localStorage.setItem('vision.company-studio.layout.'+id,JSON.stringify(layout))
  },{id,layout:{...fixture.layout,companyName}})
  return {home,snapshot,coordinator:workers[0],reviewer:workers[1]}
}
