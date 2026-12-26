import {tr} from '../ui/locale'
import { lazy,Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState } from 'react'
import type { FormEvent } from 'react'
import {capabilityIds, type CapabilityId, type CompanyProfile} from '../contracts/execution'
import { changeCompany,executionAPI,refreshExecution,restoreCompanySelection,useExecution,useExecutionPolling } from '../app/executionClient'
import { layoutKey,loadLayout } from '../studio/layout'
import { useStudio } from '../studio/store'
import { Icon,VisionMark } from '../ui/Icons'
import { ApprovalInbox } from './Approvals'
import { Connections,Employees,Overview,Usage } from './CompanyViews'
import {Marketplace} from './Marketplace'
import {catalog,departments,officeFor,starters,type Role} from './catalog'
import { Hiring } from './Hiring'
import { abilityInfo,Button,Empty,errorText,PageTitle } from './shared'
import { TaskDetail } from './TaskDetail'
import { TaskComposer,TaskDirectory } from './Tasks'
import './product.css'
import './studio.css'
import './onboarding.css'
import { t, Language, useLanguage } from './language'

const Projects=lazy(()=>import('./Projects').then(m=>({default:m.Projects})))
const Studio=lazy(()=>import('../app/Studio').then(module=>({default:module.Studio})))
const Office=lazy(()=>import('./Office').then(module=>({default:module.Office})))

const navigation=[
  ['overview','Overview','layers'],['company','My Company','hub'],['employees','Employees','bot'],
  ['marketplace','Marketplace','build'],['tasks','Tasks','operations'],['approvals','Approvals','check'],['connections','Connections','folder'],
  ['usage','Usage & costs','finance'],
] as const
const route=()=>location.hash.slice(1).replace(/^\//,'')
const defaultView='company'
function legacyLayoutExists(){
  try{return localStorage.getItem(layoutKey)!==null}catch{return false}
}

function Welcome({create,demo}:{create:()=>void;demo:()=>void}){
  return <div className="wf-welcome">
    <header className="wf-welcome-header"><span className="wf-brand"><VisionMark/>VISION</span><Language/></header>
    <main className="wf-welcome-content">
      <div><h1>{tr("Build a company.")}<br/>{tr("Put your ")}<em>{tr("AI team")}</em>{tr(" to work.")}</h1>
        <p>{tr("Hire employees, give them real business work, and review important actions from your own virtual office.")}</p>
        <div className="wf-actions"><Button kind="primary" icon="plus" onClick={create}>{tr("Create my company")}</Button>
          <Button icon="play" onClick={demo}>{tr("Explore a demo company")}</Button></div>
      </div>
      <div className="wf-welcome-picture"><img src="/office-preview.webp" alt={tr("Miniature VISION company with employees in six offices")}/>
        <span><Icon name="hub" size={16}/>{tr(" Demo office")}</span></div>
    </main>
  </div>
}

// Local suggestions are configuration hints only. Hiring still opens with no grants.
const proposalKey=(companyId:string)=>'vision.workforce.proposal.'+companyId
function readProposal(companyId?:string):Role[]{
  if(!companyId)return []
  try{
    const value=JSON.parse(localStorage.getItem(proposalKey(companyId))??'null')
    if(value?.version!==1||value.companyId!==companyId||!Array.isArray(value.roles)||value.roles.length>24)return []
    const reviewed:Role[]=[]
    for(const row of value.roles){
      const role=catalog.find(item=>item.template_id===row.id)
      if(!role||reviewed.some(r=>r.template_id===row.id)||!Array.isArray(row.abilities)||
        row.abilities.length>capabilityIds.length||row.abilities.some((id:CapabilityId)=>!capabilityIds.includes(id)))return []
      reviewed.push({...role,abilities:capabilityIds.filter(id=>row.abilities.includes(id))})
    }
    return new Set(reviewed.map(r=>r.department_id)).size<=6?reviewed:[]
  }catch{return []}
}

function suggestRoles(text:string){
  if(!text.trim())return []
  if(/e-?commerce|retail|store|shop|متجر|تجزئة|تجارة إلكترونية/i.test(text))return starters[2]
  if(/marketing|creative|advertis|media|تسويق|إعلان|إبداع|إعلام/i.test(text))return starters[1]
  if(/software|technology|developer|engineering|برمج|تقني|هندس/i.test(text)){
    const ids=['operations.project-manager','engineering.web-developer','engineering.qa-tester']
    return ids.map(id=>catalog.find(role=>role.template_id===id)!)
  }
  return starters[0]
}

function TeamProposal({roles,edit}:{roles:Role[];edit:(roles:Role[])=>void}){
  const offices=new Set(roles.map(role=>role.department_id))
  const canAdd=(role:Role)=>!roles.some(r=>r.template_id===role.template_id)&&(offices.size<6||offices.has(role.department_id))
  const groupedOptions=departments.map(dept=>{
    const options=catalog.filter(role=>role.department===dept&&canAdd(role))
    return options.length?<optgroup key={dept.id} label={t(dept.name.en,dept.name.ar)}>
      {options.map(role=><option key={role.template_id} value={role.template_id}>{t(role.name.en,role.name.ar)}</option>)}
    </optgroup>:null
  })
  return <section className="wf-card wf-form setup-team">
    <div className="wf-card-heading"><h2>{t('Proposed team','الفريق المقترح')}</h2>
      <span aria-live="polite">{offices.size} {t('offices','مكاتب')} · {roles.length} {t('roles','أدوار')}</span></div>
    <p>{t('Adjust roles and suggested skills. Creating the company adds empty offices only. Each hire and permission needs a separate review.',
      'عدّل الأدوار والمهارات المقترحة. عند إنشاء الشركة ستُضاف مكاتب فارغة فقط. راجع كل تعيين وصلاحية على حدة.')}</p>
    <div className="setup-role-list">
      {!roles.length&&<p>{t('Describe your business to see a rule-based suggestion, or add a role below.','صِف نشاطك لترى اقتراحًا مبنيًا على قواعد، أو أضف دورًا أدناه.')}</p>}
      {roles.map((role,index)=>{
        const name=t(role.name.en,role.name.ar)
        const department=t(role.department.name.en,role.department.name.ar)
        return <div className="setup-role" key={role.template_id}>
          <div className="wf-card-heading"><strong>{name}</strong><span>{department}</span>
            <button type="button" aria-label={t('Remove ','إزالة ')+name} title={t('Remove role','إزالة الدور')} onClick={()=>edit(roles.filter(r=>r!==role))}><Icon name="close"/></button>
          </div>
          <details>
            <summary>{role.abilities.length} {t('suggested skills','مهارات مقترحة')}
              {role.abilities.some(id=>abilityInfo[id].google)&&' · Google Workspace'}
              {role.abilities.some(id=>abilityInfo[id].media)&&' · FFmpeg'}</summary>
            <p>{t(role.responsibility.en,role.responsibility.ar)}</p>
            <fieldset aria-label={name}><legend>{t('Suggestions only · access stays off','اقتراحات فقط · تبقى الصلاحيات معطّلة')}</legend>
              {capabilityIds.map(id=><label className="wf-check" key={id}>
                <input type="checkbox" checked={role.abilities.includes(id)} onChange={event=>{
                  const abilities=event.target.checked?[...role.abilities,id]:role.abilities.filter(a=>a!==id)
                  edit(roles.map((r,i)=>i===index?{...r,abilities}:r))
                }}/>{tr(abilityInfo[id].label)}</label>)}
            </fieldset>
          </details>
        </div>
      })}
    </div>
    <select value="" disabled={roles.length>=24} aria-label={t('Add a role','إضافة دور')} onChange={e=>{
      const role=catalog.find(r=>r.template_id===e.target.value)
      if(role&&canAdd(role))edit([...roles,role])
    }}><option value="" disabled>{t('+ Add a role by department','+ إضافة دور حسب القسم')}</option>{groupedOptions}</select>
    {(offices.size===6||roles.length>=24)&&<small>{t('One floor supports six offices and 24 employees.','يتسع الطابق لستة مكاتب و24 موظفًا.')}</small>}
  </section>
}

function CompanyForm({done,back,existing}:{done:(id:string,roles:Role[])=>void;back:()=>void;existing?:CompanyProfile}){
  const [starter,choose]=useState('auto')
  const [industry,setIndustry]=useState(existing?.industry??'')
  const [description,setDescription]=useState(existing?.description??'')
  const [reviewed,review]=useState<Role[]>([])
  const roles=starter==='auto'?suggestRoles(description+' '+industry):starter==='custom'?reviewed:starters[Number(starter)]??[]
  const [business,setBusiness]=useState('new')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(busy)return
    const fields=new FormData(event.currentTarget)
    setBusy(true);setError('')
    try {
      const data={name:String(fields.get('name')??''),industry:String(fields.get('industry')??''),
        description:String(fields.get('description')??''),knowledge:String(fields.get('knowledge')??'')}
      const company=await (existing?executionAPI.updateCompany(data):executionAPI.createCompany(data))
      if(existing)useStudio.getState().setCompanyName(company.name)
      done(company.id,roles)
    } catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  return <><PageTitle title={existing?tr('Company details'):tr('Create your company')} subtitle={existing?tr('Update the profile and facts your team can use.'):t('Describe your business and review the team before creating any offices.','صِف نشاطك وراجع الفريق قبل إنشاء المكاتب.')}/>
    <form className={existing?'setup-edit':'setup-grid'} onSubmit={submit}>
      <section className="wf-card wf-form wf-company-form">
      {!existing&&<div className="wf-fields">
        <label>{t('Business stage','مرحلة النشاط')}<select value={business} onChange={e=>setBusiness(e.target.value)}>
          <option value="new">{t('New business','نشاط جديد')}</option>
          <option value="existing">{t('Existing business','نشاط قائم')}</option>
        </select></label>
        <label>{t('Guided starter','هيكل مبدئي')}<select value={starter} onChange={e=>choose(e.target.value)}>
          <option value="auto">{t('From description · rule-based','حسب الوصف · اقتراح بالقواعد')}</option>
          {starter==='custom'&&<option value="custom">{t('Custom proposal','اقتراح مخصّص')}</option>}
          <option value={-1}>{t('Start with one employee','ابدأ بموظف واحد')}</option>
          <option value={0}>{t('Business operations','إدارة الأعمال')}</option>
          <option value={1}>{t('Creative agency','وكالة إبداعية')}</option>
          <option value={2}>{t('Online store','متجر إلكتروني')}</option>
        </select></label></div>}
      <div className="wf-fields"><label>{tr("Company name")}<input name="name" defaultValue={existing?.name} placeholder={tr("e.g. Cedar & Co.")} required maxLength={64}/></label>
        <label>{tr("Industry ")}<small>{tr("Optional")}</small><input name="industry" value={industry} onChange={e=>setIndustry(e.target.value)} list="wf-industries" placeholder={tr("Choose or type your own")} maxLength={80}/>
          <datalist id="wf-industries">{['Retail','Professional services','Technology','Food & beverage','Education','Manufacturing'].map(name=><option key={name} value={tr(name)}/>)}</datalist></label></div>
      <label>{tr("What does your company do? ")}<small>{tr("Optional")}</small><textarea name="description" value={description} onChange={e=>setDescription(e.target.value)} rows={3} maxLength={500}
        placeholder={tr("Describe what you offer and who you serve.")}/></label>
      <details className="wf-disclosure" open={business==="existing"||!!existing?.knowledge||undefined}><summary>{tr("Add company knowledge · optional")}</summary>
        <label>{tr("Facts your team can refer to")}<textarea name="knowledge" defaultValue={existing?.knowledge} rows={2} maxLength={1600} placeholder={tr("Products, working hours, service policies, or other helpful facts.")}/></label>
        <p>{tr("Employees can read these facts if you grant company knowledge access.")}</p>
      </details>
      </section>
      {!existing&&<TeamProposal roles={roles} edit={next=>{choose('custom');review(next)}}/>}
      {error&&<p className="wf-error" role="alert">{error}</p>}
      <div className="wf-form-footer"><Button onClick={back}>{tr("Back")}</Button><Button kind="primary" type="submit" icon="right" disabled={busy}>
        {busy?tr('Saving…'):existing?tr('Save company'):tr('Create company')}</Button></div>
    </form></>
}

export function CustomerApp(){
  useLanguage()
  const [view,setView]=useState(route)
  const snapshot=useExecution(s=>s.snapshot)
  const status=useExecution(s=>s.status)
  const error=useExecution(s=>s.error)
  const [floorCompany,setFloorCompany]=useState<string>()
  const layoutName=useStudio(s=>s.layout.companyName)
  const [legacyName]=useState(()=>loadLayout().layout.companyName)
  const [legacySaved]=useState(legacyLayoutExists)
  const [legacyAvailable,setLegacyAvailable]=useState(legacySaved)

  const screen=useRef<HTMLDivElement>(null)
  const [section,param,subpage,source]=view.split('/')
  const [createdPlan,setCreatedPlan]=useState<{companyId:string;roles:Role[];warning?:string}>()
  const proposal=useMemo(()=>createdPlan&&createdPlan.companyId===snapshot?.companyId?createdPlan.roles:
    readProposal(snapshot?.companyId),[createdPlan,snapshot?.companyId])
  const demo=section==='demo'
  useExecutionPolling(!demo)
  useEffect(()=>{
    function read(){setView(route())}
    window.addEventListener('hashchange',read)
    const selected=restoreCompanySelection()
    if(selected)void changeCompany(selected).then(()=>{
      if(useExecution.getState().status==='offline')void changeCompany(null)
    })
    else void refreshExecution()
    return ()=>window.removeEventListener('hashchange',read)
  },[])
  const company=snapshot?.company
  const isHome=snapshot&&snapshot.companyId===snapshot.homeCompanyId
  const legacy=isHome&&(legacySaved||!!snapshot.employees.length||!!snapshot.tasks.length||!!snapshot.google)
  const portfolio=snapshot?.companies??[]
  const ownsWorkspace=!!company||!!legacy
  useEffect(()=>{if(legacy)setLegacyAvailable(true)},[legacy])
  useLayoutEffect(()=>{
    if(!snapshot||demo)return
    if(useStudio.getState().showcase)useStudio.getState().leaveShowcase()
    useStudio.getState().openCompany(company??null)
    setFloorCompany(snapshot.companyId)
  },[snapshot?.companyId,company?.id,demo])
  useLayoutEffect(()=>{
    if(snapshot&&!demo)useStudio.getState().syncWorkforce(snapshot.employees)
  },[snapshot,demo])
  useEffect(()=>{
    if(demo){useStudio.getState().enterShowcase();return}
    const frame=requestAnimationFrame(()=>{
      screen.current?.scrollTo(0,0)
      if(view)screen.current?.querySelector<HTMLElement>('h1[tabindex]')?.focus({preventScroll:true})
    })
    return ()=>cancelAnimationFrame(frame)
  },[view,demo])

  const go=(next:string)=>{
    if(next===route())return
    location.hash=next
    setView(next)
  }
  const open=(id:string)=>go((snapshot?.tasks.find(t=>t.taskId===id)?.project?'projects/':'tasks/')+id)
  const assign=(id?:string)=>go(snapshot?.projectsEnabled&&snapshot.employees.some(e=>e.departmentId==='madar-strategy')&&(!id||snapshot.employees.find(e=>e.employeeId===id)?.runtimeAdapter==='ollama-local')?'projects':'tasks/new'+(id?'/'+id:''))
  const hire=()=>go('marketplace')
  async function onboard(id:string,roles:Role[]){
    await changeCompany(id)
    const company=useExecution.getState().snapshot?.company
    if(!company||company.id!==id)return
    useStudio.getState().openCompany(company)
    if(!roles.length){go('employees/hire');return}
    let warning=''
    try{
      localStorage.setItem(proposalKey(id),JSON.stringify({version:1,companyId:id,
        roles:roles.map(role=>({id:role.template_id,abilities:role.abilities}))}))
    }catch{
      warning=t('Browser storage is unavailable. The proposal is kept for this session only.','تخزين المتصفح غير متاح. سيبقى الاقتراح لهذه الجلسة فقط.')
    }
    const created=new Set<string>()
    for(const role of roles){
      const dept=role.department
      if(created.has(dept.id))continue
      if(!useStudio.getState().createOffice(officeFor(dept.id),t(dept.name.en,dept.name.ar))){
        warning=t('The company was created. Check the floor plan in Build before hiring.','أُنشئت الشركة. راجع المخطط في وضع البناء قبل التوظيف.')
        break
      }
      created.add(dept.id)
    }
    setCreatedPlan({companyId:id,roles,warning})
    go(warning?'overview':'marketplace/'+roles[0].template_id)
  }
  const showEmployee=(id:string)=>go('employees'+(id?'/'+id:''))
  if(demo)return <div className="wf-demo"><div className="wf-demo-banner"><span><Icon name="play" size={16}/>{tr("Demo company · simulated work")}</span>
    <Button onClick={()=>{useStudio.getState().leaveShowcase();go(ownsWorkspace?'overview':'welcome')}}>{tr("Exit demo company")}</Button></div>
    <Suspense fallback={<div className="scene-recovery" role="status">{tr("Opening demo office…")}</div>}><Studio/></Suspense></div>
  const create=section==='create-company'
  if(!snapshot)return <div className="wf-loading"><span className="wf-brand"><VisionMark/>VISION</span>
    {status==='offline'?<Empty icon="alert" title={tr("Your workspace is unavailable")} description={error??tr('Check that Studio is running.')}
      action={<Button kind="primary" onClick={()=>void refreshExecution()}>{tr("Try again")}</Button>}/>:<p role="status">{tr("Opening your workspace…")}</p>}</div>

  if(floorCompany!==snapshot.companyId)return null
  if(!ownsWorkspace&&!create)return <>
    {portfolio.length?<div className="wf-loading"><span className="wf-brand"><VisionMark/>VISION</span><h1>{tr("Choose your company")}</h1>
      <div className="wf-stack">{portfolio.map(item=><Button key={item.id} onClick={()=>{void changeCompany(item.id);go('overview')}}>{item.name}</Button>)}
        <Button kind="primary" onClick={()=>go('create-company')}>{tr("Create my company")}</Button></div></div>:
      <Welcome create={()=>go('create-company')} demo={()=>go('demo')}/>}
  </>
  if(create&&!ownsWorkspace)return <div className="wf-onboarding"><header className="wf-welcome-header"><span className="wf-brand"><VisionMark/>VISION</span><Language/></header>
    <div className="wf-onboarding-body" ref={screen}><CompanyForm back={()=>go('welcome')} done={onboard}/></div></div>

  const inProjects=section==='projects'&&snapshot.projectsEnabled&&snapshot.employees.some(x=>x.departmentId==='madar-strategy')
  const current=navigation.find(item=>item[0]===section)?.[0]??defaultView
  const fromProposal=param==='hire'&&source==='proposal'
  const role=(fromProposal?proposal:catalog).find(r=>r.template_id===subpage)
  const companyName=company?.name??layoutName
  const pending=snapshot.tasks.filter(task=>task.approval||task.project?.review).length
  const employee=snapshot.employees.find(person=>person.employeeId===param)
  const task=snapshot.tasks.find(task=>task.taskId===param)
  let content
  if(create)content=<CompanyForm back={()=>go('overview')} done={onboard}/>
  else if(inProjects)content=<Projects snapshot={snapshot} id={param} go={go}/>
  else switch(current){
    case 'company':content=param==='settings'&&company?<CompanyForm key={company.id} existing={company} done={()=>go('company')} back={()=>go('company')}/>:
      <Office mode={param==='build'?'build':param==='inspect'?'inspect':'operate'} go={go} snapshot={snapshot} assign={assign} hire={hire} view={showEmployee} open={open} settings={company?()=>go('company/settings'):undefined}/>;break
    case 'marketplace':content=<Marketplace snapshot={snapshot} go={go} initial={param}/>;break
    case 'employees':content=param==='hire'||employee&&subpage==='edit'?<Hiring seed={role} key={view} snapshot={snapshot} employee={employee}
      done={()=>role?go('company'):showEmployee(employee?.employeeId??'')} back={()=>go(fromProposal?'overview':role?'marketplace/'+role.template_id:'employees')} openConnections={()=>go('connections')}/>:
      <Employees snapshot={snapshot} employee={employee} hire={hire} assign={assign} edit={id=>go('employees/'+id+'/edit')} view={showEmployee} open={open}/>;break
    case 'tasks':content=param==='new'?<TaskComposer key={view} snapshot={snapshot} initialId={subpage} done={open} hire={hire} back={()=>go('tasks')}/>:
      task?<TaskDetail key={task.taskId} task={task} snapshot={snapshot} open={open} back={()=>go('tasks')}/>:
      <TaskDirectory snapshot={snapshot} open={open} create={()=>assign()}/>;break
    case 'connections':content=<Connections key={snapshot.companyId} snapshot={snapshot} employees={()=>go('employees')}/>;break
    case 'approvals':content=<ApprovalInbox snapshot={snapshot} open={open}/>;break
    case 'usage':content=<Usage snapshot={snapshot}/>;break
    default:content=<Overview snapshot={snapshot} name={companyName} go={go} hire={hire} assign={()=>assign()} open={open}
      proposal={proposal} warning={createdPlan?.companyId===snapshot.companyId?createdPlan?.warning:undefined}/>
  }
  const spatial=current==='company'&&param!=='settings'&&!inProjects&&!create
  const model=snapshot.availability.model
  const available=model.status==='available'
  const modes=[['company',t('Operate','تشغيل')],['company/build',t('Build','بناء')],['company/inspect',t('Inspect','فحص')]]
  return <div className="wf-shell os-shell">
    <header className="os-header">
      <div className="os-identity">
        <a href="#company" className="wf-brand" aria-label="VISION Studio"><VisionMark/>VISION <small>Studio</small></a>
        <label className="wf-company-switch"><Icon name="hub" size={19}/>
          <select aria-label={tr("Switch company")} value={company?.id??'home'} onChange={e=>{
            if(e.target.value==='new')go('create-company')
            else {void changeCompany(e.target.value==='home'?null:e.target.value);go('company')}
          }}>
            {(legacyAvailable||!company)&&<option value="home">{legacyName}</option>}
            {portfolio.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
            <option value="new">{tr("+ Create a company")}</option>
          </select>
        </label>
      </div>
      <div className="os-modes">{modes.map(([id,label])=><a key={id} href={'#'+id}
        aria-current={spatial&&(view||'company')===id?'page':undefined}>{label}</a>)}</div>
      <div className="os-tools">
        <a className="os-provider" data-ready={available} href="#connections" title={model.id??t('Configure model access','إعداد الوصول للنموذج')}>
          <i/>{status==='offline'?t('Offline','غير متصل'):available?model.runtimeAdapter==='groq-chat-completions'?'Groq':'OpenAI':t('Local tools','أدوات محلية')}</a>
        <a href="#approvals" className="os-alert" title={t('Pending approvals','موافقات معلقة')}><Icon name="check" size={18}/>{pending}</a>
        <Language/>
      </div>
    </header>
    <nav className="os-rail" aria-label={tr("Company navigation")}>
      {navigation.map(([id,label,icon])=><a href={'#'+id} key={id} aria-label={id==='marketplace'?t('Marketplace','سوق الموظفين'):tr(label)} title={id==='marketplace'?t('Marketplace','سوق الموظفين'):tr(label)} aria-current={current===id&&!create&&!inProjects?'page':undefined}>
        <Icon name={icon} size={22}/></a>)}
      {snapshot.projectsEnabled&&snapshot.employees.some(emp=>emp.departmentId==='madar-strategy')&&<a href="#projects" aria-label={tr("Client projects")} title={tr("Client projects")} aria-current={inProjects?'page':undefined}><Icon name="marketing"/></a>}
      {company&&<a href="#company/settings" title={tr("Company details")} aria-label={tr("Company details")}><Icon name="knobs"/></a>}
      <a href="#demo" title={tr("Explore demo")} aria-label={tr("Explore demo")}><Icon name="play" size={18}/></a>
    </nav>
    <div className="wf-scroll" ref={screen}><main className={spatial?'os-page':'wf-page'} key={snapshot.companyId}>
      {status==='offline'&&<div className="wf-callout" role="alert"><strong>{tr("Connection interrupted")}</strong><p>{error}</p><Button onClick={()=>void refreshExecution()}>{tr("Retry")}</Button></div>}
      {current==='marketplace'&&proposal.length>0&&<a className="setup-return" href="#overview">
        <Icon name="layers" size={17}/>{t('Review your proposed team and custom suggestions','مراجعة الفريق المقترح والمهارات المخصّصة')}</a>}
      <Suspense fallback={<div className="wf-empty" role="status">{tr("Opening the office…")}</div>}>{content}</Suspense>
    </main></div>
  </div>
}
