import type {PlanInput,MissionPlan} from '../contracts/execution'
import { create } from 'zustand'
import { useEffect } from 'react'
import { taskActive,executionActivity } from '../contracts/execution'
import type { CompanyInput,CompanyProfile,Employee,EmployeeInput,ExecutionSnapshot,Task,TaskInput } from '../contracts/execution'
import type { AgentActivity } from '../contracts/simulation'

const prefix='/api/employee/'
const selectionKey='vision.workforce.company'
let companySelection:string|null=null
let selectionVersion=0
export function restoreCompanySelection(){
  try{return localStorage.getItem(selectionKey)}catch{return null}
}
async function request<T>(path:string,value?:unknown):Promise<T>{
  const headers=new Headers(companySelection?{'X-Vision-Company':companySelection}:{})
  if(value!==undefined)headers.set('Content-Type','application/json')
  const response=await fetch(prefix+path,value===undefined?{cache:'no-store',headers}:
    {method:'POST',headers,body:JSON.stringify(value)})
  if(!response.headers.get('Content-Type')?.includes('application/json'))
    throw new Error('Local execution service is off. Start the studio in employee mode.')
  const data=await response.json()
  if(!response.ok)throw new Error(data.error??'Execution request failed.')
  return data as T
}
interface ExecutionState {snapshot:ExecutionSnapshot|null;status:'idle'|'available'|'offline';error:string|null;hasProjection:boolean}
export const useExecution=create<ExecutionState>(()=>({snapshot:null,status:'idle',error:null,hasProjection:false}))
let fetching:Promise<void>|undefined
export function refreshExecution(){
  if(!fetching){
    const version=selectionVersion
    fetching=request<ExecutionSnapshot>('snapshot').then(snapshot=>{
      if(version===selectionVersion)useExecution.setState({snapshot,status:'available',error:null})
    }).catch(error=>{
      if(version===selectionVersion)useExecution.setState({status:'offline',error:error instanceof Error?error.message:'Local execution server unavailable.'})
    }).finally(()=>{if(version===selectionVersion)fetching=undefined})
  }
  return fetching
}
export function changeCompany(id:string|null){
  if(id===companySelection)return refreshExecution()
  companySelection=id
  selectionVersion++
  fetching=undefined
  useExecution.setState({snapshot:null,status:'idle',error:null})
  try { if(id)localStorage.setItem(selectionKey,id);else localStorage.removeItem(selectionKey) } catch { /* In-memory selection remains valid. */ }
  return refreshExecution()
}
async function mutate<T=void>(path:string,body:unknown){
  const result=await request<T>(path,body)
  // Refresh past any request that began before the mutation.
  if(fetching)await fetching
  await refreshExecution()
  return result
}
export const executionAPI={
  startProject:(goal:string,requestId:string)=>mutate<{taskId:string}>('projects',{goal,requestId}),
  reviewProject:(id:string,reference:string,action:string)=>mutate('projects/'+id+'/decision',{reference,action}),
  createCompany:(input:CompanyInput)=>mutate<CompanyProfile>('companies',input),
  updateCompany:(input:CompanyInput)=>mutate<CompanyProfile>('company-profile',input),
  configure:(value:EmployeeInput,id?:string)=>mutate<Employee>(id?'employees/'+id+'/edit':'configure',value),
  hire:(value:Omit<EmployeeInput,'robotId'>)=>mutate<Employee>('hire',value),
  transfer:(id:string,departmentId:string)=>mutate<Employee>('employees/'+id+'/transfer',{departmentId}),
  removeEmployee:(id:string)=>mutate('employees/'+id+'/remove',{}),
  preview:(input:PlanInput)=>request<MissionPlan>('plan',input),
  runMission:(input:PlanInput,digest:string,requestId:string)=>mutate<Task>('missions',{input,digest,requestId}),
  submit:(value:TaskInput)=>mutate<{taskId:string}>('tasks',value),
  clarify:(id:string,answer:string)=>mutate('tasks/'+id+'/clarify',{answer}),
  cancel:(id:string)=>mutate('tasks/'+id+'/cancel',{}),
  approve:(id:string,digest:string,approved:boolean)=>mutate('tasks/'+id+'/approval',{digest,approved}),
  revokeGoogle:(id:string)=>mutate('connections/google/revoke',{id}),
  artifact:(id:string)=>prefix+'artifacts/'+id+(companySelection?'?company='+encodeURIComponent(companySelection):''),
}
export function useExecutionPolling(enabled=true){
  const active=useExecution(state=>!!state.snapshot?.tasks.some(task=>taskActive(task.status)))
  useEffect(()=>{
    if(!enabled)return
    const foreground=()=>{if(!document.hidden)void refreshExecution()}
    const timer=active?window.setInterval(foreground,700):null
    document.addEventListener('visibilitychange',foreground)
    return ()=>{if(timer!==null)window.clearInterval(timer);document.removeEventListener('visibilitychange',foreground)}
  },[active,enabled])
}
export interface ExecutionProjection {activity:AgentActivity;task:string;since:number;mode:Task['mode']}
export function projectExecution(tasks:readonly Task[],now:number) {
  const rows=new Map<string,ExecutionProjection>()
  const newest=[...tasks].sort((a,b)=>(b.events.at(-1)?.cursor??0)-(a.events.at(-1)?.cursor??0))
  for(const task of newest){
    if(rows.has(task.robotId)||(!taskActive(task.status)&&now-Date.parse(task.updatedAt)>8000))continue
    const event=[...task.events].reverse().find(row=>executionActivity[row.type])
    if(!event)continue
    rows.set(task.robotId,{activity:executionActivity[event.type]!,task:task.label,
      since:Date.parse(event.occurredAt),mode:task.mode})
  }
  return rows
}
