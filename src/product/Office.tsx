import { useRef,useState } from 'react'
import { Studio } from '../app/Studio'
import { useStudio } from '../studio/store'
import { BuildPanel } from '../ui/BuildPanel'
import { RoomNavigator } from '../ui/RoomNavigator'
import { Icon } from '../ui/Icons'
import type { ExecutionSnapshot } from '../contracts/execution'
import { parseLayout } from '../studio/layout'
import type { CompanyLayout } from '../contracts/studio'
import { activeFor, Button, errorText, PageTitle, Status } from './shared'

export function Office({snapshot,assign,hire,view,open,settings}:{snapshot:ExecutionSnapshot;assign:(id:string)=>void;
  hire:()=>void;view:(id:string)=>void;open:(id:string)=>void;settings?:()=>void}){
  const layout=useStudio(s=>s.layout)
  const selection=useStudio(s=>s.selected)
  const building=useStudio(s=>s.previewOpen)
  const selectedRobot=useStudio(s=>s.selectedRobot)
  const following=useStudio(s=>s.followingRobot)
  const previous=useStudio(s=>s.past.at(-1))
  const next=useStudio(s=>s.future.at(-1))
  const running=useStudio(s=>s.running)
  const toggleRunning=useStudio(s=>s.toggleRunning)
  const camera=useStudio(s=>s.camera)
  const room=layout.departments.find(item=>item.id===selection)
  const employee=snapshot.employees.find(person=>person.robotId===room?.robot.id)
  const occupied=!!employee||snapshot.employees.some(person=>person.departmentId===room?.id)
  const task=employee&&activeFor(employee,snapshot.tasks)
  const [editing,setEditing]=useState(false)
  const [remove,setRemove]=useState(false)
  const [layoutMessage,setLayoutMessage]=useState('')
  const file=useRef<HTMLInputElement>(null)
  const studio=useStudio.getState
  const preview=()=>{setEditing(true);studio().previewExpansion()}
  const keepsAssignments=(candidate:CompanyLayout|undefined)=>!!candidate&&snapshot.employees.every(person=>
    candidate.departments.some(office=>office.id===person.departmentId&&office.robot.id===person.robotId))
  function exportLayout(){
    const url=URL.createObjectURL(new Blob([studio().exportLayout()],{type:'application/json'}))
    const link=document.createElement('a')
    link.href=url;link.download='vision-floor-plan.json';link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  const controls=<>
    <div className="wf-camera" role="group" aria-label="Camera controls">
      {([['rotateLeft','left','Rotate left'],['rotateRight','right','Rotate right'],['zoomOut','minus','Zoom out'],
        ['zoomIn','plus','Zoom in'],['reset','reset','Reset view']] as const).map(([command,icon,label])=>
        <button type="button" key={command} aria-label={label} title={label} onClick={()=>camera(command)}><Icon name={icon} size={17}/></button>)}
    </div>
    <div className="wf-scene-caption">{running?'Ambient movement on':'Ambient movement paused'} <button type="button" aria-label={running?'Pause ambient movement':'Resume ambient movement'}
      onClick={toggleRunning}><Icon name={running?'pause':'play'} size={15}/></button></div>
  </>
  return <>
    <PageTitle title="My Company" subtitle="Explore your office, select a teammate, or edit the floor plan."
      actions={<>{settings&&<Button icon="knobs" onClick={settings}>Company details</Button>}<Button icon={editing?'check':'edit'} onClick={()=>{
        if(editing&&building)studio().closePreview()
        setEditing(!editing);setRemove(false)
      }}>{editing?'Done editing':'Edit floor plan'}</Button><Button kind="primary" icon="bot" onClick={hire}>Hire an AI employee</Button></>}/>
    <div className="wf-office-grid">
      <div className="wf-office-stage"><Studio officeControls={controls}/></div>
      <aside className="wf-card wf-office-panel" aria-label="Office details">
        {building&&editing?<BuildPanel/>:<div className="wf-content-card">
          <h2>{room?.name??'Central hub'}</h2>
          {editing&&room&&<form key={room.id} className="wf-form wf-room-form" onSubmit={event=>{
            event.preventDefault();const values=new FormData(event.currentTarget)
            studio().updateDepartment(room.id,{name:String(values.get('name')),accent:String(values.get('accent'))})
          }}>
            <label>Office name<input name="name" defaultValue={room.name} required maxLength={64}/></label>
            <label>Accent color<input type="color" name="accent" defaultValue={room.accent}/></label>
            <Button type="submit">Save office</Button>
            {!occupied&&(remove?<><p>Remove this empty office from the floor plan?</p><div className="wf-actions">
              <Button onClick={()=>setRemove(false)}>Keep office</Button>
              <Button kind="danger" onClick={()=>{studio().removeRoom(room.id);setRemove(false)}}>Confirm removal</Button></div></>:
              <Button kind="quiet" onClick={()=>setRemove(true)}>Remove empty office</Button>)}
          </form>}
          {employee?<>
            <div className="wf-employee-head"><span className="wf-row-icon"><Icon name="bot" size={23}/></span>
              <div><strong>{employee.name}</strong><p>{employee.role}</p></div></div>
            {task?<><Status status={task.status}/><button className="wf-link wf-office-task" onClick={()=>open(task.taskId)}>{task.label}</button></>:
              <p>{employee.model&&employee.executionBudget.maxCostMicrousd>0&&snapshot.availability.model.status==='available'?'Available for work':'AI tasks unavailable'}</p>}
            <div className="wf-actions"><Button kind="primary" onClick={()=>assign(employee.employeeId)}>Assign task</Button><Button onClick={()=>view(employee.employeeId)}>View employee</Button></div>
            <Button kind="quiet" icon="focus" onClick={()=>{studio().selectRobot(employee.robotId,false);camera('focusRobot')}}>
              {selectedRobot?'Center employee':'Find employee in office'}</Button>
            <Button kind="quiet" icon="follow" onClick={()=>{studio().selectRobot(employee.robotId,false);studio().followRobot(following===employee.robotId?null:employee.robotId)}}>
              {following===employee.robotId?'Stop following':'Follow employee'}</Button>
          </>:<p>{room?'This office has no hired employee. Its robot shows ambient movement.':'The hub connects your departments. Select a room or robot in the office.'}</p>}
          {editing&&layout.departments.length<6&&<Button icon="plus" onClick={preview}>Add office</Button>}
          <RoomNavigator showPorts={editing}/>
          {editing&&<details className="wf-disclosure"><summary>Floor plan actions</summary>
            <div className="wf-actions"><Button onClick={()=>studio().undo()} disabled={!keepsAssignments(previous)}>Undo layout edit</Button>
              <Button onClick={()=>studio().redo()} disabled={!keepsAssignments(next)}>Redo layout edit</Button>
              <Button onClick={exportLayout}>Export layout</Button><Button onClick={()=>file.current?.click()}>Import layout</Button></div>
            <input ref={file} type="file" hidden accept=".json,application/json" aria-label="Import layout file" onChange={async event=>{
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
      </aside>
    </div>
  </>
}
