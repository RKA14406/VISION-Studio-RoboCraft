import { WorkMarkers } from '../scene/WorkMarkers'
import { ExecutionBridge } from './ExecutionBridge'
import { useExecution } from './executionClient'
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { ACESFilmicToneMapping, PCFShadowMap } from 'three'
import { useStudio } from '../studio/store'
import { deriveFloor } from '../studio/workforce'
import { Station } from '../scene/Station'
import type { RoomDefinition } from '../contracts/studio'
import { StudioUI } from '../ui/StudioUI'
import { CameraRig } from '../scene/CameraRig'
import { Stage } from '../scene/Stage'
import { Connections } from '../scene/Connections'
import { Benchmark } from '../scene/Benchmark'
import { Architecture } from '../scene/architecture/Architecture'
import { MovingRobot } from '../scene/robots/MovingRobot'
import { ActivityOverlay } from '../ui/ActivityOverlay'
import { ActivityProjection } from '../scene/ActivityProjection'
import { RoomArrival } from '../scene/RoomArrival'
import { Simulation, useSimulationRegistry, readActivity, type CompanySimulation } from './Simulation'

class ViewBoundary extends Component<{children:ReactNode; fallback:ReactNode},{failed:boolean}> {
  state = {failed:false}
  static getDerivedStateFromError() { return {failed:true} }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function Room({room,simulations,animate}:{room:RoomDefinition;simulations:CompanySimulation;animate:boolean}) {
  const frame=()=>readActivity(simulations,room.robot?.id)
  const select=useStudio(s=>s.selectRoom)
  return <RoomArrival center={room.center} animate={animate} roomId={room.stations?room.id:undefined} size={room.stations?room.size:undefined}>
    <Architecture room={room} readActivity={frame} onSelect={()=>select(room.id)}/>
  </RoomArrival>
}

export function Studio({officeControls,officePreview=false,work}:{officeControls?:ReactNode;officePreview?:boolean;work?:React.ComponentProps<typeof WorkMarkers>}={}) {
  const running = useStudio(s=>s.running)
  const snapshot=useExecution(s=>s.snapshot)
  const showcase=useStudio(s=>s.showcase)
  const classic=!officeControls&&!showcase&&new URLSearchParams(location.search).has('classic')
  useLayoutEffect(()=>{
    if(classic)useStudio.getState().syncWorkforce(snapshot?.employees??[])
  },[classic,snapshot])
  const executionActive=useExecution(s=>s.hasProjection)
  const quality = useStudio(s=>s.quality)
  const layout = useStudio(s=>s.layout)
  const workforce=useStudio(s=>s.workforce)
  const rooms = useMemo(()=>deriveFloor(layout,workforce),[layout,workforce])
  const radius=workforce?Math.max(0,...rooms.map(r=>Math.hypot(Math.abs(r.center[0])+r.size[0]/2,Math.abs(r.center[2])+r.size[1]/2))):0
  const roomIds=useRef(new Set(rooms.map(room=>room.id)))
  const added=rooms.filter(room=>!roomIds.current.has(room.id)).map(room=>room.id)
  useLayoutEffect(()=>{roomIds.current=new Set(rooms.map(room=>room.id))},[rooms])
  const topology=layout.departments.map(d=>d.slot+':'+d.templateId).sort().join('|')
  const simulations=useSimulationRegistry()
  const [visible, setVisible] = useState(!document.hidden)
  const [lost, setLost] = useState(()=>{
    if(!work)return false
    const probe=document.createElement('canvas').getContext('webgl2')
    probe?.getExtension('WEBGL_lose_context')?.loseContext()
    return !probe
  })
  const [generation, setGeneration] = useState(0)
  useEffect(() => {
    const change = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  function retry() { setLost(false); setGeneration(value=>value+1) }
  const Surface=officeControls?'div':'main'
  const ar=work?.ar
  const fallback = <div className="scene-recovery" role="status"><strong>{ar?'العرض ثلاثي الأبعاد غير متاح':'3D view unavailable'}</strong><span>{ar?'لا تزال أدوات التحكم بالمكاتب متاحة.':'Room controls are still available.'}</span><button onClick={retry}>{ar?'إعادة المحاولة':'Retry 3D view'}</button></div>
  return <Simulation registry={simulations} running={running && visible && !lost}><Surface className={officeControls?'embedded-office':undefined}>
    <div id="studio-view" role="region" aria-label="Interactive 3D office" onContextMenu={e=>e.preventDefault()}>
      {lost ? fallback : <ViewBoundary key={generation} fallback={fallback}>
        <Canvas orthographic camera={{position:[5.6,13.6,20],near:.1,far:95,zoom:60}}
          dpr={quality==='high' ? [1,1.5] : [0.8,1]} shadows={{type:PCFShadowMap}}
          frameloop={visible && (running||executionActive) ? 'always' : 'demand'}
          gl={{antialias:true,alpha:false,powerPreference:'high-performance',toneMapping:ACESFilmicToneMapping}}
          onCreated={({gl})=>{
            gl.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();setLost(true)},{once:true})
          }} fallback={fallback}>
          <Suspense fallback={null}>
            <Stage quality={quality} topology={topology} expanded={rooms.length>3} radius={radius}/>
            {rooms.map(room=><Room key={room.id} room={room} animate={added.includes(room.id)} simulations={simulations}/>)}
            <Connections/>
            {rooms.map(room=>{
              if(room.stations)return room.stations.map(person=>
                <Station key={person.employeeId} room={room} station={person}>
                  <MovingRobot seated registry={simulations} id={person.robotId} accent={room.accent} position={[0,0,0]}/>
                </Station>)
              if(!room.robot||room.template.kind==='lounge')return null
              const [x,y,z]=room.center
              const [sx,sy,sz]=room.template.seat
              return <MovingRobot key={room.robot.id} registry={simulations} id={room.robot.id} accent={room.accent}
                position={[x+sx,y+sy,z+sz]}/>
            })}
          </Suspense>
          <CameraRig simulation={simulations}/>
          {work?<WorkMarkers {...work}/>:workforce&&!classic?null:<ActivityProjection simulation={simulations}/>}
          {new URLSearchParams(location.search).has('benchmark') && <Benchmark simulation={simulations}/>}
        </Canvas>
      </ViewBoundary>}
      {!lost && !work && (!workforce||classic) && !officePreview && <ActivityOverlay executionOnly={!!officeControls}/>}
    </div>
    <ExecutionBridge registry={simulations} poll={!officeControls}/>
    {officeControls??<StudioUI/>}
  </Surface></Simulation>
}
