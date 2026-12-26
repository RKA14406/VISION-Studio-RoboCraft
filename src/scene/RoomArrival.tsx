import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Group, MathUtils } from 'three'
import type { Point3 } from '../contracts/studio'
import { useExecution } from '../app/executionClient'

interface Pose {x:number; y:number; z:number; width:number; depth:number}
// The hiring form can temporarily unmount the canvas. Remember only recent
// geometric poses, keyed by tenant and stable entity, never animation progress.
const recent=new Map<string,Pose>()
export let placementRevision=0
interface Props {
  center:Point3
  animate:boolean
  children:ReactNode
  size?:[number,number]
  roomId?:string
  stationId?:string
}

export function RoomArrival({center,animate,children,size,roomId,stationId}:Props) {
  const group=useRef<Group>(null)
  const movement=useRef<{from:Pose;to:Pose;progress:number}|null>(null)
  const pose=useRef<Pose|null>(null)
  const {invalidate,gl}=useThree()
  const [x,y,z]=center
  const [width,depth]=size??[1,1]
  const local=stationId!==undefined
  const company=useExecution(s=>roomId||stationId?s.snapshot?.companyId:undefined)
  const key=company&&(roomId||stationId)?JSON.stringify([company,roomId,stationId]):null

  function apply(current:Pose,target:Pose) {
    const object=group.current!
    pose.current=current
    const sx=current.width/target.width, sz=current.depth/target.depth
    if(local) object.position.set(current.x,current.y,current.z)
    else {
      object.scale.set(sx,1,sz)
      object.position.set(current.x-target.x*sx,current.y-target.y,current.z-target.z*sz)
    }
    placementRevision++
  }

  useLayoutEffect(()=>{
    const to={x,y,z,width,depth}
    let from=pose.current??(key?recent.get(key):null)??(animate?
      {...to,y:y-.45,width:width*.94,depth:depth*.94}:to)
    // A transfer should not drag a desk through neighbouring rooms or the hub.
    if(local&&Math.hypot(from.x-x,from.z-z)>1.7)from={...to,y:y-.45}
    if(key){
      recent.delete(key)
      recent.set(key,to)
      if(recent.size>512)recent.delete(recent.keys().next().value!)
    }
    const changed=from.x!==x||from.y!==y||from.z!==z||from.width!==width||from.depth!==depth
    if(changed&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      apply(from,to)
      movement.current={from,to,progress:0}
    }else{
      movement.current=null
      apply(to,to)
      gl.shadowMap.needsUpdate=true
    }
    invalidate()
  },[x,y,z,width,depth,key,invalidate,gl])

  useFrame((_,delta)=>{
    const move=movement.current
    if(!move||!group.current)return
    const {from,to}=move
    move.progress=Math.min(1,move.progress+Math.min(delta,.06)/.46)
    const t=MathUtils.smoothstep(move.progress,0,1)
    const lerp=(a:number,b:number)=>MathUtils.lerp(a,b,t)
    apply({x:lerp(from.x,to.x),y:lerp(from.y,to.y),z:lerp(from.z,to.z),
      width:lerp(from.width,to.width),depth:lerp(from.depth,to.depth)},to)
    if(move.progress===1){
      movement.current=null
      gl.shadowMap.needsUpdate=true
    }
    invalidate()
  },-2)
  return <group ref={group}>{children}</group>
}
