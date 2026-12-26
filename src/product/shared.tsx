import {businessCatalog} from '../contracts/business'
import {tr,uiLocale} from '../ui/locale'
import type { ReactNode } from 'react'
import { Icon } from '../ui/Icons'
import type { CapabilityId, Employee, ExecutionSnapshot, Task, TaskStatus } from '../contracts/execution'
import { taskActive,capabilityIds,capabilityCatalog,businessOutputs } from '../contracts/execution'

export const abilityInfo:Record<CapabilityId,{label:string;detail:string;example?:string;google?:boolean;media?:boolean}>={
  ...businessCatalog,
  'knowledge-management.retrieve-knowledge':{label:'Read company knowledge',detail:'Look up facts you have approved for this company.',example:'Summarize what our company offers to a new customer.'},
  'data-bi.calculate-metric':{label:'Calculate costs',detail:'Calculate totals and budgets from prices and quantities.',example:'Calculate the total cost of 6 units at 2.50 JOD each plus a 3 JOD setup fee.'},
  'documents-productivity.draft-document':{label:'Create text reports',detail:'Create a downloadable plain-text report.',example:'Create a downloadable text report with three practical ideas to improve customer onboarding.'},
  'media-production.render-design':{label:'Create posters',detail:'Render a branded PNG with a headline and caption.',example:'Create a poster inviting customers to try our spring collection.',media:true},
  'media-production.compose-reel':{label:'Compose short videos',detail:'Create a five-second vertical MP4 from captions.',example:'Create a five-second video introducing our new service.',media:true},
  'company.discover-employees':{label:'Find coworkers',detail:'Find available coworkers and see what they can help with.'},
  'company.delegate-task':{label:'Delegate work',detail:'Ask an eligible coworker to complete part of a task.',example:'Ask the finance teammate to check the total before preparing your answer.'},
  'google-sheets.read-range':{label:'Read a connected spreadsheet',detail:'Read the approved range from Google Sheets.',example:'Read the latest budget from our connected spreadsheet.',google:true},
  'google-drive.upload-artifacts':{label:'Upload approved files',detail:'Upload files created by the task to the approved private Drive folder. Always needs your approval.',google:true},
}
export const uploadAbility:CapabilityId='google-drive.upload-artifacts'

export function abilityAvailable(id:CapabilityId,snapshot:ExecutionSnapshot,employee?:Employee) {
  const info=abilityInfo[id]
  if(info.media&&!snapshot.availability.media)return false
  if(info.google)return !!snapshot.google&&!snapshot.google.revoked&&(!employee||employee.connectedAccountRefs.includes(snapshot.google.id))
  return true
}

const statusLabels:Record<TaskStatus,string>={queued:'Queued',running:'Working',waiting:'Collaborating',approval:'Awaiting approval',
  'needs-information':'Needs information','needs-permission':'Needs permission',partial:'Partially completed',completed:'Completed',
  unsupported:'Unsupported',blocked:'Needs attention',cancelled:'Cancelled',failed:'Failed'}
export function Status({status,legacy=false}:{status:TaskStatus;legacy?:boolean}) {
  if(legacy&&status==='completed')return <span className="wf-status" title={tr("This run predates deliverable and outcome verification.")}><i/>{tr("Finished · legacy")}</span>
  return <span className={'wf-status wf-status-'+status}><i/>{tr(statusLabels[status])}</span>
}
export function taskTitle(task:Task){
  const operation=task.mode==='local-tool'&&capabilityIds.find(id=>capabilityCatalog[id].label===task.label)
  return operation?tr(abilityInfo[operation].label):task.label
}
export function activeFor(employee:Employee,tasks:Task[]) {
  return tasks.find(task=>task.employeeId===employee.employeeId&&taskActive(task.status))
}
export function money(amount:number) {
  return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:amount&&amount<10_000?6:2,
    maximumFractionDigits:6}).format(amount/1_000_000)
}
export function date(value:string) {
  return new Intl.DateTimeFormat(uiLocale(),{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value))
}
export function errorText(error:unknown) {return error instanceof Error?tr(error.message):tr('Something went wrong. Try again.')}

export function PageTitle({title,subtitle,actions}:{title:string;subtitle?:string;actions?:ReactNode}) {
  return <header className="wf-page-title"><div><h1 tabIndex={-1}>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div>
    {actions&&<div className="wf-actions">{actions}</div>}</header>
}
export function Empty({icon='folder',title,description,action}:{icon?:string;title:string;description:string;action?:ReactNode}){
  return <div className="wf-empty"><span className="wf-empty-icon"><Icon name={icon} size={23}/></span><strong>{title}</strong>
    <p>{description}</p>{action}</div>
}
export function Button({children,onClick,kind='secondary',icon,disabled=false,type='button'}:{
  children:ReactNode;onClick?:()=>void;kind?:'primary'|'secondary'|'quiet'|'danger';icon?:string;disabled?:boolean;type?:'button'|'submit'
}){
  return <button type={type} className={'wf-button wf-'+kind} onClick={onClick} disabled={disabled}>
    {icon&&<Icon name={icon} size={16}/>}<span>{children}</span></button>
}
export const outputLabels={...Object.fromEntries(Object.entries(businessOutputs).map(([name,id])=>[name,abilityInfo[id].label])) as Record<keyof typeof businessOutputs,string>,knowledge:'Read company knowledge',report:'Text report',poster:'PNG poster',reel:'MP4 video','drive-upload':'Private Drive upload',
  'sheets-read':'Spreadsheet read',calculation:'Verified calculation'} as const
