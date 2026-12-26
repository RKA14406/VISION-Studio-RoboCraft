import {type Role,officeFor} from './catalog'
import {t} from './language'
import {tr} from '../ui/locale'
import { useEffect,useState } from 'react'
import type { FormEvent } from 'react'
import type { CapabilityId, Employee, EmployeeInput, ExecutionSnapshot } from '../contracts/execution'
import { capabilityIds,permittedInMode,type OperatingMode } from '../contracts/execution'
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
  mode?:OperatingMode;version:1;selected:number;name:string;role:string;description:string;officeId:string;template:TemplateId;
  abilities:CapabilityId[];policies:CapabilityId[];collaborate:boolean;useGoogle:boolean;step:number
}
function readDraft(key:string):HiringDraft|null {
  try {
    const value=JSON.parse(localStorage.getItem(key)??'null') as HiringDraft|null
    if(!value||value.mode&&!['assisted','bounded','human-led'].includes(value.mode)||value.version!==1||!Number.isInteger(value.selected)||!presets[value.selected]||
      !Number.isInteger(value.step)||value.step<0||value.step>3||
      [value.name,value.role,value.description,value.officeId].some(item=>typeof item!=='string')||
      !departments.some(room=>room.id===value.template)||
      !Array.isArray(value.abilities)||!Array.isArray(value.policies)||
      [...value.abilities,...value.policies].some(id=>!capabilityIds.includes(id)))return null
    return value
  } catch {return null}
}

export function Hiring({snapshot,employee,done,back,openConnections,seed}:{seed?:Role;
  snapshot:ExecutionSnapshot;employee?:Employee;done:()=>void;back:()=>void;openConnections:()=>void
}){
  const layout=useStudio(s=>s.layout)
  const draftKey='vision.workforce.hiring.'+snapshot.companyId+(seed?'.'+seed.template_id+'.'+seed.abilities.join('-'):'')
  const suggested=seed?{name:t(seed.name.en,seed.name.ar),role:t(seed.name.en,seed.name.ar),office:officeFor(seed.department_id),
    abilities:seed.abilities,responsibilities:t(seed.responsibility.en,seed.responsibility.ar)}:null
  const [draft]=useState(()=>employee?null:readDraft(draftKey))
  const selectedOffice=useStudio(s=>s.selected)
  const rooms=layout.departments
  const suggestedRoom=seed&&rooms.find(room=>[seed.department.name.en,seed.department.name.ar].includes(room.name))
  const defaultOffice=employee?.departmentId??suggestedRoom?.id??rooms.find(room=>room.id===selectedOffice)?.id??
    (seed&&rooms.length<6?'new':rooms[0]?.id??'new')
  const [selected,setSelected]=useState(draft?.selected??0)
  const [name,setName]=useState(employee?.name??draft?.name??'')
  const [role,setRole]=useState(employee?.role??draft?.role??suggested?.role??tr(presets[0].role))
  const [description,setDescription]=useState(employee?.instructions??draft?.description??suggested?.responsibilities??tr(presets[0].responsibilities))
  const [officeId,setOfficeId]=useState(draft?.officeId&&rooms.some(r=>r.id===draft.officeId)?draft.officeId:draft?.officeId==='new'&&rooms.length<6?'new':defaultOffice)
  const [template,setTemplate]=useState<TemplateId>(draft?.template??suggested?.office??presets[0].office)
  const [abilities,setAbilities]=useState<CapabilityId[]>(employee?.grantedCapabilities??draft?.abilities??[])
  const [mode,setMode]=useState<OperatingMode>(employee?.operatingMode??draft?.mode??'assisted')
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
  const canCreate=layout.departments.length<6
  const hasGoogle=snapshot.google&&!snapshot.google.revoked?snapshot.google:null
  const effectivePolicies=mode==='human-led'?abilities:abilities.filter(id=>policies.includes(id)||id===uploadAbility||id==='github.inspect-public')
  const conflict=abilities.filter(id=>!permittedInMode(mode,id))
  const hasGoogleAbility=abilities.some(id=>abilityInfo[id].google)
  const chosenPreset=suggested??presets[selected]
  const offerSuggestions=chosenPreset.abilities.filter(id=>abilityAvailable(id,snapshot)&&!abilities.includes(id))
  useEffect(()=>{
    if(employee)return
    const value:HiringDraft={version:1,mode,selected,name,role,description,officeId,template,abilities,policies,collaborate,useGoogle,step}
    try{localStorage.setItem(draftKey,JSON.stringify(value))}catch{ /* In-memory draft remains available. */ }
  },[draftKey,mode,employee,selected,name,role,description,officeId,template,abilities,policies,collaborate,useGoogle,step])
  const choosePreset=(index:number)=>{
    const preset=presets[index]
    setSelected(index);setRole(tr(preset.role));setDescription(tr(preset.responsibilities));setTemplate(preset.office)
  }
  function toggle(values:CapabilityId[],value:CapabilityId) {return values.includes(value)?values.filter(id=>id!==value):[...values,value]}
  async function advance(event:FormEvent){
    event.preventDefault()
    if(busy)return
    setError('')
    if(!name.trim()||!role.trim()||!description.trim())return setError(tr(errorRequired))
    if(!existingOffice&&!pendingOffice&&!canCreate)return setError(tr('Choose an available office for this employee.'))
    if(!employee&&snapshot.employees.length>=24)return setError(t('Employee limit reached.','تم بلوغ الحد الأقصى للموظفين.'))
    if(step===2&&conflict.length)return setError(t('Remove incompatible abilities or change mode.','أزل الصلاحيات غير المتوافقة أو غيّر الوضع.'))
    if(step<3){setStep(step+1);return}
    const micro=mode==='bounded'?0:Math.round(Number(budget)*1e6)
    if(!Number.isSafeInteger(micro)||micro<0||micro>snapshot.availability.maxTaskMicrousd)return setError(tr('Enter a valid inference limit.'))
    setBusy(true)
    try {
      const room=existingOffice??pendingOffice??useStudio.getState().createOffice(template,seed?t(seed.department.name.en,seed.department.name.ar):undefined)
      if(!room)throw Error('Create or select an available office.')
      if(!existingOffice){setPendingOffice(room);setOfficeId(room.id)}
      const input:Omit<EmployeeInput,'robotId'>={departmentId:room.id,name:name.trim(),role:role.trim(),instructions:description.trim(),
        runtimeAdapter:model&&model===snapshot.projectModel?'ollama-local':model?(snapshot.availability.model.runtimeAdapter??'groq-chat-completions'):(employee?.runtimeAdapter??'groq-chat-completions'),
        model:mode==='bounded'?null:model,operatingMode:mode,grantedCapabilities:abilities,skillRefs:employee?.skillRefs??[],knowledgeScope:employee?.knowledgeScope??[],
        approvalPolicies:mode==='human-led'?abilities:policies.filter(id=>abilities.includes(id)),executionBudget:{maxCostMicrousd:micro},acceptsDelegation:collaborate,
        connectedAccountRefs:hasGoogle&&useGoogle?[hasGoogle.id]:[]}
      const saved=employee?await executionAPI.configure({...input,robotId:employee.robotId},employee.employeeId):
        await executionAPI.hire(input)
      if(!employee){try{localStorage.removeItem(draftKey)}catch{ /* Existing employee is authoritative. */ }}
      if(useExecution.getState().snapshot?.companyId!==snapshot.companyId)return
      const latest=useExecution.getState().snapshot
      if(latest)useStudio.getState().syncWorkforce(latest.employees)
      useStudio.getState().selectRobot(saved.robotId,false)
      done()
    } catch(e) {setError(errorText(e))}finally{setBusy(false)}
  }
  return <>
    <PageTitle title={employee?tr('Edit employee'):tr('Hire an AI employee')} subtitle={tr("Give your employee a clear role, a place to work, and only the access they need.")}
      actions={<Button icon="left" onClick={back}>{tr("Employees")}</Button>}/>
    <div className="wf-wizard">
      <ol className="wf-steps" aria-label={tr("Hiring progress")}>
        {steps.map((label,index)=><li key={label} aria-current={index===step?'step':undefined}>
          <button type="button" disabled={index>=step||busy} onClick={()=>{setError('');setStep(index)}}><span>{index<step?<Icon name="check" size={13}/>:index+1}</span>{tr(label)}</button>
        </li>)}
      </ol>
      <form className="wf-form wf-card" onSubmit={advance}>
        {step===0&&<>
          <div className="wf-card-heading"><h2>{tr("Identity and responsibilities")}</h2>
          {!employee&&<a href="#marketplace">{t('Browse all 72 role templates','تصفح جميع قوالب الوظائف')}</a>}</div>
          {!employee&&!seed&&<fieldset className="wf-presets"><legend>{tr("Start with a role")}</legend>{presets.map((preset,index)=>
            <button type="button" className="wf-preset" key={preset.name} aria-pressed={index===selected} onClick={()=>choosePreset(index)}>
              <Icon name={preset.icon}/>{tr(preset.name)}</button>)}</fieldset>}
          <div className="wf-fields"><label>{tr("Employee name")}<input value={name} onChange={e=>setName(e.target.value)} required maxLength={64} placeholder={tr("e.g. Maya")}/></label>
            <label>{tr("Job title")}<input value={role} onChange={e=>setRole(e.target.value)} required maxLength={80} placeholder={tr("e.g. Operations assistant")}/></label></div>
          <div className="wf-fields"><label>{tr("Office")}<select aria-label={tr("Office")} value={existingOffice?officeId:'new'} onChange={e=>{setPendingOffice(null);setOfficeId(e.target.value)}}>
            {rooms.map(room=><option key={room.id} value={room.id}>{tr(room.name)}</option>)}
            {canCreate&&<option value="new">{tr("Create an office for this employee")}</option>}
            {!existingOffice&&!canCreate&&<option value="new">{tr("Select an office")}</option>}
          </select></label>
          {existingOffice&&<div className="wf-hint">{t('Employees in this office','الموظفون في هذا المكتب')} · {snapshot.employees.filter(person=>person.departmentId===existingOffice.id).length}
            <br/>{employee?t('Choose a different office to transfer.','اختر مكتباً آخر للنقل.'):t('Each hire gets a separate workstation.','لكل موظف محطة عمل مستقلة.')}</div>}
          {!existingOffice&&canCreate&&<label>{tr("Office layout")}<select value={template} onChange={e=>setTemplate(e.target.value as TemplateId)}>
            {departments.map(room=><option key={room.id} value={room.id}>{tr(room.name)}</option>)}</select></label>}</div>
          <label>{tr("What should this employee help your company with?")}<textarea value={description} onChange={e=>setDescription(e.target.value)}
            rows={3} required maxLength={1600} placeholder={tr("Describe their responsibilities in your own words.")}/></label>
        </>}
        {step===1&&<>
          <h2>{tr("Choose their abilities")}</h2><p>{tr("Enable only what this employee should be allowed to do.")}</p>
          {!employee&&offerSuggestions.length>0&&<Button icon="check" onClick={()=>setAbilities([...abilities,...offerSuggestions])}>{tr("Add abilities suggested for ")}{tr(chosenPreset.name)}</Button>}
          <fieldset className="wf-ability-grid"><legend className="wf-sr">{tr("Available abilities")}</legend>{capabilityIds.map(id=>{
            const info=abilityInfo[id]
            const available=abilityAvailable(id,snapshot)
            return <label key={id} className="wf-check-card">
              <input type="checkbox" checked={abilities.includes(id)} onChange={()=>setAbilities(toggle(abilities,id))}
                disabled={(!available&&!info.google)&&!abilities.includes(id)}/><span><strong>{tr(info.label)}</strong><small>{tr(info.detail)}</small>
                {info.google&&<small className="wf-hint">{hasGoogle?tr('Google account access required'):tr('Connection required before use')}</small>}
                {!available&&!info.google&&<small className="wf-hint">{tr("Unavailable on this installation")}</small>}
              </span></label>
          })}</fieldset>
          <label className="wf-check"><input type="checkbox" checked={collaborate} onChange={e=>setCollaborate(e.target.checked)}/>{tr("Allow coworkers to ask this employee for help")}</label>
        </>}
        {step===2&&<>
          <h2>{tr("Accounts and access")}</h2>
          <label>{t('Operating mode','وضع التشغيل')}<select value={mode} onChange={e=>setMode(e.target.value as OperatingMode)}>
            <option value="human-led">{t('Human-led · review every tool','بإدارة بشرية · مراجعة كل أداة')}</option>
            <option value="assisted">{t('Human-assisted · approval rules','بمساعدة بشرية · قواعد الموافقات')}</option>
            <option value="bounded">{t('Bounded autonomous · local only','ذاتي مقيّد · محلي فقط')}</option>
          </select></label>
          <p>{mode==='human-led'?t('Read and draft only. No Drive writes or delegation. Each tool waits for you.','للقراءة والمسودات. لا رفع أو تفويض. كل أداة تنتظر موافقتك.'):
            mode==='bounded'?t('Owner-started local plans only. No model, spending or external calls. One level of delegation, up to six steps and four minutes.','خطط محلية يبدأها المالك فقط. دون نموذج أو إنفاق أو طلبات خارجية. مستوى تفويض واحد وست خطوات وأربع دقائق كحد أقصى.'):
            t('Choose additional approval gates. Restricted actions always require review.','اختر موافقات إضافية. تتطلب الإجراءات المقيدة مراجعة دائماً.')}</p>
          {!!conflict.length&&<p className="wf-hint">{t('Remove in Abilities','أزل من المهارات')} · {conflict.map(id=>tr(abilityInfo[id].label)).join(', ')}</p>}
          {hasGoogleAbility?(hasGoogle?<label className="wf-check-card"><input type="checkbox" checked={useGoogle} onChange={e=>setUseGoogle(e.target.checked)}/>
            <span><strong>{tr("Allow this employee to use ")}{hasGoogle.account}</strong><small>{tr("Google Sheets range ")}{hasGoogle.range}{tr(" and the designated private folder. This also requires the selected abilities.")}</small></span></label>
            :<div className="wf-callout"><strong>{tr("Google Workspace is not connected")}</strong><p>{tr("You can finish hiring now. Sheets and Drive abilities become usable once the company and employee are authorized.")}</p>
              <Button onClick={openConnections}>{tr("View connection setup")}</Button></div>):<p>{tr("The selected abilities work without a connected account.")}</p>}
          <fieldset className="wf-line-options"><legend>{tr("Ask me first")}</legend>
            {abilities.filter(id=>id!==uploadAbility&&id!=='github.inspect-public').map(id=><label className="wf-check" key={id}><input type="checkbox" disabled={mode==='human-led'} checked={mode==='human-led'||policies.includes(id)}
              onChange={()=>setPolicies(toggle(policies,id))}/>{tr(abilityInfo[id].label)}</label>)}
            {abilities.includes('github.inspect-public')&&<p>{t('Public GitHub reads always need approval.','قراءة GitHub تتطلب الموافقة دائماً.')}</p>}
            {abilities.includes(uploadAbility)&&<p>{tr("Private Drive uploads always require approval.")}</p>}
            {!abilities.length&&<p>{tr("No abilities selected yet. You can add them later.")}</p>}
          </fieldset>
        </>}
        {step===3&&<>
          <h2>{tr("Review ")}{name}</h2>
          <dl className="wf-facts">
            <div><dt>{tr("Job title")}</dt><dd>{role}</dd></div>
            <div><dt>{tr("Office")}</dt><dd>{existingOffice?.name??(seed?t(seed.department.name.en,seed.department.name.ar):tr(departments.find(room=>room.id===template)?.name??''))}</dd></div>
            <div><dt>{tr("Responsibilities")}</dt><dd>{description}</dd></div>
            <div><dt>{tr("Abilities")}</dt><dd>{abilities.map(id=>tr(abilityInfo[id].label)).join(', ')||tr('None selected')}</dd></div>
            <div><dt>{tr("Account access")}</dt><dd>{hasGoogle&&useGoogle?hasGoogle.account:tr('No connected account selected')}</dd></div>
            <div><dt>{tr("Approval")}</dt><dd>{effectivePolicies.map(id=>tr(abilityInfo[id].label)).join(', ')||tr('No selected actions require approval')}</dd></div>
            <div><dt>{tr("Inference limit per task")}</dt><dd>{money(mode==='bounded'?0:Math.round(Number(budget)*1e6))}{tr(" estimated maximum")}</dd></div>
          </dl>
          <details className="wf-disclosure" hidden={mode==='bounded'}><summary>{tr("Advanced settings")}</summary><div className="wf-fields">
            <label>{tr("AI model")}<select value={model??''} onChange={e=>setModel(e.target.value||null)}>
              <option value="">{tr("Disable AI tasks")}</option>{snapshot.projectModel&&<option value={snapshot.projectModel}>{tr("Local projects · ")}{snapshot.projectModel}</option>}{snapshot.availability.model.id&&<option value={snapshot.availability.model.id}>{snapshot.availability.model.id}</option>}
            </select></label>
            <label>{tr("Task limit in USD")}<input type="number" value={budget} onChange={e=>setBudget(e.target.value)} min="0" max={snapshot.availability.maxTaskMicrousd/1e6} step="0.000001"/></label>
          </div><p>{tr("Runtime: ")}{snapshot.availability.model.runtimeAdapter??tr('Not configured')}</p></details>
        </>}
        {error&&<p className="wf-error" role="alert">{error}</p>}
        <div className="wf-form-footer"><Button onClick={()=>step?setStep(step-1):back()} disabled={busy}>{step?tr('Back'):tr('Cancel')}</Button>
          <Button type="submit" kind="primary" disabled={busy} icon={step===3?'check':'chevron'}>{busy?tr('Saving…'):step===3?(employee?tr('Save employee'):tr('Confirm and hire')):tr('Continue')}</Button></div>
      </form>
    </div>
  </>
}
