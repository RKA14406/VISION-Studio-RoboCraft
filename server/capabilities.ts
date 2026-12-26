import {permittedInMode,type CapabilityId,type Employee,type GoogleConnection} from '../src/contracts/execution.ts'
import {github} from '../src/contracts/business.ts'

export const discover='company.discover-employees'
export const delegate='company.delegate-task'
export const readSheet='google-sheets.read-range'
export const writeDrive='google-drive.upload-artifacts'
export const isCompanyTool=(id:CapabilityId)=>id===discover||id===delegate||id===readSheet||id===writeDrive

// The model cannot choose a network destination from task results or company knowledge.
export function namedRepositories(objective:string){
  return [...objective.matchAll(/(?:^|[\s("'«])([A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100})(?=$|[\s)"'»,;!?])/g)]
    .map(match=>match[1].replace(/\.$/,''))
}
interface Context {
  media:boolean
  google?:GoogleConnection
  delegator?:Employee
  modelObjective?:string
}
export function authorizedOperations(employee:Employee,{media,google,delegator,modelObjective}:Context):CapabilityId[]{
  const linked=!!google&&!google.revoked&&employee.connectedAccountRefs.includes(google.id)
  const inheritedRead=!!google&&!!delegator?.connectedAccountRefs.includes(google.id)&&delegator.grantedCapabilities.includes(readSheet)
  return employee.grantedCapabilities.filter(id=>{
    if(!permittedInMode(employee.operatingMode,id))return false
    if(delegator&&(employee.companyId!==delegator.companyId||!employee.acceptsDelegation||
      employee.employeeId===delegator.employeeId||id===discover||id===delegate||id===writeDrive||id===github))return false
    if(id===readSheet)return linked&&(!delegator||inheritedRead)
    if(id===writeDrive)return linked
    if(id===github&&modelObjective!==undefined)return /github|غيت هب/i.test(modelObjective)&&namedRepositories(modelObjective).length===1
    if(id.startsWith('media-production.'))return media
    return true
  })
}
