import {StaffActions,staffName} from './StaffActions'
import {taskTitle} from './shared'
import {tr} from '../ui/locale'
import { useEffect,useRef,useState } from 'react'
import {useExecution} from '../app/executionClient'
import {Network} from './Network'
import {Mission,modelReady,manualTools} from './Mission'
import {TaskDetail,eventText,hiddenEvents} from './TaskDetail'
import {taskActive,type Employee} from '../contracts/execution'
import {t,arabic} from './language'
import {abilityInfo,date,money} from './shared'
import { Studio } from '../app/Studio'
import { useStudio } from '../studio/store'
import { BuildPanel } from '../ui/BuildPanel'
import { RoomNavigator } from '../ui/RoomNavigator'
import { Icon } from '../ui/Icons'
import type { ExecutionSnapshot } from '../contracts/execution'
import { parseLayout } from '../studio/layout'
import type { CompanyLayout } from '../contracts/studio'
import { activeFor, Button, errorText, PageTitle, Status } from './shared'

export function Office({mode,go,snapshot,assign,hire,view,open,settings}:{mode:'operate'|'build'|'inspect';go:(path:string)=>void;snapshot:ExecutionSnapshot;assign:(id:string)=>void;
  hire:()=>void;view:(id:string)=>void;open:(id:string)=>void;settings?:()=>void}){
  const layout=useStudio(s=>s.layout)
  const selection=useStudio(s=>s.selected)
  const building=useStudio(s=>s.previewOpen)
  const selectedRobot=useStudio(s=>s.selectedRobot)
  const following=useStudio(s=>s.followingRobot)
  const notice=useStudio(s=>s.notice)
  const previous=useStudio(s=>s.past.at(-1))
  const next=useStudio(s=>s.future.at(-1))
  const running=useStudio(s=>s.running)
  const toggleRunning=useStudio(s=>s.toggleRunning)
  const camera=useStudio(s=>s.camera)
  const room=layout.departments.find(item=>item.id===selection)
  const members=snapshot.employees.filter(person=>person.departmentId===room?.id)
  const employee=members.find(person=>person.robotId===selectedRobot)
  const occupied=members.length>0
  const task=employee&&activeFor(employee,snapshot.tasks)
  const editing=mode==='build'
  const [network,map]=useState(false)
  const [narrow,collapse]=useState(false)
  const [clean,setClean]=useState(false)
  const [wide,widen]=useState(false)
  const [taskId,setTaskId]=useState('')
  const [missionId,track]=useState('')
  const [connection,showConnection]=useState(false)
  const quality=useStudio(s=>s.quality)
  const focus=snapshot.tasks.find(item=>item.taskId===taskId)
  const missions=snapshot.tasks.filter(item=>!item.parentTaskId)
  const current=missions.find(item=>taskActive(item.status))??missions[0]
  const tracked=missions.find(item=>item.taskId===missionId)??current
  const log=snapshot.tasks.flatMap(item=>item.events).filter(event=>!hiddenEvents.has(event.type)).sort((a,b)=>b.cursor-a.cursor).slice(0,8)
  const inspect=(id:string)=>{
    const latest=useExecution.getState().snapshot
    if(!latest||latest.companyId!==snapshot.companyId)return
    const item=latest.tasks.find(row=>row.taskId===id)
    if(!item)return
    if(item.project){open(id);return}
    const person=latest.employees.find(e=>e.employeeId===item.employeeId)
    if(person)studio().selectRobot(person.robotId,false)
    else studio().selectRoom('hub')
    showConnection(false);track(item.parentTaskId??id);setTaskId(id);collapse(false);setClean(false)
    if(editing)go('company/inspect')
  }
  function selectRoom(id:string,robotId?:string){if(robotId)studio().selectRobot(robotId,false);else studio().selectRoom(id);collapse(false);setTaskId('')}
  function select(person?:Employee){if(person)selectRoom(person.departmentId,person.robotId);else selectRoom('hub')}
  useEffect(()=>useStudio.subscribe((state,prev)=>{
    if(state.selectionRevision!==prev.selectionRevision||prev.selected!==state.selected||
      state.selectedRobot!==prev.selectedRobot||prev.followingRobot!==state.followingRobot){setTaskId('');collapse(false)}
  }),[])
  useEffect(()=>{
    collapse(false);setClean(false);showConnection(false)
    if(!editing&&studio().previewOpen)studio().closePreview()
  },[mode])
  useEffect(()=>{
    if(matchMedia('(prefers-reduced-motion: reduce)').matches&&studio().running)studio().toggleRunning()
    function escape(e:KeyboardEvent){if(e.key==='Escape')setClean(false)}
    window.addEventListener('keydown',escape)
    return ()=>{window.removeEventListener('keydown',escape);if(studio().previewOpen)studio().closePreview()}
  },[])
  useEffect(()=>{setRemove(false)},[selection])
  const [remove,setRemove]=useState(false)
  const [layoutMessage,setLayoutMessage]=useState('')
  const file=useRef<HTMLInputElement>(null)
  const studio=useStudio.getState
  const preview=()=>{map(false);studio().previewExpansion()}
  const keepsAssignments=(candidate:CompanyLayout|undefined)=>!!candidate&&snapshot.employees.every(person=>
    candidate.departments.some(office=>office.id===person.departmentId))
  function exportLayout(){
    const url=URL.createObjectURL(new Blob([studio().exportLayout()],{type:'application/json'}))
    const link=document.createElement('a')
    link.href=url;link.download='vision-floor-plan.json';link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  const controls=<>
    <div className="wf-camera"  role="group" aria-label={tr("Camera controls")}>
      {([['rotateLeft','left','Rotate left'],['rotateRight','right','Rotate right'],['zoomOut','minus','Zoom out'],
        ['zoomIn','plus','Zoom in'],['reset','reset','Reset view']] as const).map(([command,icon,label])=>
        <button type="button" key={command} aria-label={tr(label)} title={tr(label)} onClick={()=>camera(command)}><Icon name={icon} size={17}/></button>)}
    </div>
    <div className="wf-scene-caption">{running?tr('Ambient movement on'):tr('Ambient movement paused')} <button type="button" aria-label={running?tr('Pause ambient movement'):tr('Resume ambient movement')}
      onClick={toggleRunning}><Icon name={running?'pause':'play'} size={15}/></button>
      <button type="button" title={t('Switch quality','تغيير الجودة')} aria-label={t('Switch quality','تغيير الجودة')} onClick={()=>studio().setQuality(quality==='high'?'balanced':'high')}>{quality==='high'?'HD':'SD'}</button></div>
  </>
  const tools=<div className="os-overlay">
    <div className="os-toggle"><button aria-pressed={!network} onClick={()=>map(false)}><Icon name="hub" size={17}/>{t('3D Company','الشركة ثلاثية الأبعاد')}</button>
      <button aria-pressed={network} onClick={()=>map(true)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M11 8L6 15M13 8L18 15"/></svg>
        {t('Network','الشبكة')}</button></div>
    <div className="os-toggle">
      <button aria-label={t('Clean view','عرض نظيف')} title={t('Clean view','عرض نظيف')} onClick={()=>setClean(!clean)}><Icon name="clean" size={18}/></button>
      {!clean&&<button aria-label={t('Toggle inspector','إظهار أو إخفاء التفاصيل')} title={t('Toggle inspector','إظهار أو إخفاء التفاصيل')} onClick={()=>collapse(!narrow)}><Icon name="panel" size={18}/></button>}
    </div>
  </div>
  return <div className={'os-office'+(wide?' wide':'')+(clean?' clean':'')}>
    <div className="os-center">
      <div className="os-viewport">{tools}{network?<Network snapshot={snapshot} focus={focus??tracked} inspect={inspect} select={selectRoom}/>:<Studio work={{ar:arabic(),onRoom:selectRoom,onTask:inspect,taskId:taskId||tracked?.taskId}} officeControls={clean?<></>:controls}/>}</div>
      {!clean&&!editing&&<Mission snapshot={snapshot} employee={employee} select={select} inspect={inspect} hire={()=>go('marketplace')}/>}
    </div>
    {!narrow&&!clean&&<aside className="os-inspector wf-office-panel" aria-label={tr("Office details")}>
      <header><h2>{editing?t('Build company','بناء الشركة'):mode==='inspect'?t('Inspector','التفاصيل'):t('Mission Control','مركز المهام')}</h2>
        <button aria-label={t('Resize inspector','تغيير حجم اللوحة')} title={t('Resize inspector','تغيير حجم اللوحة')} onClick={()=>widen(!wide)}><Icon name="follow" size={16}/></button>
        <button aria-label={t('Close inspector','إغلاق اللوحة')} onClick={()=>collapse(true)}><Icon name="close" size={17}/></button>
      </header>
      <div className="os-panel" key={mode+selection+taskId+selectedRobot}>
      {notice&&<p role="status" className="wf-hint">{notice}</p>}
      {editing&&<div className="wf-actions">
        <Button kind="primary" icon="bot" onClick={()=>go('marketplace')}>{tr("Hire an AI employee")}</Button>
        {settings&&<Button icon="knobs" onClick={settings}>{tr("Company details")}</Button>}
        <Button onClick={()=>showConnection(!connection)}>{tr("Connections")}</Button>
      </div>}
      {editing&&connection&&<section className="os-section">
        <h3>Google Workspace</h3><p>{snapshot.google&&!snapshot.google.revoked?<><bdi>{snapshot.google.account}</bdi> · <bdi>{snapshot.google.range}</bdi></>:tr('Not connected')}</p>
        <h3>{t('AI model','نموذج الذكاء الاصطناعي')}</h3>
        <p>{snapshot.availability.model.id??tr('Not configured')}</p>
        <a href="#connections">{t('Manage connections','إدارة الاتصالات')}</a>
      </section>}
      {!editing&&focus?<><div className="wf-actions"><Button icon="left" onClick={()=>setTaskId('')}>{t('Team','الفريق')}</Button>
        <Button icon="follow" onClick={()=>open(focus.taskId)}>{t('Full details','التفاصيل الكاملة')}</Button></div>
        <TaskDetail key={focus.taskId} task={focus} snapshot={snapshot} open={inspect} back={()=>setTaskId('')}/></>:
      <>
        {mode==='inspect'&&!room&&<section className="os-section">
          <div className="os-line"><strong>{tr('Usage & costs')}</strong><a href="#usage">{money(snapshot.usageTotal?.estimatedMicrousd??0)}</a></div>
          <p>{t('Select a teammate to inspect their permissions or open a mission to review receipts.','اختر موظفاً لفحص صلاحياته أو افتح مهمة لمراجعة إيصالاتها.')}</p>
        </section>}
        {!editing&&current&&<button className="os-mission" onClick={()=>inspect(current.taskId)}><Status status={current.status}/><strong dir="auto">{taskTitle(current)}</strong>
          <small>{date(current.updatedAt)}</small></button>}
        {building&&editing?<BuildPanel/>:(editing||room)&&<div className="os-section">
          <div className="os-line"><strong>{room?.name??tr('Central hub')}</strong>
            {room&&<button className="wf-link" onClick={()=>studio().selectRoom('hub')}>{t('All rooms','كل المكاتب')}</button>}</div>
          {editing&&room&&<form key={room.id} className="wf-form wf-room-form" onSubmit={event=>{
            event.preventDefault();const values=new FormData(event.currentTarget)
            studio().updateDepartment(room.id,{name:String(values.get('name')),accent:String(values.get('accent'))})
          }}>
            <label>{tr("Office name")}<input name="name" defaultValue={room.name} required maxLength={64}/></label>
            <label>{tr("Accent color")}<input type="color" name="accent" defaultValue={room.accent}/></label>
            <Button type="submit">{tr("Save office")}</Button>
            {!occupied&&(remove?<><p>{tr("Remove this empty office from the floor plan?")}</p><div className="wf-actions">
              <Button onClick={()=>setRemove(false)}>{tr("Keep office")}</Button>
              <Button kind="danger" onClick={()=>{studio().removeRoom(room.id);setRemove(false)}}>{tr("Confirm removal")}</Button></div></>:
              <Button kind="quiet" onClick={()=>setRemove(true)}>{tr("Remove empty office")}</Button>)}
          </form>}
          {room&&<div className="os-team">
            <div className="os-line"><strong>{t('Department team','فريق القسم')} · {members.length}</strong>
              <button className="wf-link" onClick={()=>go('employees/hire')}>+ {t('Hire here','توظيف هنا')}</button></div>
            {(members.length>1||occupied&&!employee)&&<label>{t('Employee','الموظف')}<select className="os-search" value={employee?.employeeId??''}
              onChange={e=>select(members.find(person=>person.employeeId===e.target.value)!)}>
              <option disabled value="">{t('Choose employee','اختر موظفاً')}</option>
              {members.map(p=><option key={p.employeeId} value={p.employeeId}>{staffName(snapshot,p.employeeId)} · {p.role}</option>)}
            </select></label>}
          </div>}
          {employee?<>
            <div className="wf-employee-head"><span className="wf-row-icon"><Icon name="bot" size={23}/></span>
              <div><strong>{employee.name}</strong><p>{employee.role}</p></div></div>
            {task?<><Status status={task.status}/><button className="wf-link wf-office-task" onClick={()=>inspect(task.taskId)}>{taskTitle(task)}</button></>:
              <p>{snapshot.projectModel&&snapshot.projectModel===employee.model?tr('Available for client projects'):employee.model&&employee.executionBudget.maxCostMicrousd>0&&snapshot.availability.model.status==='available'?tr('Available for work'):manualTools(employee,snapshot).length?t('Ready for granted tools','جاهز للأدوات الممنوحة'):tr('AI tasks unavailable')}</p>}
            {mode==='inspect'&&<>
              <p dir="auto">{employee.instructions}</p>
              <div className="wf-tags">{employee.grantedCapabilities.map(id=><span key={id}>{tr(abilityInfo[id].label)}</span>)}</div>
              <p>{money(employee.executionBudget.maxCostMicrousd)} · {employee.model??t('No model','دون نموذج')}</p>
            </>}
            <div className="wf-actions">{!editing&&!modelReady(employee,snapshot)&&employee.runtimeAdapter!=='ollama-local'&&manualTools(employee,snapshot).length?
              <Button kind="primary" onClick={()=>document.querySelector<HTMLSelectElement>('.os-input select')?.focus()}>{t('Choose local tool','اختر أداة محلية')}</Button>:
              <Button kind="primary" disabled={!modelReady(employee,snapshot)&&employee.runtimeAdapter!=='ollama-local'} onClick={()=>assign(employee.employeeId)}>{tr("Assign task")}</Button>}
              <Button onClick={()=>view(employee.employeeId)}>{tr("View employee")}</Button></div>
            {!network&&<><Button kind="quiet" icon="focus" onClick={()=>{studio().selectRobot(employee.robotId,false);camera('focusRobot')}}>
              {selectedRobot?tr('Center employee'):tr('Find employee in office')}</Button>
            <Button kind="quiet" icon="follow" onClick={()=>{studio().selectRobot(employee.robotId,false);studio().followRobot(following===employee.robotId?null:employee.robotId)}}>
              {following===employee.robotId?tr('Stop following'):tr('Follow employee')}</Button></>}
            <StaffActions key={employee.employeeId} person={employee}/>
          </>:<p>{room?occupied?t('Select a teammate to inspect their work.','اختر موظفاً لعرض عمله.'):t('This department is empty.','هذا القسم فارغ.'):tr('The hub connects your departments. Select a room or robot in the office.')}</p>}
          {editing&&layout.departments.length<6&&<Button icon="plus" onClick={preview}>{tr("Add office")}</Button>}
          {editing&&<RoomNavigator showPorts={editing}/>}
          {editing&&<details className="wf-disclosure"><summary>{tr("Floor plan actions")}</summary>
            <div className="wf-actions"><Button onClick={()=>studio().undo()} disabled={!keepsAssignments(previous)}>{tr("Undo layout edit")}</Button>
              <Button onClick={()=>studio().redo()} disabled={!keepsAssignments(next)}>{tr("Redo layout edit")}</Button>
              <Button onClick={exportLayout}>{tr("Export layout")}</Button><Button onClick={()=>file.current?.click()}>{tr("Import layout")}</Button></div>
            <input ref={file} type="file" hidden accept=".json,application/json" aria-label={tr("Import layout file")} onChange={async event=>{
              const source=event.currentTarget.files?.[0]
              event.currentTarget.value=''
              if(!source)return
              try{
                if(source.size>64*1024)throw Error('Choose a layout file under 64 KB.')
                const candidate=parseLayout(await source.text())
                if(!keepsAssignments(candidate))throw Error('This layout would remove or move an assigned employee. Move employees in their profiles first.')
                if(!studio().importLayout(JSON.stringify(candidate)))throw Error('The floor plan could not be saved.')
                setLayoutMessage('Floor plan imported.')
              }catch(e){setLayoutMessage(errorText(e))}
            }}/>
            {layoutMessage&&<p role="status">{layoutMessage}</p>}
          </details>}
        </div>}
        {!editing&&<>
          <div className="os-line"><h3>{t('Employees','الموظفون')} ({snapshot.employees.length})</h3><button className="wf-link" onClick={()=>go('marketplace')}>+ {t('Hire','توظيف')}</button></div>
          {snapshot.employees.map(person=>{
            const dept=layout.departments.find(d=>d.id===person.departmentId)
            const item=activeFor(person,snapshot.tasks)
            return <button key={person.employeeId} className="os-person" aria-pressed={person===employee} onClick={()=>select(person)}>
              <span style={{color:dept?.accent}}><Icon name={dept?.templateId==='engineering'?'code':dept?.templateId==='custom'?'bot':dept?.templateId??'bot'} size={23}/></span>
              <span><strong dir="auto">{staffName(snapshot,person.employeeId)}</strong><small dir="auto">{dept?.name??person.role}</small></span>
              {item?<Status status={item.status}/>:<small>{modelReady(person,snapshot)?t('Ready','جاهز'):person.runtimeAdapter==='ollama-local'?t('Projects','مشاريع'):manualTools(person,snapshot).length?t('Tools ready','الأدوات جاهزة'):person.grantedCapabilities.includes('company.delegate-task')?t('Coordinator','منسق'):t('AI off','دون نموذج')}</small>}
            </button>
          })}
          <div className="os-line"><h3>{t('Activity','النشاط')}</h3><a href="#tasks">{t('History','السجل')}</a></div>
          {!log.length&&<p>{t('Assigned tasks, decisions and tool results will appear here. Robot movement is decorative.','ستظهر المهام والقرارات ونتائج الأدوات هنا. حركة الروبوتات للعرض فقط.')}</p>}
          {log.map(event=><button className="os-event" key={event.eventId} onClick={()=>inspect(event.taskId)}>
            <time>{new Date(event.occurredAt).toLocaleTimeString(arabic()?'ar':'en-GB',{hour:'2-digit',minute:'2-digit'})}</time>
            <span><strong>{staffName(snapshot,event.employeeId)}</strong><small dir="auto">{eventText(event)}</small></span>
          </button>)}
          <details className="wf-disclosure"><summary>{t('Floor plan','مخطط المكاتب')}</summary><RoomNavigator showPorts={false}/></details>
        </>}
      </>}
      </div>
    </aside>}
  </div>
}
