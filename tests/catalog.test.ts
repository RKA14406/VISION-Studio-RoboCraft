import { describe,expect,it } from 'vitest'
import { capabilityIds,type ExecutionSnapshot } from '../src/contracts/execution'
import { businessCatalog } from '../src/contracts/business'
import { catalog,departments,readiness,starters,tools,validateCatalog } from '../src/product/catalog'
import seed from '../src/product/roles.json'

function snapshot():ExecutionSnapshot {
  return {tasks:[],employees:[],availability:{model:{id:null,status:'unconfigured'},maxTaskMicrousd:0,media:false}}
}

describe('Workforce marketplace',()=>{
  it('retains 72 bilingual templates across 12 departments without creating employees or grants',()=>{
    expect(departments).toHaveLength(12)
    expect(catalog).toHaveLength(72)
    expect(catalog).toHaveLength(seed.templates.length)
    expect(new Set(catalog.map(role=>role.template_id)).size).toBe(catalog.length)
    for(const dept of departments)expect(catalog.filter(role=>role.department.id===dept.id)).toHaveLength(6)
    for(const role of catalog) {
      for(const text of [role.name,role.responsibility,role.department.name]){
        expect(text.en).toMatch(/[A-Za-z]/)
        expect(text.ar).toMatch(/\p{Script=Arabic}/u)
      }
      expect(role.default_grants).toEqual([])
      expect(role.policy.automatic_grants).toBe(false)
      expect(role.abilities).toEqual(role.suggested_semantic_capabilities.map(key=>tools[key]))
      expect(role.abilities.every(id=>capabilityIds.includes(id))).toBe(true)
    }
    for(const starter of starters)expect(starter.every(role=>catalog.includes(role))).toBe(true)
  })

  it('maps semantic operations to concrete registry IDs without promoting future connectors',()=>{
    const local=Object.keys(businessCatalog)
    expect(tools).toEqual({
      'calculator.evaluate':'data-bi.calculate-metric',
      'artifact.text.create':'documents-productivity.draft-document',
      'artifact.poster.create':'media-production.render-design',
      'artifact.short_video.create':'media-production.compose-reel',
      'company.knowledge.read':'knowledge-management.retrieve-knowledge',
      'coworker.discover':'company.discover-employees',
      'coworker.delegate':'company.delegate-task',
      'sheets.range.read':'google-sheets.read-range',
      'drive.file.upload.approved':'google-drive.upload-artifacts',
      ...Object.fromEntries(local.map(id=>['local.'+id,id])),
    })
    expect(capabilityIds).toEqual(expect.arrayContaining(local))
    const whatsapp=catalog.find(role=>role.template_id==='customer.whatsapp-agent')!
    expect(whatsapp.abilities.filter(id=>!local.includes(id)))
      .toEqual(['knowledge-management.retrieve-knowledge','documents-productivity.draft-document'])
    expect(whatsapp.abilities.some(id=>/whatsapp/i.test(id))).toBe(false)
  })

  it('rejects unsupported schema, duplicate identity, incorrect department and empty translation',()=>{
    expect(()=>validateCatalog({...seed,schema_version:'2.0.0'})).toThrow()
    expect(()=>validateCatalog({...seed,kind:'runtime_employee'})).toThrow()
    expect(()=>validateCatalog({...seed,departments:[...seed.departments,seed.departments[0]]})).toThrow()
    expect(()=>validateCatalog({...seed,templates:[...seed.templates,seed.templates[0]]})).toThrow()
    const role=seed.templates[0]
    expect(()=>validateCatalog({...seed,templates:[{...role,department_id:'media'}]})).toThrow()
    expect(()=>validateCatalog({...seed,templates:[{...role,name:{en:role.name.en,ar:'  '}}]})).toThrow()
  })

  it('rejects unknown, inherited or direct registry IDs as suggested semantic keys',()=>{
    for(const unsupported of ['toString','__proto__','ads.campaign.manage','google-drive.upload-artifacts']){
      const invalid=structuredClone(seed)
      invalid.templates[0].suggested_semantic_capabilities.push(unsupported)
      expect(()=>validateCatalog(invalid)).toThrow(/Unsupported template/)
    }
  })

  it('rejects automatic grants and nonempty default grants even for supported abilities',()=>{
    const invalid=structuredClone(seed)
    invalid.templates[0].policy.automatic_grants=true
    expect(()=>validateCatalog(invalid)).toThrow()
    invalid.templates[0].policy.automatic_grants=false
    Object.assign(invalid.templates[0],{default_grants:['documents-productivity.draft-document']})
    expect(()=>validateCatalog(invalid)).toThrow()
  })

  it('separates local abilities, configured providers, revocation and missing media from hired authority',()=>{
    const state=snapshot()
    const role=(id:string)=>catalog.find(row=>row.template_id===id)!
    const analyst=role('finance.budget-analyst')
    const designer=role('media.graphic-designer')
    const coordinator=role('management.team-coordinator')
    expect(readiness(coordinator,state).usable).not.toContain('company.delegate-task')
    expect(readiness(analyst,state)).toMatchObject({status:'partial'})
    expect(readiness(analyst,state).usable).toContain('data-bi.calculate-metric')
    expect(readiness(analyst,state).usable).not.toContain('google-sheets.read-range')
    expect(readiness({...designer,abilities:['media-production.render-design']},state).status).toBe('template')
    state.availability.model={status:'available',id:'test-model',runtimeAdapter:'groq-chat-completions'}
    state.availability.maxTaskMicrousd=100_000
    expect(readiness(coordinator,state).status).toBe('configure')
    expect(readiness(designer,state).status).toBe('partial')
    state.availability.media=true
    expect(readiness(designer,state).status).toBe('configure')
    state.google={id:'fixture',account:'fixture@example.test',spreadsheetId:'synthetic',range:'A1:B2',folderId:'private',revoked:false}
    expect(readiness(analyst,state).status).toBe('configure')
    state.google.revoked=true
    expect(readiness(analyst,state).status).toBe('partial')
    expect(readiness(role('hr.document-manager'),state).usable).not.toContain('google-drive.upload-artifacts')
    expect(state.employees).toEqual([])
    expect(analyst.default_grants).toEqual([])
  })
})
