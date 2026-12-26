import {businessCatalog} from '../contracts/business'
import seed from './roles.json'
import {capabilityCatalog,type CapabilityId,type ExecutionSnapshot} from '../contracts/execution'
import type {TemplateId} from '../contracts/studio'

export const tools:Record<string,CapabilityId>={
  ...Object.fromEntries((Object.keys(businessCatalog) as CapabilityId[]).map(id=>['local.'+id,id])),
  'company.knowledge.read':'knowledge-management.retrieve-knowledge',
  'artifact.text.create':'documents-productivity.draft-document',
  'artifact.poster.create':'media-production.render-design',
  'artifact.short_video.create':'media-production.compose-reel',
  'calculator.evaluate':'data-bi.calculate-metric',
  'coworker.discover':'company.discover-employees',
  'coworker.delegate':'company.delegate-task',
  'sheets.range.read':'google-sheets.read-range',
  'drive.file.upload.approved':'google-drive.upload-artifacts',
}
const layouts:Record<string,TemplateId>={marketing:'marketing',media:'marketing',finance:'finance',intelligence:'finance',
  management:'strategy',engineering:'engineering',customer:'support',sales:'support',operations:'strategy'}
export const officeFor=(id:string):TemplateId=>layouts[id]??'custom'
const bilingual=(v:{en:string;ar:string})=>!!v.en.trim()&&!!v.ar.trim()
export function validateCatalog(input:typeof seed){
  const ids=new Set<string>()
  const departments=new Set(input.departments.map(d=>d.id))
  if(input.schema_version!=='1.0.0'||input.kind!=='proposed_employee_template_seed'||departments.size!==input.departments.length||
    input.departments.some(d=>!d.id||!bilingual(d.name)))throw Error('Invalid department catalog')
  for(const r of input.templates){
    if(!departments.has(r.department_id)||!r.template_id.startsWith(r.department_id+'.')||ids.has(r.template_id)||
      !bilingual(r.name)||!bilingual(r.responsibility)||!Array.isArray(r.default_grants)||r.default_grants.length||
      r.policy.automatic_grants!==false||!r.suggested_semantic_capabilities.length||
      ![r.integration_candidates,r.future_capability_candidates,r.suggested_semantic_capabilities].every(list=>Array.isArray(list)&&list.every(s=>typeof s==='string'&&s.trim()))||
      r.suggested_semantic_capabilities.some(k=>!Object.hasOwn(tools,k)||!Object.hasOwn(capabilityCatalog,tools[k])))
      throw Error('Unsupported template: '+r.template_id)
    ids.add(r.template_id)
  }
  return input.templates.map(row=>({...row,abilities:row.suggested_semantic_capabilities.map(k=>tools[k]),
    department:input.departments.find(d=>d.id===row.department_id)!}))
}
export const catalog=validateCatalog(seed)
export const departments=seed.departments
export type Role=typeof catalog[number]
export function readiness(role:Role,snapshot:ExecutionSnapshot){
  const configured=snapshot.availability.model.status==='available'
  const usable=role.abilities.filter(id=>{
    if(id.startsWith('google-'))return configured&&snapshot.google&&!snapshot.google.revoked
    if(id.startsWith('company.'))return configured
    return !id.startsWith('media-')||snapshot.availability.media
  })
  return {usable,status:!usable.length?'template':usable.length===role.abilities.length&&configured?'configure':'partial'}
}
export const starters=[
  ['management.team-coordinator','finance.budget-analyst'],
  ['marketing.campaign-manager','media.graphic-designer','finance.pricing-analyst'],
  ['ecommerce.store-manager','customer.support-agent','operations.inventory-monitor']
].map(ids=>ids.map(id=>catalog.find(role=>role.template_id===id)!))
