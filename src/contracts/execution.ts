import type { AgentActivity } from './simulation'

import {businessCatalog,type BusinessArgs} from './business.ts'
export const capabilityCatalog = {
  ...businessCatalog,
  'knowledge-management.retrieve-knowledge': {label:'Search company knowledge',tool:'search_knowledge'},
  'data-bi.calculate-metric': {label:'Calculate campaign cost',tool:'calculate_cost'},
  'documents-productivity.draft-document': {label:'Create report',tool:'create_report'},
  'media-production.render-design': {label:'Render branded poster',tool:'render_poster'},
  'media-production.compose-reel': {label:'Compose short reel',tool:'compose_reel'},
  'company.discover-employees': {label:'Discover eligible employees',tool:'discover_employees'},
  'company.delegate-task': {label:'Delegate a subtask',tool:'delegate_task'},
  'google-sheets.read-range': {label:'Read approved Google Sheets range',tool:'read_company_sheet'},
  'google-drive.upload-artifacts': {label:'Upload artifacts to private Google Drive',tool:'upload_campaign_files'},
} as const
export type CapabilityId = keyof typeof capabilityCatalog
export const runtimeNames = {
  'ollama-local':'Ollama · local projects',
  'openai-responses':'OpenAI Responses',
  'groq-chat-completions':'Groq Chat Completions',
} as const
export type RuntimeAdapter = keyof typeof runtimeNames
export const capabilityIds = Object.keys(capabilityCatalog) as CapabilityId[]
export const knowledgeCatalog = [
  {id:'profile',label:'Summit Roastery profile'},
  {id:'products',label:'Products and demo production rates'},
  {id:'brand',label:'Brand guidelines'},
  {id:'policies',label:'Customer policies'},
] as const
export const skillCatalog = [
  {id:'arabic-brand-copy',label:'Arabic brand copy'},
  {id:'cost-review',label:'Cost review'},
] as const
export const integrationCatalog = ['Google Drive','Composio','Nango','WhatsApp Business','Instagram','Facebook','Canva','GitHub'] as const

export type OperatingMode='human-led'|'assisted'|'bounded'
export function permittedInMode(mode:OperatingMode|undefined,id:CapabilityId){
  if(mode==='human-led')return id!=='company.delegate-task'&&id!=='google-drive.upload-artifacts'
  if(mode==='bounded')return !id.startsWith('google-')&&id!=='github.inspect-public'
  return true
}
export interface EmployeeInput {
  operatingMode?:OperatingMode
  departmentId:string
  robotId:string
  name:string
  role:string
  instructions:string
  runtimeAdapter:RuntimeAdapter
  model:string|null
  grantedCapabilities:CapabilityId[]
  skillRefs:string[]
  knowledgeScope:string[]
  approvalPolicies:CapabilityId[]
  executionBudget:{maxCostMicrousd:number}
  acceptsDelegation?:boolean
  connectedAccountRefs?:string[]
}
export interface Employee extends EmployeeInput {
  schemaVersion:1
  employeeId:string
  companyId:string
  connectedAccountRefs:string[]
  scheduledResponsibilities:never[]
}
export interface Availability {
  model:{status:'available'|'unconfigured'|'not-authorized';id:string|null;runtimeAdapter?:RuntimeAdapter}
  media:boolean
  maxTaskMicrousd:number
}
export type TaskStatus = 'queued'|'running'|'waiting'|'approval'|'needs-information'|'needs-permission'|'partial'|'unsupported'|'completed'|'blocked'|'cancelled'|'failed'
export type ExecutionMode = 'local-tool'|'model'
export const taskActive = (status:TaskStatus) => status==='queued'||status==='running'||status==='waiting'||status==='approval'
export type ExecutionEventType = 'task.queued'|'task.started'|'task.delegated'|'task.received'|'task.child-returned'|'model.requested'|'model.streaming'|'model.completed'|'model.rate-limited'|'tool.invoked'|'tool.completed'|'external.requested'|'external.responded'|'artifact.created'|'approval.required'|'approval.granted'|'approval.rejected'|'task.completed'|'task.blocked'|'task.failed'|'task.cancelled'|'task.needs-information'|'task.needs-permission'|'task.partial'|'task.unsupported'|'task.clarified'
export interface ExecutionEvent {
  schemaVersion:1;eventId:string;companyId:string;cursor:number;occurredAt:string
  taskId:string;correlationId:string;employeeId:string;robotId:string
  type:ExecutionEventType;summary:string;artifactRefs:string[];executionMode:ExecutionMode
}
export interface Artifact {
  schemaVersion:1;artifactId:string;companyId:string;taskId:string;kind:'report'|'poster'|'reel'
  mediaType:string;name:string;sizeBytes:number;digest:string
}
export interface Usage {requests:number;inputTokens:number;outputTokens:number;estimatedMicrousd:number;unconfirmedMicrousd:number}
export interface ModelReceipt {
  requestId:string;inputTokens:number;outputTokens:number;estimatedMicrousd:number;elapsedMs:number
  quota?:{requestsPerDay:number;tokensPerMinute:number}
}
export type ToolArgs = BusinessArgs|{query:string}|{unitCostMinor:number;quantity:number;fixedCostMinor:number}|{title:string;body:string}|{title:string;caption:string;endCaption:string}|
  {scope:'company'}|{employeeId:string;objective:string}|{artifactIds:string[]}
export const businessOutputs={
  pdf:'documents.pdf',invoice:'documents.invoice',chart:'data.chart','csv-import':'data.import-csv','csv-export':'data.export-csv',
  analysis:'data.analyze',variance:'finance.variance',margin:'finance.margin',evidence:'research.extract',
  calendar:'marketing.calendar',schedule:'operations.schedule',types:'engineering.types',triage:'customer.triage','github-read':'github.inspect-public',
} as const satisfies Record<string,CapabilityId>
export const outputKinds = ['report','poster','reel','drive-upload','sheets-read','calculation','knowledge',...Object.keys(businessOutputs) as (keyof typeof businessOutputs)[]] as const
export type OutputKind = typeof outputKinds[number]
export type TaskInput = {employeeId:string;requestId:string;mode:'model';prompt:string;expectedOutputs?:OutputKind[]} |
  {employeeId:string;requestId:string;mode:'local-tool';operationId:CapabilityId;args:ToolArgs}
export interface UploadApproval {
  connectionId:string;account:string;folderId:string
  files:Pick<Artifact,'artifactId'|'name'|'mediaType'|'digest'|'sizeBytes'>[]
  modelCostMicrousd:number
}
export interface RemoteFile {
  id:string;name:string;mimeType:string;sizeBytes:number;digest:string;privateLink?:string
}
export interface PendingApproval {digest:string;operationId:CapabilityId;args:ToolArgs;expiresAt:number;upload?:UploadApproval}
export interface PlanInput {objective:string;source:string;strategy?:'model'}
export interface MissionPlan extends PlanInput {
  digest:string
  leadId:string
  modelRoute?:{model:string;limit:number;tools:CapabilityId[]}
  steps:{employeeId:string;operationId:CapabilityId;approval:boolean}[]
}
export interface Task {
  plan?:MissionPlan
  project?:import('./project').Project
  taskId:string;companyId:string;employeeId:string;robotId:string;mode:ExecutionMode;label:string
  status:TaskStatus;createdAt:string;updatedAt:string;events:ExecutionEvent[];artifacts:Artifact[]
  usage:Usage;receipts:{operationId:CapabilityId;elapsedMs:number;artifactRefs:string[];result:string;args?:ToolArgs}[]
  model?:{id:string;runtimeAdapter:RuntimeAdapter}
  modelReceipts?:ModelReceipt[]
  approval:PendingApproval|null
  decisions:{approval:PendingApproval;approved:boolean;decidedAt:string}[]
  result:string|null;error:string|null
  parentTaskId?:string
  rootTaskId?:string
  childTaskIds?:string[]
  remoteFiles?:RemoteFile[]
  expectedOutputs?:OutputKind[]
  missingOutputs?:OutputKind[]
  clarification?:{question:string;answer?:string}
}
export interface GoogleConnection {
  id:string;account:string;spreadsheetId:string;range:string;folderId:string;revoked:boolean
}
export interface CompanyProfile {id:string;name:string;industry:string;description:string;knowledge:string}
export type CompanyInput=Omit<CompanyProfile,'id'>
export interface ExecutionSnapshot {formerEmployees?:{employeeId:string;name:string;robotId:string}[];projectsEnabled?:boolean;projectModel?:string;availability:Availability;employees:Employee[];tasks:Task[];companyId?:string;google?:GoogleConnection;
  homeCompanyId?:string;companies?:Pick<CompanyProfile,'id'|'name'>[];company?:CompanyProfile;usageTotal?:Usage;spendingLimitMicrousd?:number}
export interface ConnectionRef {companyId:string;id:string;provider:typeof integrationCatalog[number];revision:number;revoked:boolean}
export interface ConnectedAdapter {
  validateConnection(connection:ConnectionRef,operation:string):boolean
  invoke(connection:ConnectionRef,operation:string,input:unknown,signal:AbortSignal):Promise<unknown>
}

export const executionActivity:Partial<Record<ExecutionEventType,AgentActivity>> = {
  'task.queued':'waiting','task.started':'working','model.requested':'thinking','model.streaming':'thinking',
  'task.delegated':'waiting','task.received':'working','task.child-returned':'working','external.requested':'working',
  'tool.invoked':'working','approval.required':'waiting','approval.granted':'working',
  'task.completed':'completed','task.failed':'blocked','task.blocked':'blocked','task.cancelled':'idle',
  'task.needs-information':'waiting','task.needs-permission':'blocked','task.unsupported':'blocked','task.partial':'blocked',
}
