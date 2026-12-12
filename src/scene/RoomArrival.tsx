import { useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Group, MathUtils } from 'three'
import type { ReactNode } from 'react'
import type { Point3 } from '../contracts/studio'

export function RoomArrival({center,animate,children}:{center:Point3;animate:boolean;children:ReactNode}) {
  const group=useRef<Group>(null)
  const time=useRef(1)
  const {invalidate,gl}=useThree()
  useLayoutEffect(()=>{
    if(!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    time.current=0
    invalidate()
  },[animate,invalidate])
  useFrame((_,delta)=>{
    if(!group.current||time.current===1)return
    time.current=Math.min(1,time.current+delta*2.5)
    const height=MathUtils.lerp(-.55,0,1-(1-time.current)**3)
    const scale=MathUtils.lerp(.94,1,1-(1-time.current)**3)
    group.current.position.set(center[0]*(1-scale),height,center[2]*(1-scale))
    group.current.scale.setScalar(scale)
    if(time.current===1) gl.shadowMap.needsUpdate=true
    invalidate()
  })
  return <group ref={group}>{children}</group>
}
