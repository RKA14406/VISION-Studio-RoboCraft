import { ExecutionBridge } from './ExecutionBridge'
import { useExecution } from './executionClient'
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { ACESFilmicToneMapping, PCFShadowMap } from 'three'
import { useStudio } from '../studio/store'
import { deriveRooms } from '../studio/attachments'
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
  return <RoomArrival center={room.center} animate={animate}>
    <Architecture room={room} readActivity={frame} onSelect={()=>select(room.id)}/>
  </RoomArrival>
}

export function Studio({officeControls,officePreview=false}:{officeControls?:ReactNode;officePreview?:boolean}={}) {
  const running = useStudio(s=>s.running)
  const executionActive=useExecution(s=>s.hasProjection)
  const quality = useStudio(s=>s.quality)
  const layout = useStudio(s=>s.layout)
  const rooms = useMemo(()=>deriveRooms(layout),[layout])
  const roomIds=useRef(new Set(rooms.map(room=>room.id)))
  const added=rooms.filter(room=>!roomIds.current.has(room.id)).map(room=>room.id)
  useLayoutEffect(()=>{roomIds.current=new Set(rooms.map(room=>room.id))},[rooms])
  const topology=layout.departments.map(d=>d.slot+':'+d.templateId).sort().join('|')
  const simulations=useSimulationRegistry()
  const [visible, setVisible] = useState(!document.hidden)
  const [lost, setLost] = useState(false)
  const [generation, setGeneration] = useState(0)
  useEffect(() => {
    const change = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  function retry() { setLost(false); setGeneration(value=>value+1) }
  const Surface=officeControls?'div':'main'
  const fallback = <div className="scene-recovery" role="status"><strong>3D view unavailable</strong><span>Room controls are still available.</span><button onClick={retry}>Retry 3D view</button></div>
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
            <Stage quality={quality} topology={topology} expanded={rooms.length>3}/>
            {rooms.map(room=><Room key={room.id} room={room} animate={added.includes(room.id)} simulations={simulations}/>)}
            <Connections/>
            {rooms.map(room=>{
              if(!room.robot||room.template.kind==='lounge')return null
              const [x,y,z]=room.center
              const [sx,sy,sz]=room.template.seat
              return <MovingRobot key={room.robot.id} registry={simulations} id={room.robot.id} accent={room.accent}
                position={[x+sx,y+sy,z+sz]}/>
            })}
          </Suspense>
          <CameraRig simulation={simulations}/>
          <ActivityProjection simulation={simulations}/>
          {new URLSearchParams(location.search).has('benchmark') && <Benchmark simulation={simulations}/>}
        </Canvas>
      </ViewBoundary>}
      {!lost && !officePreview && <ActivityOverlay executionOnly={!!officeControls}/>}
    </div>
    <ExecutionBridge registry={simulations} poll={!officeControls}/>
    {officeControls??<StudioUI/>}
  </Surface></Simulation>
}
