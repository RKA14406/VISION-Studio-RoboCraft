import { lazy,Suspense,useEffect,useLayoutEffect,useRef,useState } from 'react'
import type { FormEvent } from 'react'
import type { CompanyProfile } from '../contracts/execution'
import { changeCompany,executionAPI,refreshExecution,restoreCompanySelection,useExecution,useExecutionPolling } from '../app/executionClient'
import { layoutKey,loadLayout } from '../studio/layout'
import { useStudio } from '../studio/store'
import { Icon,VisionMark } from '../ui/Icons'
import { ApprovalInbox } from './Approvals'
import { Connections,Employees,Overview,Usage } from './CompanyViews'
import { Hiring } from './Hiring'
import { Button,Empty,errorText,PageTitle } from './shared'
import { TaskDetail } from './TaskDetail'
import { TaskComposer,TaskDirectory } from './Tasks'
import './product.css'

const Studio=lazy(()=>import('../app/Studio').then(module=>({default:module.Studio})))
const Office=lazy(()=>import('./Office').then(module=>({default:module.Office})))

const navigation=[
  ['overview','Overview','layers'],['company','My Company','hub'],['employees','Employees','bot'],
  ['tasks','Tasks','operations'],['approvals','Approvals','check'],['connections','Connections','folder'],
  ['usage','Usage & costs','finance'],
] as const
const route=()=>location.hash.slice(1).replace(/^\//,'')
const defaultView='overview'
function legacyLayoutExists(){
  try{return localStorage.getItem(layoutKey)!==null}catch{return false}
}

function Welcome({create,demo}:{create:()=>void;demo:()=>void}){
  return <div className="wf-welcome">
    <header className="wf-welcome-header"><span className="wf-brand"><VisionMark/>VISION</span></header>
    <main className="wf-welcome-content">
      <div><h1>Build a company.<br/>Put your <em>AI team</em> to work.</h1>
        <p>Hire employees, give them real business work, and review important actions from your own virtual office.</p>
        <div className="wf-actions"><Button kind="primary" icon="plus" onClick={create}>Create my company</Button>
          <Button icon="play" onClick={demo}>Explore a demo company</Button></div>
      </div>
      <div className="wf-welcome-picture"><img src="/office-preview.webp" alt="Miniature VISION company with employees in six offices"/>
        <span><Icon name="hub" size={16}/> Demo office</span></div>
    </main>
  </div>
}

function CompanyForm({done,back,existing}:{done:(id:string)=>void;back:()=>void;existing?:CompanyProfile}){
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
      done(company.id)
    } catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  return <><PageTitle title={existing?'Company details':'Create your company'} subtitle={existing?'Update the profile and facts your team can use.':'Start with the basics. You can hire your first employee next.'}/>
    <form className="wf-card wf-form wf-company-form" onSubmit={submit}>
      <div className="wf-fields"><label>Company name<input name="name" defaultValue={existing?.name} placeholder="e.g. Cedar & Co." required maxLength={64}/></label>
        <label>Industry <small>Optional</small><input name="industry" defaultValue={existing?.industry} list="wf-industries" placeholder="Choose or type your own" maxLength={80}/>
          <datalist id="wf-industries">{['Retail','Professional services','Technology','Food & beverage','Education','Manufacturing'].map(name=><option key={name} value={name}/>)}</datalist></label></div>
      <label>What does your company do? <small>Optional</small><textarea name="description" defaultValue={existing?.description} rows={3} maxLength={500}
        placeholder="Describe what you offer and who you serve."/></label>
      <details className="wf-disclosure" open={!!existing?.knowledge||undefined}><summary>Add company knowledge · optional</summary>
        <label>Facts your team can refer to<textarea name="knowledge" defaultValue={existing?.knowledge} rows={4} maxLength={1600} placeholder="Products, working hours, service policies, or other helpful facts."/></label>
        <p>Employees can read these facts if you grant company knowledge access.</p>
      </details>
      {error&&<p className="wf-error" role="alert">{error}</p>}
      <div className="wf-form-footer"><Button onClick={back}>Back</Button><Button kind="primary" type="submit" icon="right" disabled={busy}>
        {busy?'Saving…':existing?'Save company':'Create company'}</Button></div>
    </form></>
}

export function CustomerApp(){
  const [view,setView]=useState(route)
  const snapshot=useExecution(s=>s.snapshot)
  const status=useExecution(s=>s.status)
  const error=useExecution(s=>s.error)
  const layoutName=useStudio(s=>s.layout.companyName)
  const [legacyName]=useState(()=>loadLayout().layout.companyName)
  const [legacySaved]=useState(legacyLayoutExists)
  const [legacyAvailable,setLegacyAvailable]=useState(legacySaved)
  const [menu,setMenu]=useState(false)
  const screen=useRef<HTMLDivElement>(null)
  const [section,param,subpage]=view.split('/')
  const demo=section==='demo'
  useExecutionPolling(!demo)
  useEffect(()=>{
    function read(){setView(route());setMenu(false)}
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
  },[snapshot?.companyId,company?.id,demo])
  useEffect(()=>{
    if(demo){useStudio.getState().enterShowcase();return}
    const frame=requestAnimationFrame(()=>{
      screen.current?.scrollTo(0,0)
      if(view)screen.current?.querySelector<HTMLElement>('h1[tabindex]')?.focus({preventScroll:true})
    })
    return ()=>cancelAnimationFrame(frame)
  },[view,demo])

  const go=(next:string)=>{
    if(next===view)return
    location.hash=next
    setView(next);setMenu(false)
  }
  const open=(id:string)=>go('tasks/'+id)
  const assign=(id?:string)=>go('tasks/new'+(id?'/'+id:''))
  const hire=()=>go('employees/hire')
  const showEmployee=(id:string)=>go('employees'+(id?'/'+id:''))
  if(demo)return <div className="wf-demo"><div className="wf-demo-banner"><span><Icon name="play" size={16}/>Demo company · simulated work</span>
    <Button onClick={()=>{useStudio.getState().leaveShowcase();go(ownsWorkspace?'overview':'welcome')}}>Exit demo company</Button></div>
    <Suspense fallback={<div className="scene-recovery" role="status">Opening demo office…</div>}><Studio/></Suspense></div>
  const create=section==='create-company'
  if(!snapshot&&!create)return <div className="wf-loading"><span className="wf-brand"><VisionMark/>VISION</span>
    {status==='offline'?<Empty icon="alert" title="Your workspace is unavailable" description={error??'Check that Studio is running.'}
      action={<Button kind="primary" onClick={()=>void refreshExecution()}>Try again</Button>}/>:<p role="status">Opening your workspace…</p>}</div>
  if(!snapshot)return null
  if(!ownsWorkspace&&!create)return <>
    {portfolio.length?<div className="wf-loading"><span className="wf-brand"><VisionMark/>VISION</span><h1>Choose your company</h1>
      <div className="wf-stack">{portfolio.map(item=><Button key={item.id} onClick={()=>{void changeCompany(item.id);go('overview')}}>{item.name}</Button>)}
        <Button kind="primary" onClick={()=>go('create-company')}>Create my company</Button></div></div>:
      <Welcome create={()=>go('create-company')} demo={()=>go('demo')}/>}
  </>
  if(create&&!ownsWorkspace)return <div className="wf-onboarding"><header className="wf-welcome-header"><span className="wf-brand"><VisionMark/>VISION</span></header>
    <div className="wf-onboarding-body" ref={screen}><CompanyForm back={()=>go('welcome')} done={id=>{void changeCompany(id);hire()}}/></div></div>

  const current=navigation.find(item=>item[0]===section)?.[0]??defaultView
  const title=navigation.find(item=>item[0]===current)![1]
  const companyName=company?.name??layoutName
  const pending=snapshot.tasks.filter(task=>task.approval).length
  const employee=snapshot.employees.find(person=>person.employeeId===param)
  const task=snapshot.tasks.find(task=>task.taskId===param)
  let content
  if(create)content=<CompanyForm back={()=>go('overview')} done={id=>{void changeCompany(id);hire()}}/>
  else switch(current){
    case 'company':content=param==='settings'&&company?<CompanyForm key={company.id} existing={company} done={()=>go('company')} back={()=>go('company')}/>:
      <Office snapshot={snapshot} assign={assign} hire={hire} view={showEmployee} open={open} settings={company?()=>go('company/settings'):undefined}/>;break
    case 'employees':content=param==='hire'||employee&&subpage==='edit'?<Hiring key={param} snapshot={snapshot} employee={employee}
      done={()=>showEmployee(employee?.employeeId??'')} back={()=>go('employees')} openConnections={()=>go('connections')}/>:
      <Employees snapshot={snapshot} employee={employee} hire={hire} assign={assign} edit={id=>go('employees/'+id+'/edit')} view={showEmployee} open={open}/>;break
    case 'tasks':content=param==='new'?<TaskComposer key={view} snapshot={snapshot} initialId={subpage} done={open} hire={hire} back={()=>go('tasks')}/>:
      task?<TaskDetail key={task.taskId} task={task} snapshot={snapshot} open={open} back={()=>go('tasks')}/>:
      <TaskDirectory snapshot={snapshot} open={open} create={()=>assign()}/>;break
    case 'connections':content=<Connections key={snapshot.companyId} snapshot={snapshot} employees={()=>go('employees')}/>;break
    case 'approvals':content=<ApprovalInbox snapshot={snapshot} open={open}/>;break
    case 'usage':content=<Usage snapshot={snapshot}/>;break
    default:content=<Overview snapshot={snapshot} name={companyName} go={go} hire={hire} assign={()=>assign()} open={open}/>
  }
  return <div className="wf-shell">
    <aside className={'wf-sidebar'+(menu?' wf-menu-open':'')}>
      <a href="#overview" className="wf-brand" aria-label="VISION overview"><VisionMark/>VISION</a>
      <label className="wf-company-switch"><span className="wf-sr">Switch company</span><span className="wf-company-initial" aria-hidden="true">{companyName.slice(0,1).toUpperCase()}</span>
        <select value={company?.id??'home'} onChange={e=>{
          if(e.target.value==='new')go('create-company')
          else {void changeCompany(e.target.value==='home'?null:e.target.value);go('overview')}
        }}>
          {(legacyAvailable||!company)&&<option value="home">{legacyName}</option>}
          {portfolio.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          <option value="new">+ Create a company</option></select>
      </label>
      <nav aria-label="Company navigation">{navigation.map(([id,label,icon])=><a href={'#'+id} key={id} aria-current={current===id&&!create?'page':undefined}>
        <Icon name={icon} size={18}/><span>{label}</span>{id==='approvals'&&pending>0&&<span className="wf-nav-count">{pending}</span>}</a>)}</nav>
      <div className="wf-sidebar-foot"><a href="#demo"><Icon name="play" size={17}/>Explore demo</a></div>
    </aside>
    <div className="wf-workspace">
      <header className="wf-topbar"><button type="button" className="wf-mobile-menu" onClick={()=>setMenu(!menu)} aria-expanded={menu} aria-label="Company navigation"><Icon name="panel"/></button>
        <span>{companyName}<Icon name="chevron" size={13}/><strong>{create?'New company':title}</strong></span>
        {pending>0&&<Button icon="alert" onClick={()=>go('approvals')}>{pending} pending {pending===1?'approval':'approvals'}</Button>}
        <span className="wf-owner-initial" title="Workspace owner" aria-label="Workspace owner">O</span>
      </header>
      <div className="wf-scroll" ref={screen}><main className="wf-page" key={snapshot.companyId}>
        {status==='offline'&&<div className="wf-callout"><strong>Connection interrupted</strong><p>{error}</p><Button onClick={()=>void refreshExecution()}>Retry</Button></div>}
        <Suspense fallback={<div className="wf-empty" role="status">Opening the office…</div>}>{content}</Suspense>
      </main></div>
    </div>
  </div>
}
