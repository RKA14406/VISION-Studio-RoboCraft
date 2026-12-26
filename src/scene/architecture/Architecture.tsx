import { useEffect, useMemo, type ReactNode } from 'react'
import type { ActivityFrame, RoomDefinition } from '../../contracts/studio'
import { Model } from './model'
import { buildShell } from './shell'
import { engineeringFurniture, hubFurniture } from './furniture'
import { LightDetails } from './LightDetails'
import { Displays } from './Displays'
import { specializedFurniture, strategyFurniture, workforceFurniture } from './departmentFurniture'
import { wallFixtures } from './walls'

interface ArchitectureProps {
  room: RoomDefinition
  readActivity: () => ActivityFrame
  onSelect: () => void
  children?: ReactNode
}

export function Architecture({room,onSelect,children,readActivity}:ArchitectureProps) {
  // Layout projection supplies fresh room/opening objects on any company edit.
  // Preserve the shell until its actual spatial or material inputs change.
  const openingsKey=room.openings.map(p=>[p.edge,p.offset,p.width].join('/')).sort().join('|')
  const seats=room.stations?.map(s=>s.seat.join('/')).join('|')
  const visualRoom=useMemo(()=>room,[room.template,room.accent,room.size[0],room.size[1],room.center[2]>0,openingsKey,seats])
  const interior=useMemo(()=>{
    const model=new Model()
    buildShell(model,visualRoom)
    if(visualRoom.template.kind==='lounge') hubFurniture(model,visualRoom.template,visualRoom)
    else if(visualRoom.stations) workforceFurniture(model,visualRoom)
    else if(visualRoom.template.kind==='strategy') strategyFurniture(model,visualRoom,visualRoom.template)
    else if(visualRoom.template.kind==='engineering') engineeringFurniture(model,visualRoom.template,wallFixtures(visualRoom).split)
    else specializedFurniture(model,visualRoom,visualRoom.template)
    return model.finish()
  },[visualRoom])
  useEffect(()=>()=>interior.children.forEach(mesh=>{
    if('geometry' in mesh) (mesh.geometry as {dispose():void}).dispose()
  }),[interior])
  return <group name={room.id} position={[...room.center]} onClick={event=>{
    if(event.delta>5) return
    event.stopPropagation()
    onSelect()
  }}>
    <primitive object={interior} dispose={null}/>
    <Displays room={room} readActivity={readActivity}/>
    <LightDetails room={visualRoom}/>
    {children}
  </group>
}
