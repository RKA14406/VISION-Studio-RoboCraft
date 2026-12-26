import {StaffActions,staffName} from './StaffActions'
import {taskTitle} from './shared'
import {t} from './language'
import {manualTools,modelReady} from './Mission'
import {tr} from '../ui/locale'
import { useState } from 'react'
import type {Role} from './catalog'
import { taskActive } from '../contracts/execution'
import type { Employee,ExecutionSnapshot } from '../contracts/execution'
import { executionAPI,refreshExecution } from '../app/executionClient'
import { useStudio } from '../studio/store'
import { Icon } from '../ui/Icons'
import { activeFor,abilityAvailable,abilityInfo,Button,Empty,errorText,money,PageTitle,Status } from './shared'
import { TaskRows } from './Tasks'

export function Overview({snapshot,name,go,hire,assign,open,proposal,warning}:{snapshot:ExecutionSnapshot;name:string;proposal:Role[];warning?:string;
  go:(view:string)=>void;hire:()=>void;assign:()=>void;open:(id:string)=>void}){
  const roots=snapshot.tasks.filter(task=>!task.parentTaskId)
  const active=roots.filter(task=>taskActive(task.status))
  const approvals=snapshot.tasks.filter(task=>task.approval||task.project?.review)
  const attention=roots.filter(task=>!taskActive(task.status)&&!['completed','cancelled'].includes(task.status))
  const artifacts=snapshot.tasks.flatMap(task=>task.artifacts.map(artifact=>({artifact,task}))).slice(0,4)
  const hasAbilities=snapshot.employees.some(employee=>employee.grantedCapabilities.some(capability=>abilityAvailable(capability,snapshot,employee)))
  const connected=!!snapshot.google&&!snapshot.google.revoked
  const checklist=[
    {label:tr('Create your company'),done:true,action:()=>go('company')},
    {label:tr('Hire your first employee'),done:!!snapshot.employees.length,action:hire},
    {label:tr('Choose employee abilities'),done:hasAbilities,action:()=>go('employees')},
    {label:tr('Connect accounts if needed'),done:connected,action:()=>go('connections'),optional:true},
    {label:tr('Assign your first task'),done:!!roots.length,action:assign},
  ]
  return <>
    <PageTitle title={tr("Overview")} subtitle={tr("See what your team is doing and what needs your attention.")}
      actions={<><Button icon="bot" onClick={hire}>{tr("Hire an AI employee")}</Button><Button kind="primary" icon="plus" onClick={assign}>{tr("New task")}</Button></>}/>
    {warning&&<p className="wf-error" role="alert">{warning}</p>}
    {proposal.length>0&&<section className="wf-card wf-content-card setup-review">
      <div className="wf-card-heading"><h2>{t('Proposed team','الفريق المقترح')}</h2>
        <a href="#employees">{snapshot.employees.length} {t('hired employees','موظفين معيّنين')}</a></div>
      <p>{t('These are your original suggestions. Each confirmed hire creates a separate employee.',
        'هذه اقتراحاتك الأولية. كل تعيين تؤكّده ينشئ موظفًا مستقلًا.')}</p>
      {proposal.map(role=><div className="setup-review-row" key={role.template_id}>
        <div><strong>{t(role.name.en,role.name.ar)}</strong><small>{t(role.department.name.en,role.department.name.ar)}</small></div>
        <span>{role.abilities.map(id=>tr(abilityInfo[id].label)).join(t(', ','، '))||tr('None selected')}</span>
        <a href={'#employees/hire/'+role.template_id+'/proposal'}>{t('Configure hire','إعداد التوظيف')}</a>
      </div>)}
    </section>}
    <section className="wf-overview-hero"><div>
      <h2>{name}</h2><p>{snapshot.company?.description||tr('Your team, office, and ongoing work in one place.')}</p>
      <Button icon="layers" onClick={()=>go('company')}>{tr("Open my office")}</Button>
    </div><img src="/office-preview.webp" alt={tr("Preview of the miniature VISION office")}/></section>
    <div className="wf-metrics">
      <button className="wf-metric" onClick={()=>go('employees')}><Icon name="bot"/><strong>{snapshot.employees.filter(employee=>manualTools(employee,snapshot).length||employee.model&&(employee.executionBudget.maxCostMicrousd>0||employee.model===snapshot.projectModel)).length}</strong><span>{tr("Enabled employees")}</span></button>
      <button className="wf-metric" onClick={()=>go('tasks')}><Icon name="operations"/><strong>{active.length}</strong><span>{tr("Tasks in progress")}</span></button>
      <button className="wf-metric" onClick={()=>go('approvals')}><Icon name="check"/><strong>{approvals.length}</strong><span>{tr("Pending approvals")}</span></button>
      <button className="wf-metric" onClick={()=>go('usage')}><Icon name="finance"/><strong>{money(snapshot.usageTotal?.estimatedMicrousd??0)}</strong><span>{tr("Estimated inference")}</span></button>
    </div>
    <div className="wf-two-column wf-overview-columns">
      <section className="wf-card"><div className="wf-panel-head"><h2>{!roots.length?tr('Current work'):tr('Recent tasks')}</h2><button className="wf-link" onClick={()=>go('tasks')}>{tr("All tasks")}</button></div>
        {roots.length?<TaskRows snapshot={snapshot} tasks={[...new Map([...active,...attention,...roots].map(task=>[task.taskId,task])).values()].slice(0,5)} open={open}/>:
          <Empty icon="operations" title={tr("Your first task starts here")} description={tr("Give an employee an objective and follow their progress.")} action={<Button onClick={assign}>{tr("Assign a task")}</Button>}/>}
      </section>
      {(!roots.length||!hasAbilities)&&<section className="wf-card"><div className="wf-panel-head"><h2>{tr("Get set up")}</h2></div>
        <ul className="wf-checklist">{checklist.map(item=><li key={item.label}><button onClick={item.action}>
          <span className={item.done?'wf-step-done':'wf-step-todo'}>{item.done&&<Icon name="check" size={13}/>}</span>
          <span>{item.label}{item.optional&&!item.done&&<small>{tr("Optional")}</small>}</span><Icon name="chevron" size={14}/></button></li>)}</ul>
      </section>}
      {artifacts.length>0&&<section className="wf-card wf-content-card"><h2>{tr("Recent deliverables")}</h2>
        <ul className="wf-plain-list">{artifacts.map(({artifact,task})=><li key={artifact.artifactId}><Icon name="folder"/>
          <a href={executionAPI.artifact(artifact.artifactId)} download={artifact.name}>{artifact.name}</a>
          <button className="wf-link" onClick={()=>open(task.taskId)}>{tr("View task")}</button></li>)}</ul></section>}
    </div>
  </>
}

export function Employees({snapshot,employee,hire,assign,edit,view,open}:{snapshot:ExecutionSnapshot;employee?:Employee;
  hire:()=>void;assign:(id:string)=>void;edit:(id:string)=>void;view:(id:string)=>void;open:(id:string)=>void}){
  const layout=useStudio(s=>s.layout)
  const people=employee?[employee]:snapshot.employees
  return <>
    <PageTitle title={employee?staffName(snapshot,employee.employeeId):tr('Employees')} subtitle={employee?employee.role:tr('Manage your team, their abilities, and the work they’re doing.')}
      actions={employee?<Button onClick={()=>view('')} icon="left">{tr("All employees")}</Button>:<Button kind="primary" icon="plus" onClick={hire}>{tr("Hire an AI employee")}</Button>}/>
    {!people.length?<Empty icon="bot" title={tr("Build your team")} description={tr("Hire a customizable assistant and give it abilities that match your business.")}
      action={<Button kind="primary" onClick={hire}>{tr("Hire an AI employee")}</Button>}/>:<div className={employee?'wf-stack':'wf-employee-grid'}>{people.map(person=>{
      const current=activeFor(person,snapshot.tasks)
      const local=!!snapshot.projectModel&&person.model===snapshot.projectModel
      const ready=local||modelReady(person,snapshot)
      const office=layout.departments.find(room=>room.id===person.departmentId)
      const linked=!!snapshot.google&&!snapshot.google.revoked&&person.connectedAccountRefs.includes(snapshot.google.id)
      const tasks=snapshot.tasks.filter(task=>task.employeeId===person.employeeId)
      const cost=tasks.reduce((sum,task)=>sum+task.usage.estimatedMicrousd,0)
      return <section className="wf-card wf-content-card wf-employee" style={{borderInlineStartColor:office?.accent}} key={person.employeeId}>
        <div className="wf-employee-head"><span className="wf-employee-avatar" style={{color:office?.accent}}><Icon name={office?.templateId==="engineering"?"code":office?.templateId==="custom"?"bot":office?.templateId??"bot"} size={27}/></span><div>{employee?<strong>{tr('Abilities')}</strong>:<><h2>{staffName(snapshot,person.employeeId)}</h2><p>{person.role}</p></>}</div>
          {current?<Status status={current.status}/>:<span className="wf-status"><i/>{ready?tr('Ready'):manualTools(person,snapshot).length?t('Tools ready','الأدوات جاهزة'):person.grantedCapabilities.includes('company.delegate-task')?t('Coordinator','منسق'):tr('AI unavailable')}</span>}</div>
        <p className="wf-employee-meta">{office?.name??tr('Office not in this floor plan')} · {local?tr('Local projects'):linked?tr('Google Workspace authorized'):tr('No connected account access')}</p>
        {employee&&<><p dir="auto" className="wf-result">{person.instructions}</p>
        <p>{person.operatingMode==='bounded'?t('Bounded autonomous · local only','ذاتي مقيّد · محلي فقط'):person.operatingMode==='human-led'?t('Human-led · review every tool','بإدارة بشرية · مراجعة كل أداة'):t('Human-assisted','بمساعدة بشرية')} · {money(person.executionBudget.maxCostMicrousd)} {t('per task','لكل مهمة')}</p></>}
        <div className="wf-tags">{person.grantedCapabilities.length?person.grantedCapabilities.map(id=>
          <span key={id}>{tr(abilityInfo[id].label)}{(person.approvalPolicies.includes(id)||id==='github.inspect-public'||id==='google-drive.upload-artifacts')&&t(' · Approval',' · موافقة')}{!abilityAvailable(id,snapshot,person)&&tr(' · unavailable')}</span>):<span>{tr("No tool abilities selected")}</span>}</div>
        {current&&<p><button className="wf-link" onClick={()=>open(current.taskId)}>{taskTitle(current)}</button></p>}
        {tasks.length>0&&<p className="wf-employee-meta">{money(cost)}{tr(" estimated across ")}{tasks.length}{tr(" recent task")}{tasks.length===1?'':tr('s')}</p>}
        <div className="wf-actions">{!ready&&office&&manualTools(person,snapshot).length?
          <Button kind="primary" onClick={()=>{useStudio.getState().selectRobot(person.robotId,false);location.hash='company'}}>{t('Open local tools','فتح الأدوات المحلية')}</Button>:
          <Button kind="primary" onClick={()=>assign(person.employeeId)} disabled={!ready}>{tr("Assign task")}</Button>}
          <Button onClick={()=>edit(person.employeeId)}>{tr("Edit employee")}</Button>
          {!employee&&<Button kind="quiet" onClick={()=>view(person.employeeId)}>{tr("View employee")}</Button>}</div>
        {employee&&<StaffActions key={person.employeeId} person={person} afterRemoval={()=>view('')}/>}
        {employee&&tasks.length>0&&<><h3>{tr("Recent work")}</h3><TaskRows snapshot={snapshot} tasks={tasks} open={open}/></>}
      </section>
    })}</div>}
  </>
}

export function Connections({snapshot,employees}:{snapshot:ExecutionSnapshot;employees:()=>void}){
  const [filter,setFilter]=useState('')
  const [category,changeCategory]=useState('all')
  const model=snapshot.availability.model
  const matches=(id:string,keywords:string)=>(category==='all'||category===id)&&keywords.toLowerCase().includes(filter.trim().toLowerCase())
  const integrations=[
    ['GitHub',t('Requires authorization','يتطلب موافقة'),t('Public repository metadata · exact owner approval per read','بيانات المستودعات العامة بموافقة لكل قراءة')],
    ['Gmail · WhatsApp Business · Meta',t('Planned','مخطط'),t('No messaging or publishing connector','لا يوجد اتصال للمراسلة أو النشر')],
    ['Replit · MCP',t('Unavailable','غير متوفر'),t('No remote tools configured','لا توجد أدوات بعيدة مهيأة')],
    ['OpenAI · Groq',t('Ready to configure','جاهز للإعداد'),t('Host configuration and a spending limit required. See active model above.','يتطلب إعداد الخادم وحداً للإنفاق. راجع النموذج أعلاه.')]
  ].filter(row=>matches('providers',row.join(' ')))
  const google=matches('workspace','Google Workspace Sheets Drive جوجل جداول درايف')
  const inference=matches('model',[model.id,model.runtimeAdapter,'AI model نموذج'].join(' '))
  const media=matches('media','FFmpeg Python PNG MP4 media فيديو صور وسائط')
  const [confirm,setConfirm]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const connection=snapshot.google
  const active=!!connection&&!connection.revoked
  const recentError=snapshot.tasks.find(task=>task.error&&task.events.some(event=>event.type==='external.responded'&&
    /(?:Google|OAuth).*HTTP [45]\d\d/i.test(event.summary)&&!/HTTP 404/.test(event.summary)))?.error
  return <>
    <PageTitle title={tr("Connections")} subtitle={tr("Choose which company resources your employees can use.")}/>
    <div className="market-filters">
      <input className="os-search" type="search" value={filter} onChange={e=>setFilter(e.target.value)} aria-label={t('Search connections','البحث في الاتصالات')} placeholder={t('Search connections','البحث في الاتصالات')}/>
      <select className="os-search" aria-label={t('Category','الفئة')} value={category} onChange={e=>changeCategory(e.target.value)}>
        <option value="all">{t('All categories','كل الفئات')}</option><option value="workspace">Google Workspace</option>
        <option value="providers">{t("Providers","المزودون")}</option><option value="model">{t('Inference','النموذج')}</option><option value="media">{t('Local media','الوسائط المحلية')}</option>
      </select>
      <Button icon="reset" onClick={()=>void refreshExecution()}>{t('Refresh status','تحديث الحالة')}</Button>
    </div>
    <div className="os-integrations">
    {google&&<section className="wf-card wf-content-card wf-connection"><div className="wf-card-heading">
      <div className="wf-employee-head"><span className="wf-row-icon"><Icon name="folder" size={22}/></span><div><h2>Google Workspace</h2><p>{tr("Google Sheets and Google Drive")}</p></div></div>
      <span className={'wf-status'+(active?' wf-status-completed':'')}><i/>{active?t('Configured · verified on use','تم الإعداد · التحقق عند الاستخدام'):connection?.revoked?tr('Access removed'):tr('Not connected')}</span></div>
      {active?<><dl className="wf-facts"><div><dt>{tr("Account")}</dt><dd>{connection.account}</dd></div>
        <div><dt>{tr("Spreadsheet")}</dt><dd><a target="_blank" rel="noreferrer" href={'https://docs.google.com/spreadsheets/d/'+connection.spreadsheetId+'/edit'}>{tr("View authorized spreadsheet")}</a><small>{tr("Read range ")}{connection.range}</small></dd></div>
        <div><dt>{tr("Private folder")}</dt><dd><a target="_blank" rel="noreferrer" href={'https://drive.google.com/drive/folders/'+connection.folderId}>{tr("View authorized folder")}</a><small>{tr("Upload task files with owner approval")}</small></dd></div>
        <div><dt>{tr("Employees with access")}</dt><dd>{snapshot.employees.filter(employee=>employee.connectedAccountRefs.includes(connection.id))
          .map(employee=>employee.name).join(', ')||tr('None yet')}</dd></div></dl>
        {confirm?<div className="wf-callout"><p>{tr("Remove this company's Google access? Existing files stay in Drive and employees lose access immediately.")}</p>
          <div className="wf-actions"><Button onClick={()=>setConfirm(false)}>{tr("Keep access")}</Button><Button kind="danger" disabled={busy} onClick={async()=>{
            setBusy(true);setError('')
            try{await executionAPI.revokeGoogle(connection.id);setConfirm(false)}catch(e){setError(errorText(e))}finally{setBusy(false)}
          }}>{tr("Confirm removal")}</Button></div></div>:
          <div className="wf-actions"><Button icon="bot" onClick={employees}>{tr("Manage employee access")}</Button><Button onClick={()=>setConfirm(true)}>{tr("Remove connection")}</Button></div>}
      </>:<>
        <p>{connection?.revoked?tr('This connection was removed from the company.'):tr('Connect a dedicated spreadsheet and private Drive folder to give your employees access to current business data.')}</p>
        <details className="wf-disclosure"><summary>{tr("Set up a company connection")}</summary>
          <p>{tr("Use your company ID with the VISION Desktop OAuth launcher on the machine running Studio. After you authorize the two resources, reopen Studio and check the connection here.")}</p>
          <p>{tr("Company ID ")}<code>{snapshot.companyId}</code></p><Button onClick={()=>void refreshExecution()}>{tr("Check connection status")}</Button>
        </details>
      </>}
      {active&&recentError&&<p className="wf-hint">{tr("Recent Google Workspace issue: ")}{recentError}</p>}
      {error&&<p className="wf-error" role="alert">{error}</p>}
    </section>}
    {inference&&<section className="wf-card wf-content-card">
      <div className="wf-card-heading"><h2>{t('AI model','نموذج الذكاء الاصطناعي')}</h2>
        <span className="wf-status">{model.status==='available'?t('Configured','تم الإعداد'):model.status==='not-authorized'?t('Not authorized','غير مصرح'):t('Not configured','غير مهيأ')}</span></div>
      <p dir="auto">{model.id??t('Configure a provider, key and spending cap in the host launcher.','أعد مزود الخدمة والمفتاح وحد الإنفاق في مشغّل الخادم.')}</p>
      <dl className="wf-facts">
        <div><dt>{t('Maximum per task','الحد الأقصى لكل مهمة')}</dt><dd>{money(snapshot.availability.maxTaskMicrousd)}</dd></div>
        <div><dt>{t('Enabled employees','الموظفون المفعّلون')}</dt><dd>{snapshot.employees.filter(p=>modelReady(p,snapshot)).map(p=>p.name).join(', ')||'—'}</dd></div>
      </dl>
      <a href="#usage">{tr('Usage & costs')}</a>
    </section>}
    {media&&<section className="wf-card wf-content-card">
      <div className="wf-card-heading"><h2>{t('Local media','الوسائط المحلية')}</h2><span className="wf-status">{snapshot.availability.media?t('Available','متاح'):t('Unavailable','غير متوفر')}</span></div>
      <p>{t('Python and FFmpeg render posters and five-second videos locally. Each tool requires an employee grant.','يعالج بايثون وFFmpeg الملصقات والفيديو لخمس ثوان محلياً. تتطلب كل أداة صلاحية للموظف.')}</p>
      <Button onClick={employees}>{tr('Manage employee access')}</Button>
    </section>}
    {integrations.map(([title,status,details])=><section className="wf-card wf-content-card" key={title}>
      <div className="wf-card-heading"><h2>{title}</h2><span className="wf-status">{status}</span></div><p>{details}</p></section>)}
    {!google&&!inference&&!media&&!integrations.length&&<p>{t('No matching connections','لا توجد اتصالات مطابقة')}</p>}
    </div>
  </>
}

export function Usage({snapshot}:{snapshot:ExecutionSnapshot}){
  const totals=snapshot.usageTotal
  return <>
    <PageTitle title={tr("Usage & costs")} subtitle={tr("Review recorded model usage and the limits that apply to it.")}/>
    <div className="wf-metrics"><div className="wf-metric"><Icon name="bot"/><strong>{snapshot.employees.filter(employee=>employee.model&&employee.executionBudget.maxCostMicrousd>0).length}</strong><span>{tr("Enabled employees")}</span></div>
      <div className="wf-metric"><Icon name="operations"/><strong>{totals?.requests??0}</strong><span>{tr("Model requests")}</span></div>
      <div className="wf-metric"><Icon name="finance"/><strong>{money(totals?.estimatedMicrousd??0)}</strong><span>{tr("Estimated model cost")}</span></div>
      <div className="wf-metric"><Icon name="think"/><strong>{((totals?.inputTokens??0)+(totals?.outputTokens??0)).toLocaleString()}</strong><span>{tr("Tokens recorded")}</span></div>
    </div>
    <section className="wf-card wf-content-card"><h2>{tr("Spending controls")}</h2>
      <p>{tr("Provider inference is an estimate based on recorded tokens. VISION subscription pricing is not configured.")}</p>
      <dl className="wf-facts"><div><dt>{tr("Shared inference limit")}</dt><dd>{snapshot.spendingLimitMicrousd===undefined?tr('Live inference is not configured'):money(snapshot.spendingLimitMicrousd)+tr(' across the local installation')}</dd></div>
        <div><dt>{tr("Company inference pending confirmation")}</dt><dd>{money(totals?.unconfirmedMicrousd??0)}</dd></div>
        {snapshot.employees.map(employee=><div key={employee.employeeId}><dt>{employee.name}</dt><dd>{money(employee.executionBudget.maxCostMicrousd)}{tr(" per task")}</dd></div>)}</dl>
    </section>
  </>
}
