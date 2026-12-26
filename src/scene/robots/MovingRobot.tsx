import { useEffect,useMemo,useRef,useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CanvasTexture, Group, MathUtils, MeshBasicMaterial, RingGeometry } from 'three'
import type { CompanySimulation } from '../../app/Simulation'
import { readActivity } from '../../app/Simulation'
import type { Point3 } from '../../contracts/studio'
import { Robot } from './Robot'
import { planeGeometry } from '../sharedGeometry'
import { useStudio } from '../../studio/store'

const shadowTexture = (() => {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d')!
  const shade=ctx.createRadialGradient(32,32,1,32,32,31)
  shade.addColorStop(0,'#20170ebb');shade.addColorStop(.46,'#20170e61');shade.addColorStop(1,'#20170e00')
  ctx.fillStyle=shade;ctx.fillRect(0,0,64,64)
  return new CanvasTexture(canvas)
})()

const outline=new RingGeometry(.52,.558,40)
const picked=new MeshBasicMaterial({color:'#d8f89d',transparent:true,opacity:.94,depthWrite:false})
const hovered=new MeshBasicMaterial({color:'#e7e9da',transparent:true,opacity:.6,depthWrite:false})

export function MovingRobot({registry,id,accent,position,seated=false}:{seated?:boolean;registry:CompanySimulation;id:string;accent:string;position:Point3}){
  const root=useRef<Group>(null)
  const [hover,setHover]=useState(false)
  const selected=useStudio(s=>s.selectedRobot===id)
  const interactive=useStudio(s=>seated||s.mode!=='build')
  const clean=useStudio(s=>s.cleanView)
  const canvas=useThree(s=>s.gl.domElement)
  useEffect(()=>{
    if (!interactive||!hover)return
    canvas.style.cursor='pointer'
    return ()=>{canvas.style.cursor=''}
  },[canvas,hover,interactive])
  const reader=useMemo(()=>()=>readActivity(registry,id),[registry,id])
  useFrame((_,dt)=>{
    if(seated)return
    const group=root.current
    const state=registry.motion(id)
    if(!group||!state)return
    group.position.set(...state.position)
    const yaw=group.rotation.y
    const delta=Math.atan2(Math.sin(state.yaw-yaw),Math.cos(state.yaw-yaw))
    group.rotation.y=yaw+delta*(1-Math.exp(-MathUtils.clamp(dt,0,.05)*12))
  },-1)
  return <group ref={root} position={position} name={'employee:'+id} onPointerOver={event=>{if(interactive){event.stopPropagation();setHover(true)}}} onPointerOut={()=>setHover(false)}
    onClick={event=>{if(interactive&&event.delta<5){event.stopPropagation();useStudio.getState().selectRobot(id)}}}>
    <mesh rotation-x={-Math.PI/2} position-y={.053} scale={[1.12,.83,1]} geometry={planeGeometry.plane} raycast={()=>{}}>
      <meshBasicMaterial map={shadowTexture} transparent opacity={.52} depthWrite={false} polygonOffset polygonOffsetFactor={-1}/>
    </mesh>
    {!clean && (selected||hover&&interactive) && <mesh position-y={.069} rotation-x={-Math.PI/2}
      raycast={()=>{}} geometry={outline} material={selected?picked:hovered} dispose={null}/>}
    {seated&&selected&&<mesh position-y={1.96} rotation-z={Math.PI} raycast={()=>{}}>
      <coneGeometry args={[.13,.18,4]}/>
      <meshBasicMaterial color="#c7f77a" toneMapped={false}/>
    </mesh>}
    <Robot readActivity={reader} accent={accent}/>
  </group>
}
