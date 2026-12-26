import { permittedInMode,capabilityCatalog, knowledgeCatalog, outputKinds, runtimeNames, skillCatalog } from '../src/contracts/execution.ts'
import type { CapabilityId, CompanyInput, EmployeeInput, RuntimeAdapter, TaskInput, ToolArgs } from '../src/contracts/execution.ts'

export class RequestError extends Error {
  readonly status:number
  constructor(message:string,status=400) { super(message);this.status=status }
}
export function object(value:unknown, keys:readonly string[]):Record<string,unknown> {
  if(!value || typeof value!=='object' || Array.isArray(value) ||
    Object.keys(value).length!==keys.length || keys.some(key=>!Object.hasOwn(value,key))) throw new RequestError('Invalid fields.')
  return value as Record<string,unknown>
}
function text(value:unknown,max:number) {
  if(typeof value!=='string'||!value.trim()||value.length>max||value.includes(String.fromCharCode(0))) throw new RequestError('Enter valid text within the field limit.')
  return value.trim()
}
function integer(value:unknown,min:number,max:number) {
  if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max) throw new RequestError('Number is outside the allowed range.')
  return value
}
export function identifier(value:unknown) {
  const id=text(value,96)
  if(!/^[a-zA-Z0-9_-]+$/.test(id))throw new RequestError('Invalid identifier.')
  return id
}
export function companyInput(value:unknown):CompanyInput {
  const data=object(value,['name','industry','description','knowledge'])
  const optional=(content:unknown,max:number)=>typeof content==='string'&&!content.trim()?'':text(content,max)
  const name=text(data.name,64)
  if(/[\u0000-\u001f\u007f]/u.test(name))throw new RequestError('Enter a valid company name.')
  return {name,industry:optional(data.industry,80),description:optional(data.description,500),
    knowledge:optional(data.knowledge,1600)}
}
function list<T extends string>(value:unknown, allowed:readonly T[]):T[] {
  if(!Array.isArray(value)||value.length>allowed.length||new Set(value).size!==value.length||
    value.some(item=>!allowed.includes(item as T))) throw new RequestError('Choose items from the available catalog.')
  return value as T[]
}
export function operation(value:unknown):CapabilityId {
  if(typeof value!=='string'||!Object.hasOwn(capabilityCatalog,value))throw new RequestError('Unknown capability.')
  return value as CapabilityId
}
export function employeeInput(value:unknown,model:string|null,maxCost:number,selectedRuntime:RuntimeAdapter='openai-responses'):EmployeeInput {
  const required=['departmentId','robotId','name','role','instructions','runtimeAdapter','model','grantedCapabilities','skillRefs','knowledgeScope','approvalPolicies','executionBudget']
  const optional=['acceptsDelegation','connectedAccountRefs','operatingMode']
  const data=object(value,[...required,...optional.filter(key=>value&&Object.hasOwn(value,key))])
  if(data.acceptsDelegation!==undefined&&typeof data.acceptsDelegation!=='boolean')throw new RequestError('Invalid delegation setting.')
  const refs=data.connectedAccountRefs
  if(refs!==undefined&&(!Array.isArray(refs)||refs.length>1))throw new RequestError('Choose at most one authorized account.')
  const runtime=data.runtimeAdapter as RuntimeAdapter
  if(typeof runtime!=='string'||!Object.hasOwn(runtimeNames,runtime)||
    (data.model!==null&&(data.model!==model||runtime!==selectedRuntime)))throw new RequestError('Select a configured runtime and model.')
  const allowed=Object.keys(capabilityCatalog) as CapabilityId[]
  const grantedCapabilities=list(data.grantedCapabilities,allowed)
  const mode=data.operatingMode
  if(mode!==undefined&&mode!=='human-led'&&mode!=='assisted'&&mode!=='bounded')throw new RequestError('Unknown operating mode.')
  if(grantedCapabilities.some(id=>!permittedInMode(mode,id)))throw new RequestError('Remove abilities outside this operating mode.')
  if(mode==='bounded'&&(data.model||Array.isArray(refs)&&refs.length||object(data.executionBudget,['maxCostMicrousd']).maxCostMicrousd!==0))
    throw new RequestError('Bounded local work requires zero spending and no connected providers.')
  const approvalPolicies=list(data.approvalPolicies,grantedCapabilities)
  return {
    ...(mode?{operatingMode:mode}:{}),
    departmentId:identifier(data.departmentId),robotId:identifier(data.robotId),name:text(data.name,64),
    role:text(data.role,80),instructions:text(data.instructions,1600),runtimeAdapter:runtime,model:data.model as string|null,
    grantedCapabilities,skillRefs:list(data.skillRefs,skillCatalog.map(item=>item.id)),
    knowledgeScope:list(data.knowledgeScope,knowledgeCatalog.map(item=>item.id)),
    approvalPolicies:mode==='human-led'?[...grantedCapabilities]:approvalPolicies,
    acceptsDelegation:data.acceptsDelegation===true,connectedAccountRefs:Array.isArray(refs)?refs.map(identifier):[],
    executionBudget:{maxCostMicrousd:integer(object(data.executionBudget,['maxCostMicrousd']).maxCostMicrousd,0,maxCost)},
  }
}
function mediaText(value:unknown) {
  const content=text(value,65)
  if(/[{}\\\p{Cc}\p{Cf}]/u.test(content))throw new RequestError('Media text contains unsupported controls.')
  return content
}
import {isBusiness} from '../src/contracts/business.ts'
export function toolArgs(id:CapabilityId,value:unknown):ToolArgs {
  if(isBusiness(id)){
    const data=object(value,['title','source'])
    const source=text(data.source,6000)
    const title=text(data.title,100)
    if(/[\p{Cc}]/u.test(title)||/[\p{Cc}]/u.test(source.replace(/[\t\n\r]/g,'')))throw new RequestError('Unsupported control character.')
    if(id==='github.inspect-public'&&!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(source.replace(/\/\.{1,2}$/,'')))
      throw new RequestError('Enter a public GitHub owner/repository.')
    return {title,source}
  }
  switch(id) {
    case 'company.discover-employees':
    case 'google-sheets.read-range': {
      if(object(value,['scope']).scope!=='company')throw new RequestError('Use the authorized company scope.')
      return {scope:'company'}
    }
    case 'company.delegate-task': {
      const data=object(value,['employeeId','objective'])
      return {employeeId:identifier(data.employeeId),objective:text(data.objective,1000)}
    }
    case 'google-drive.upload-artifacts': {
      const ids=object(value,['artifactIds']).artifactIds
      if(!Array.isArray(ids)||!ids.length||ids.length>3||new Set(ids).size!==ids.length)
        throw new RequestError('Choose one to three different artifacts.')
      return {artifactIds:ids.map(identifier).sort()}
    }
    case 'knowledge-management.retrieve-knowledge':return {query:text(object(value,['query']).query,140)}
    case 'data-bi.calculate-metric': {
      const data=object(value,['unitCostMinor','quantity','fixedCostMinor'])
      return {unitCostMinor:integer(data.unitCostMinor,0,1000000),quantity:integer(data.quantity,1,100),fixedCostMinor:integer(data.fixedCostMinor,0,1000000)}
    }
    case 'documents-productivity.draft-document': {
      const data=object(value,['title','body'])
      return {title:text(data.title,100),body:text(data.body,3000)}
    }
    case 'media-production.render-design':
    case 'media-production.compose-reel': {
      const data=object(value,['title','caption','endCaption'])
      return {title:mediaText(data.title),caption:mediaText(data.caption),endCaption:mediaText(data.endCaption)}
    }
  }
}
export function taskInput(value:unknown):TaskInput {
  const base=value as Partial<TaskInput>|null
  if(base?.mode==='model') {
    const customer=Object.hasOwn(base,'expectedOutputs')
    const data=object(value,['mode','employeeId','requestId','prompt',...(customer?['expectedOutputs']:[])])
    return {mode:'model',employeeId:identifier(data.employeeId),requestId:identifier(data.requestId),prompt:text(data.prompt,1500),
      ...(customer?{expectedOutputs:list(data.expectedOutputs,outputKinds)}:{})}
  }
  if(base?.mode==='local-tool') {
    const data=object(value,['mode','employeeId','requestId','operationId','args'])
    const id=operation(data.operationId)
    return {mode:'local-tool',employeeId:identifier(data.employeeId),requestId:identifier(data.requestId),operationId:id,args:toolArgs(id,data.args)}
  }
  throw new RequestError('Choose an execution mode.')
}
