import { useEffect,useState } from 'react'
import type { FormEvent } from 'react'
import type { CapabilityId, Employee, EmployeeInput, ExecutionSnapshot } from '../contracts/execution'
import { capabilityIds } from '../contracts/execution'
import type { Department,TemplateId } from '../contracts/studio'
import { executionAPI,useExecution } from '../app/executionClient'
import { useStudio } from '../studio/store'
import { departments } from '../studio/templates'
import { Icon } from '../ui/Icons'
import { Button, PageTitle, abilityAvailable, abilityInfo, errorText, money, uploadAbility } from './shared'

type Preset={name:string;role:string;office:TemplateId;responsibilities:string;abilities:CapabilityId[];icon:string}
const presets:Preset[]=[
  {name:'Business assistant',role:'Business assistant',office:'custom',responsibilities:'Turn company information into clear reports and useful next steps. Ask me when important details are missing.',abilities:['documents-productivity.draft-document','knowledge-management.retrieve-knowledge'],icon:'strategy'},
  {name:'Marketing assistant',role:'Marketing assistant',office:'marketing',responsibilities:'Develop factual campaign drafts and create simple media for my review. Follow our company style and ask before using missing product details.',abilities:['knowledge-management.retrieve-knowledge','media-production.render-design','media-production.compose-reel','documents-productivity.draft-document'],icon:'marketing'},
  {name:'Finance assistant',role:'Finance assistant',office:'finance',responsibilities:'Check prices, costs, quantities and budgets. Verify totals with the calculator, list assumptions and flag missing information.',abilities:['data-bi.calculate-metric','documents-productivity.draft-document'],icon:'finance'},
  {name:'Custom employee',role:'',office:'custom',responsibilities:'',abilities:[],icon:'bot'},
]
const steps=['Responsibilities','Abilities','Accounts & access','Review']
const errorRequired='Add a name, job title and responsibilities before continuing.'
interface HiringDraft {
  version:1;selected:number;name:string;role:string;description:string;officeId:string;template:TemplateId;
  abilities:CapabilityId[];policies:CapabilityId[];collaborate:boolean;useGoogle:boolean;step:number
}
function readDraft(key:string):HiringDraft|null {
  try {
    const value=JSON.parse(localStorage.getItem(key)??'null') as HiringDraft|null
    if(!value||value.version!==1||!Number.isInteger(value.selected)||!presets[value.selected]||
      !Number.isInteger(value.step)||value.step<0||value.step>3||
      [value.name,value.role,value.description,value.officeId].some(item=>typeof item!=='string')||
      !departments.some(room=>room.id===value.template)||
      !Array.isArray(value.abilities)||!Array.isArray(value.policies)||
      [...value.abilities,...value.policies].some(id=>!capabilityIds.includes(id)))return null
    return value
  } catch {return null}
}

export function Hiring({snapshot,employee,done,back,openConnections}:{
  snapshot:ExecutionSnapshot;employee?:Employee;done:()=>void;back:()=>void;openConnections:()=>void
}){
  const layout=useStudio(s=>s.layout)
  const draftKey='vision.workforce.hiring.'+snapshot.companyId
  const [draft]=useState(()=>employee?null:readDraft(draftKey))
  const defaultOffice=employee?.departmentId??layout.departments.find(room=>!snapshot.employees.some(e=>e.robotId===room.robot.id))?.id??'new'
  const [selected,setSelected]=useState(draft?.selected??0)
  const [name,setName]=useState(employee?.name??draft?.name??'')
  const [role,setRole]=useState(employee?.role??draft?.role??presets[0].role)
  const [description,setDescription]=useState(employee?.instructions??draft?.description??presets[0].responsibilities)
  const [officeId,setOfficeId]=useState(draft?.officeId??defaultOffice)
  const [template,setTemplate]=useState<TemplateId>(draft?.template??presets[0].office)
  const [abilities,setAbilities]=useState<CapabilityId[]>(employee?.grantedCapabilities??draft?.abilities??[])
  const [policies,setPolicies]=useState<CapabilityId[]>(employee?.approvalPolicies??draft?.policies??[])
  const [collaborate,setCollaborate]=useState(employee?.acceptsDelegation??draft?.collaborate??false)
  const [useGoogle,setUseGoogle]=useState(draft?.useGoogle??!!employee?.connectedAccountRefs.length)
  const [model,setModel]=useState(employee?employee.model:snapshot.availability.model.id)
  const [budget,setBudget]=useState(String((employee?.executionBudget.maxCostMicrousd??Math.min(40_000,snapshot.availability.maxTaskMicrousd))/1e6))
  const [step,setStep]=useState(draft?.step??0)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [pendingOffice,setPendingOffice]=useState<Department|null>(null)
  const existingOffice=layout.departments.find(room=>room.id===officeId)
  const otherOffices=layout.departments.filter(room=>!snapshot.employees.some(e=>e.employeeId!==employee?.employeeId&&e.robotId===room.robot.id))
  const canCreate=layout.departments.length<6
  const hasGoogle=snapshot.google&&!snapshot.google.revoked?snapshot.google:null
  const hasGoogleAbility=abilities.some(id=>abilityInfo[id].google)
  const chosenPreset=presets[selected]
  const offerSuggestions=chosenPreset.abilities.filter(id=>abilityAvailable(id,snapshot)&&!abilities.includes(id))
  useEffect(()=>{
    if(employee)return
    const value:HiringDraft={version:1,selected,name,role,description,officeId,template,abilities,policies,collaborate,useGoogle,step}
    try{localStorage.setItem(draftKey,JSON.stringify(value))}catch{ /* In-memory draft remains available. */ }
  },[draftKey,employee,selected,name,role,description,officeId,template,abilities,policies,collaborate,useGoogle,step])
  const choosePreset=(index:number)=>{
    const preset=presets[index]
    setSelected(index);setRole(preset.role);setDescription(preset.responsibilities);setTemplate(preset.office)
  }
  function toggle(values:CapabilityId[],value:CapabilityId) {return values.includes(value)?values.filter(id=>id!==value):[...values,value]}
  async function advance(event:FormEvent){
    event.preventDefault()
    if(busy)return
    setError('')
    if(!name.trim()||!role.trim()||!description.trim())return setError(errorRequired)
    if(!existingOffice&&!pendingOffice&&!canCreate)return setError('Choose an available office for this employee.')
    if(existingOffice&&!otherOffices.some(room=>room.id===existingOffice.id))return setError('This office already has an employee.')
    if(step<3){setStep(step+1);return}
    const micro=Math.round(Number(budget)*1e6)
    if(!Number.isSafeInteger(micro)||micro<0||micro>snapshot.availability.maxTaskMicrousd)return setError('Enter a valid inference limit.')
    setBusy(true)
    try {
      const room=existingOffice??pendingOffice??useStudio.getState().createOffice(template)
      if(!room)throw Error('Create or select an available office.')
      if(!existingOffice){setPendingOffice(room);setOfficeId(room.id)}
      const input:EmployeeInput={departmentId:room.id,robotId:employee?.robotId??room.robot.id,name:name.trim(),role:role.trim(),instructions:description.trim(),
        runtimeAdapter:model?(snapshot.availability.model.runtimeAdapter??'groq-chat-completions'):(employee?.runtimeAdapter??'groq-chat-completions'),
        model,grantedCapabilities:abilities,skillRefs:employee?.skillRefs??[],knowledgeScope:employee?.knowledgeScope??[],
        approvalPolicies:policies.filter(id=>abilities.includes(id)),executionBudget:{maxCostMicrousd:micro},acceptsDelegation:collaborate,
        connectedAccountRefs:hasGoogle&&useGoogle?[hasGoogle.id]:[]}
      await executionAPI.configure(input)
      if(!employee){try{localStorage.removeItem(draftKey)}catch{ /* Existing employee is authoritative. */ }}
      if(useExecution.getState().snapshot?.companyId!==snapshot.companyId)return
      useStudio.getState().placeEmployee(room.id,{id:input.robotId,name:input.name,role:input.role.slice(0,64),activity:'auto'})
      done()
    } catch(e) {setError(errorText(e))}finally{setBusy(false)}
  }
  return <>
    <PageTitle title={employee?'Edit employee':'Hire an AI employee'} subtitle="Give your employee a clear role, a place to work, and only the access they need."
      actions={<Button icon="left" onClick={back}>Employees</Button>}/>
    <div className="wf-wizard">
      <ol className="wf-steps" aria-label="Hiring progress">
        {steps.map((label,index)=><li key={label} aria-current={index===step?'step':undefined}>
          <button type="button" disabled={index>=step||busy} onClick={()=>{setError('');setStep(index)}}><span>{index<step?<Icon name="check" size={13}/>:index+1}</span>{label}</button>
        </li>)}
      </ol>
      <form className="wf-form wf-card" onSubmit={advance}>
        {step===0&&<>
          <h2>Identity and responsibilities</h2>
          {!employee&&<fieldset className="wf-presets"><legend>Start with a role</legend>{presets.map((preset,index)=>
            <button type="button" className="wf-preset" key={preset.name} aria-pressed={index===selected} onClick={()=>choosePreset(index)}>
              <Icon name={preset.icon}/>{preset.name}</button>)}</fieldset>}
          <div className="wf-fields"><label>Employee name<input value={name} onChange={e=>setName(e.target.value)} required maxLength={64} placeholder="e.g. Maya"/></label>
            <label>Job title<input value={role} onChange={e=>setRole(e.target.value)} required maxLength={80} placeholder="e.g. Operations assistant"/></label></div>
          <div className="wf-fields"><label>Office<select aria-label="Office" value={existingOffice?officeId:'new'} onChange={e=>{setPendingOffice(null);setOfficeId(e.target.value)}}>
            {otherOffices.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}
            {canCreate&&<option value="new">Create an office for this employee</option>}
            {!existingOffice&&!canCreate&&<option value="new">No unassigned office is available</option>}
          </select></label>
          {!existingOffice&&canCreate&&<label>Office layout<select value={template} onChange={e=>setTemplate(e.target.value as TemplateId)}>
            {departments.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}</select></label>}</div>
          <label>What should this employee help your company with?<textarea value={description} onChange={e=>setDescription(e.target.value)}
            rows={3} required maxLength={1600} placeholder="Describe their responsibilities in your own words."/></label>
        </>}
        {step===1&&<>
          <h2>Choose their abilities</h2><p>Enable only what this employee should be allowed to do.</p>
          {!employee&&offerSuggestions.length>0&&<Button icon="check" onClick={()=>setAbilities([...abilities,...offerSuggestions])}>Add abilities suggested for {chosenPreset.name}</Button>}
          <fieldset className="wf-ability-grid"><legend className="wf-sr">Available abilities</legend>{capabilityIds.map(id=>{
            const info=abilityInfo[id]
            const available=abilityAvailable(id,snapshot)
            return <label key={id} className="wf-check-card">
              <input type="checkbox" checked={abilities.includes(id)} onChange={()=>setAbilities(toggle(abilities,id))}
                disabled={(!available&&!info.google)&&!abilities.includes(id)}/><span><strong>{info.label}</strong><small>{info.detail}</small>
                {info.google&&<small className="wf-hint">{hasGoogle?'Google account access required':'Connection required before use'}</small>}
                {!available&&!info.google&&<small className="wf-hint">Unavailable on this installation</small>}
              </span></label>
          })}</fieldset>
          <label className="wf-check"><input type="checkbox" checked={collaborate} onChange={e=>setCollaborate(e.target.checked)}/>Allow coworkers to ask this employee for help</label>
        </>}
        {step===2&&<>
          <h2>Accounts and access</h2>
          {hasGoogleAbility?(hasGoogle?<label className="wf-check-card"><input type="checkbox" checked={useGoogle} onChange={e=>setUseGoogle(e.target.checked)}/>
            <span><strong>Allow this employee to use {hasGoogle.account}</strong><small>Google Sheets range {hasGoogle.range} and the designated private folder. This also requires the selected abilities.</small></span></label>
            :<div className="wf-callout"><strong>Google Workspace is not connected</strong><p>You can finish hiring now. Sheets and Drive abilities become usable once the company and employee are authorized.</p>
              <Button onClick={openConnections}>View connection setup</Button></div>):<p>The selected abilities work without a connected account.</p>}
          <fieldset className="wf-line-options"><legend>Ask me first</legend>
            {abilities.filter(id=>id!==uploadAbility).map(id=><label className="wf-check" key={id}><input type="checkbox" checked={policies.includes(id)}
              onChange={()=>setPolicies(toggle(policies,id))}/>{abilityInfo[id].label}</label>)}
            {abilities.includes(uploadAbility)&&<p>Private Drive uploads always require approval.</p>}
            {!abilities.length&&<p>No abilities selected yet. You can add them later.</p>}
          </fieldset>
        </>}
        {step===3&&<>
          <h2>Review {name}</h2>
          <dl className="wf-facts">
            <div><dt>Job title</dt><dd>{role}</dd></div>
            <div><dt>Office</dt><dd>{existingOffice?.name??departments.find(room=>room.id===template)?.name}</dd></div>
            <div><dt>Responsibilities</dt><dd>{description}</dd></div>
            <div><dt>Abilities</dt><dd>{abilities.map(id=>abilityInfo[id].label).join(', ')||'None selected'}</dd></div>
            <div><dt>Account access</dt><dd>{hasGoogle&&useGoogle?hasGoogle.account:'No connected account selected'}</dd></div>
            <div><dt>Approval</dt><dd>{[...policies.filter(id=>abilities.includes(id)&&id!==uploadAbility),...(abilities.includes(uploadAbility)?[uploadAbility]:[])].map(id=>abilityInfo[id].label).join(', ')||'No selected actions require approval'}</dd></div>
            <div><dt>Inference limit per task</dt><dd>{money(Math.round(Number(budget)*1e6))} estimated maximum</dd></div>
          </dl>
          <details className="wf-disclosure"><summary>Advanced settings</summary><div className="wf-fields">
            <label>AI model<select value={model??''} onChange={e=>setModel(e.target.value||null)}>
              <option value="">Disable AI tasks</option>{snapshot.availability.model.id&&<option value={snapshot.availability.model.id}>{snapshot.availability.model.id}</option>}
            </select></label>
            <label>Task limit in USD<input type="number" value={budget} onChange={e=>setBudget(e.target.value)} min="0" max={snapshot.availability.maxTaskMicrousd/1e6} step="0.000001"/></label>
          </div><p>Runtime: {snapshot.availability.model.runtimeAdapter??'Not configured'}</p></details>
        </>}
        {error&&<p className="wf-error" role="alert">{error}</p>}
        <div className="wf-form-footer"><Button onClick={()=>step?setStep(step-1):back()} disabled={busy}>{step?'Back':'Cancel'}</Button>
          <Button type="submit" kind="primary" disabled={busy} icon={step===3?'check':'chevron'}>{busy?'Saving…':step===3?(employee?'Save employee':'Confirm and hire'):'Continue'}</Button></div>
      </form>
    </div>
  </>
}
