import { lazy, Suspense, useEffect, useRef, useState, useMemo } from 'react'
import type { CSSProperties } from 'react'
import {useExecution} from '../app/executionClient'
import { useApprovalAgent, useRobotActivity } from '../app/Simulation'
import type { RobotIdentity } from '../contracts/studio'
import { attachments, deriveRooms } from '../studio/attachments'
import { useStudio, type StudioMode } from '../studio/store'
import { ActivityBadge } from './activityPresentation'
import { departments } from '../studio/templates'
import { SimulationPanel } from './SimulationPanel'
import './employee.css'
import { BuildPanel, templateIcon } from './BuildPanel'
import { CompanyTools, DepartmentEditor } from './EditorDialogs'
import { Icon, VisionMark } from './Icons'
import { RoomNavigator } from './RoomNavigator'
import './studio.css'

function DisplaySettings() {
  const dialog = useRef<HTMLDialogElement>(null)
  const quality = useStudio(s => s.quality)
  const setQuality = useStudio(s => s.setQuality)
  return <>
    <button type="button" className="icon-button settings-button" aria-label="Display settings" title="Display settings" onClick={() => dialog.current?.showModal()}><Icon name="knobs"/></button>
    <dialog className="display-dialog" ref={dialog} aria-labelledby="display-title" onClick={event => { if (event.target === dialog.current) dialog.current.close() }}>
      <div className="dialog-body">
        <div className="heading-row"><h2 id="display-title">Display settings</h2><button type="button" className="icon-button" aria-label="Close display settings" onClick={() => dialog.current?.close()}><Icon name="close"/></button></div>
        <fieldset><legend className="instrument-label">Render quality</legend>
          <div className="quality-options">{(['high','balanced'] as const).map(value => <label key={value}><input type="radio" name="render-quality" value={value} checked={value === quality} onChange={() => setQuality(value)}/>{value === 'high' ? 'High' : 'Balanced'}</label>)}</div>
        </fieldset>
      </div>
    </dialog>
  </>
}

function Header() {
  const running = useStudio(s => s.running)
  const toggleRunning = useStudio(s => s.toggleRunning)
  const clean = useStudio(s => s.cleanView)
  const toggleClean = useStudio(s => s.toggleCleanView)
  const showcase = useStudio(s => s.showcase)
  const leave = useStudio(s => s.leaveShowcase)
  const panel = useStudio(s => s.panelOpen)
  const setPanel = useStudio(s => s.setPanel)
  return <header className="studio-topbar">
    <span className="studio-brand"><VisionMark/>VISION</span>
    <span className="project-name">RoboCraft <span>2.0.0</span></span>
    <div className="header-actions">
      <button type="button" className={'simulation ' + (running ? 'running' : '')} onClick={toggleRunning} aria-label={running ? 'Pause simulation' : 'Resume simulation'} title={running ? 'Pause simulation' : 'Resume simulation'}>
        <span className="signal-dot"/><span>{running ? 'Simulation live' : 'Simulation paused'}</span><span className="sim-control"><Icon name={running ? 'pause' : 'play'} size={12}/></span>
      </button>
      {showcase && <button type="button" className="return-company" onClick={leave} title="Return to your saved company"><Icon name="left" size={15}/><span>Return to my company</span></button>}
      <button type="button" className="icon-button panel-toggle" aria-label={panel&&!clean?'Collapse studio panel':'Open studio panel'}
        title={panel&&!clean?'Collapse studio panel':'Open studio panel'} aria-expanded={panel&&!clean} aria-controls="room-inspector"
        onClick={()=>setPanel(clean||!panel)}><Icon name="panel"/></button>
      <button type="button" className="icon-button" aria-label={clean?'Exit clean view':'Clean view'}
        title={clean?'Exit clean view (C)':'Clean view (C)'} aria-keyshortcuts="C" aria-pressed={clean} onClick={toggleClean}><Icon name="clean"/></button>
      <DisplaySettings/>
      <CompanyTools/>
    </div>
  </header>
}

function RobotStatus({robot}: {robot:RobotIdentity}) {
  const status = useRobotActivity(robot.id)
  const approval=useApprovalAgent(robot.id)
  const running = useStudio(s => s.running)
  const follow = useStudio(s => s.followingRobot===robot.id)
  const focus = (tracking:boolean) => {
    const studio=useStudio.getState()
    studio.selectRobot(robot.id,false)
    studio.followRobot(tracking&&!follow?robot.id:null)
    if(!tracking) studio.camera('focusRobot')
  }
  return <>
    <div className="robot-card">
      <span className="robot-glyph"><Icon name="bot" size={22}/></span>
      <div className="robot-info"><strong>{robot.name}</strong><span className="role-line">{robot.role}</span></div>
      {status && <ActivityBadge activity={approval?'approval':status.activity} label={approval?undefined:status.label}/>}
    </div>
    {!running && <p className="room-subtitle pause-copy">Simulation paused</p>}
    {status && <dl className="robot-assignment">
      {status.executionMode&&<div><dt>Source</dt><dd>{status.executionMode==='model'?'AI execution':'Local tool execution'}</dd></div>}
      {status.task&&<div><dt>Task</dt><dd>{status.task}</dd></div>}
      {status.dependencies.length>0&&<div><dt>After</dt><dd>{status.dependencies.join(", ")}</dd></div>}
      <div><dt>Location</dt><dd>{status.location}</dd></div>
      {status.destination&&<div><dt>Heading to</dt><dd>{status.destination}</dd></div>}
      {status.partner&&<div><dt>Working with</dt><dd>{status.partner}</dd></div>}
    </dl>}
    <div className="robot-actions">
      <button type="button" className="secondary-action" onClick={()=>focus(false)}><Icon name="focus" size={14}/>Focus robot</button>
      <button type="button" title={follow?'Stop following':'Follow robot'} className="secondary-action" aria-pressed={follow}
        onClick={()=>focus(true)}><Icon name="follow" size={14}/>{follow?'Following':'Follow robot'}</button>
    </div>
  </>
}

function Inspector() {
  const selected = useStudio(s => s.selected)
  const selectedRobot = useStudio(s => s.selectedRobot)
  const workforce=useStudio(s=>s.workforce)
  const people=useExecution(s=>s.snapshot?.employees)?.filter(e=>e.departmentId===selected)??[]
  const person=people.find(p=>p.robotId===selectedRobot)??people[0]
  const mode = useStudio(s => s.mode)
  const open = useStudio(s => s.panelOpen)
  const clean = useStudio(s => s.cleanView)
  const setPanel = useStudio(s => s.setPanel)
  const camera = useStudio(s => s.camera)
  const preview = useStudio(s => s.previewOpen)
  const closePreview = useStudio(s => s.closePreview)
  const layout = useStudio(s => s.layout)
  const rooms = useMemo(() => deriveRooms(layout),[layout])
  const room = rooms.find(item => item.id === selected)
  const department = layout.departments.find(item => item.id === selected)
  const template = departments.find(item=>item.id===department?.templateId)
  const slot = attachments.find(item=>item.id===department?.slot)
  const operations = mode==='operations'
  const close = () => {
    if (preview) closePreview()
    setPanel(false)
    requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>(window.innerWidth>850?'.panel-toggle':'.inspector-launch')?.focus())
  }
  if(clean) return null
  return <>
    {!open && <button className="inspector-launch" aria-controls="room-inspector" aria-expanded={false}
      onClick={() => setPanel(true)}><Icon name="panel"/><span>{operations?'Workflow':room?.name ?? 'Rooms'}</span></button>}
    {open && <aside id="room-inspector" data-camera-panel aria-label={operations?'Operations panel':preview?'Expansion preview':'Room inspector'}
      className={'studio-inspector mobile-open'+(operations?' operations-panel':'')} style={{'--room-accent':room?.accent ?? '#9fa8ad'} as CSSProperties}>
      <div className="inspect-bar">
        <span><Icon name={operations?'operations':preview?'build':selectedRobot?'bot':'panel'} size={15}/>
          {operations?'Operations':preview?'Build preview':selectedRobot?'Robot inspector':mode==='build'?'Build inspector':'Inspector'}</span>
        <button type="button" className="inspector-close icon-button" title="Collapse panel"
          aria-label={preview?'Close expansion preview':operations?'Close operations panel':'Close room details'} onClick={close}><Icon name="close" size={16}/></button>
      </div>
      {operations ? <OperationsContent/> : <>
        {preview ? <BuildPanel/> : room ? <section className="inspect-body">
          <div className="department-heading">
            <div className="room-symbol"><Icon name={department ? templateIcon[department.templateId] : 'hub'} size={22}/></div>
            <div><h2>{room.name}</h2><p className="room-subtitle">{department ? room.name===template?.name?'Department':template?.name : 'Company gathering space'}</p></div>
          </div>
          {department&&(!workforce?<RobotStatus robot={department.robot}/>:person?<RobotStatus robot={{id:person.robotId,name:person.name,role:person.role,activity:'auto'}}/>:<p>Empty department</p>)}
          <div className="room-actions">
            <button type="button" className="focus-room" onClick={() => camera('focus')}><Icon name="focus" size={16}/>Focus room</button>
            {department && <DepartmentEditor key={department.id} department={department}/>}
          </div>
          <details className="operations-disclosure room-disclosure">
            <summary>Room details</summary>
            {slot && <p className="room-subtitle connection-label">Connected · {slot.label}</p>}
            <div className="accent-row"><span>Room accent</span><span className="swatch-label"><i/>{room.accent.toUpperCase()}</span></div>
          </details>
        </section> : <section className="inspect-body"><h2>Rooms</h2><p className="room-subtitle">Choose a room on the floor plan.</p></section>}
        <RoomNavigator/>
      </>}
    </aside>}
  </>
}

const EmployeePanel=lazy(()=>import('./EmployeePanel').then(module=>({default:module.EmployeePanel})))

function OperationsContent() {
  const [view,setView]=useState<'simulation'|'employees'>('simulation')
  return <>
    <div className="execution-tabs" role="group" aria-label="Operations view">
      <button type="button" className="secondary-action" aria-pressed={view==='simulation'} onClick={()=>setView('simulation')}>Simulation</button>
      <button type="button" className="secondary-action" aria-pressed={view==='employees'} onClick={()=>setView('employees')}>Employees</button>
    </div>
    {view==='simulation'?<SimulationPanel/>:<Suspense fallback={<p className="employee-panel" role="status">Opening employee execution…</p>}><EmployeePanel/></Suspense>}
  </>
}

function CameraTools() {
  const camera = useStudio(s => s.camera)
  return <div className="camera-tools" role="group" aria-label="Camera controls">
    {([['rotateLeft','left','Rotate left'],['rotateRight','right','Rotate right'],['zoomOut','minus','Zoom out'],['zoomIn','plus','Zoom in']] as const).map(([command,icon,label]) =>
      <button key={command} className="icon-button" type="button" onClick={() => camera(command)} aria-label={label} title={label}><Icon name={icon} size={16}/></button>)}
  </div>
}

const modes = [['observe','Observe','V'],['build','Build','B'],['operations','Operations','O']] as const

function ToolDock() {
  const mode = useStudio(s => s.mode)
  const setMode = useStudio(s => s.setMode)
  const camera = useStudio(s => s.camera)
  const selected = useStudio(s => s.selected)
  const clean = useStudio(s => s.cleanView)
  const undo = useStudio(s => s.undo)
  const redo = useStudio(s => s.redo)
  const canUndo = useStudio(s => s.past.length > 0)
  const canRedo = useStudio(s => s.future.length > 0)
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (e.repeat || e.altKey || document.querySelector('dialog[open]') || (e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)))) return
      if (e.ctrlKey || e.metaKey) {
        if(e.key.toLowerCase()==='z' || e.key.toLowerCase()==='y') {
          e.preventDefault()
          if(e.shiftKey || e.key.toLowerCase()==='y') redo()
          else undo()
        }
        return
      }
      const studio=useStudio.getState()
      const key=e.key.toLowerCase()
      const next=modes.find(mode=>mode[2].toLowerCase()===key)?.[0]
      if(next) studio.setMode(next)
      else if(key==='f' && studio.selected) studio.camera(studio.selectedRobot?'focusRobot':'focus')
      else if(key==='r') studio.camera('reset')
      else if(key==='c') studio.toggleCleanView()
      else if(key==='escape') {
        if(studio.cleanView) studio.toggleCleanView()
        else if(studio.previewOpen) studio.closePreview()
        else if(studio.followingRobot) studio.followRobot(null)
        else if(studio.panelOpen) studio.setPanel(false)
      }
    }
    window.addEventListener('keydown', shortcuts)
    return () => window.removeEventListener('keydown', shortcuts)
  }, [undo,redo])
  const changeMode = (next:StudioMode) => {
    if (mode===next && !clean && !useStudio.getState().panelOpen) useStudio.getState().setPanel(true)
    else setMode(next)
  }
  return <div className="studio-dock" role="group" aria-label="Studio tools">
    {!clean && <><div className="studio-modes" role="group" aria-label="Studio modes">
      {modes.map(([value,label,key])=><button key={value} type="button" aria-pressed={mode===value}
        aria-keyshortcuts={key} onClick={()=>changeMode(value)} title={label+' mode ('+key+')'}><Icon name={value}/><span>{label}</span></button>)}
    </div><i className="tool-divider"/></>}
    <button type="button" className="icon-button" aria-label="Focus selected room" disabled={!selected} onClick={() => camera('focus')} title="Focus selected room"><Icon name="focus"/></button>
    <button type="button" className="icon-button" aria-label="Reset camera" onClick={() => camera('reset')} title="Reset camera (R)"><Icon name="reset"/></button>
    {!clean && <><i className="tool-divider"/>
      <button type="button" className="icon-button" aria-label="Undo" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)"><Icon name="left" size={16}/></button>
      <button type="button" className="icon-button" aria-label="Redo" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)"><Icon name="right" size={16}/></button>
    </>}
  </div>
}

export function StudioUI() {
  const companyName = useStudio(s=>s.layout.companyName)
  const roomCount = useStudio(s=>s.layout.departments.length + 1)
  const clean = useStudio(s=>s.cleanView)
  const showcase = useStudio(s=>s.showcase)
  const notice = useStudio(s=>s.notice)
  const clearNotice = useStudio(s=>s.clearNotice)
  return <div className={"studio-hud"+(clean?" clean-view":"")}>
    <Header/>
    {!clean && <div className="studio-title"><h1>{companyName}</h1><div className="workspace-label"><span className="workspace-square"/>{showcase?"Showcase company":"Company studio"}</div></div>}
    <Inspector/>
    <ToolDock/><CameraTools/>
    <footer className="studio-footer">
      <span className="floor-title"><Icon name="layers" size={14}/>Ground floor</span>
      <span className="room-count">{roomCount} {roomCount===1?'room':'rooms'}</span>
      <span className="gesture-hints"><Icon name="orbit" size={14}/>Drag to orbit<span>·</span><Icon name="pan" size={13}/>Shift + drag to pan</span>
      <span className="projection">Orthographic view</span>
    </footer>
    {notice && <div className="studio-notice" role="status"><span>{notice}</span><button aria-label="Dismiss notice" onClick={clearNotice}><Icon name="close" size={14}/></button></div>}
  </div>
}
