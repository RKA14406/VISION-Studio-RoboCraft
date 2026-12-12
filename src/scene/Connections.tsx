import { useState } from 'react'
import { edgesGeometry, planeGeometry } from './sharedGeometry'
import { attachments } from '../studio/attachments'
import { useStudio } from '../studio/store'
import type { Attachment } from '../contracts/studio'
import { departments } from '../studio/templates'

export function markerPoint(port:Attachment) {
  const dx = port.to[0]-port.from[0], dz = port.to[2]-port.from[2]
  const d = Math.hypot(dx,dz)
  return [port.from[0] + dx/d*.85, .075, port.from[2] + dz/d*.85] as const
}

function Threshold({port}:{port:Attachment}) {
  const dx=port.to[0]-port.from[0], dz=port.to[2]-port.from[2]
  const center=[(port.to[0]+port.from[0])/2,0,(port.to[2]+port.from[2])/2] as const
  const length=Math.hypot(dx,dz)
  const width=port.hub.width
  return <group position={center} rotation-y={-Math.atan2(dz,dx)}>
    <mesh position-y={-.26} scale={[length,.46,width]} receiveShadow geometry={planeGeometry.box} material={planeGeometry.trim}/>
    <mesh position-y={-.016} scale={[length+.015,.032,width-.012]} receiveShadow geometry={planeGeometry.box} material={planeGeometry.stone}/>
    {[-1,1].map(side=><mesh key={side} position={[0,-.025,(width/2-.025)*side]} scale={[length,.06,.045]} geometry={planeGeometry.box} material={planeGeometry.rail}/>)}
  </group>
}

function AddMarker({port, selected, dedicated}:{port:Attachment;selected:boolean;dedicated:boolean}) {
  const [hover,setHover]=useState(false)
  const chooseSlot=useStudio(s=>s.chooseSlot)
  const lit=selected||hover
  const [x,y,z]=markerPoint(port)
  const bridgeAngle=-Math.atan2(port.to[2]-port.from[2],port.to[0]-port.from[0])
  return <group position={[x,y,z]} rotation-y={bridgeAngle} onPointerOver={event=>{ event.stopPropagation();setHover(true) }} onPointerOut={()=>setHover(false)}
    onClick={event=>{event.stopPropagation(); if(event.delta<5) chooseSlot(port.id)}} scale={dedicated?1:.85}>
    <mesh position={[-.31,-.31,0]} scale={[1.50,.47,Math.max(.85,port.hub.width-.08)]} geometry={planeGeometry.box} material={planeGeometry.trim} receiveShadow/>
    <mesh geometry={planeGeometry.disk}>
      <meshStandardMaterial color={lit?'#425633':'#303a36'} roughness={.58}/>
    </mesh>
    <mesh position-y={.045} rotation-x={-Math.PI/2} geometry={planeGeometry.ring}>
      <meshBasicMaterial color={lit?'#d9ff8e':'#9bb981'}/>
    </mesh>
    <mesh position-y={.041} scale={[.34,.016,.065]} geometry={planeGeometry.box} material={planeGeometry.plus}/>
    <mesh position-y={.042} scale={[.065,.016,.34]} geometry={planeGeometry.box} material={planeGeometry.plus}/>
  </group>
}

export function Connections() {
  const draft=useStudio(s=>s.draft), mode=useStudio(s=>s.mode)
  const clean=useStudio(s=>s.cleanView)
  const built=useStudio(s=>s.layout.departments)
  const siblingPairs=[['north-west','north-east'],['south-west','south-east']] as const
  const seamPositions=siblingPairs.flatMap(([left,right])=>{
    if(!built.some(room=>room.slot===left)||!built.some(room=>room.slot===right)) return []
    const a=attachments.find(port=>port.id===left)!, b=attachments.find(port=>port.id===right)!
    return [{x:(a.center[0]+b.center[0])/2,z:a.center[2]}]
  })
  const catalog=departments.find(x=>x.id===draft?.templateId)
  return <>
    {seamPositions.map(({x,z})=><mesh key={z} position={[x,-.31,z]} scale={[.29,.28,5.64]} geometry={planeGeometry.box} material={planeGeometry.trim} receiveShadow/>)}
    {attachments.map(port => built.some(room=>room.slot===port.id) ? <Threshold key={port.id} port={port}/> :
      (!clean&&(mode==='build'||(mode==='observe'&&port.id==='west'&&built.length===1))) && <AddMarker key={port.id} port={port} selected={draft?.slot===port.id} dedicated={mode==='build'}/>)}
    {catalog && attachments.filter(port=>port.id===draft?.slot).map(port=><group key={port.id}><group position={port.center}>
      <mesh rotation-x={-Math.PI/2} position-y={.012} scale={[5.6,5.8,1]} geometry={planeGeometry.plane}>
        <meshBasicMaterial color={catalog.accent} opacity={.2} transparent depthWrite={false}/>
      </mesh>
      <lineSegments geometry={edgesGeometry} position-y={.114} scale={[5.6,.22,5.8]}><lineBasicMaterial color={catalog.accent}/></lineSegments>
      </group><Threshold port={port}/>
    </group>)}
  </>
}
