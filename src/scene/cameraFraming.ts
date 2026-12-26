import { Vector3 } from 'three'
import type { RoomDefinition } from '../contracts/studio'

export interface CameraInsets {right:number; bottom:number; top?:number}

export function frameRooms(rooms:RoomDefinition[],width:number,height:number,theta:number,phi:number,focus:boolean,insets:CameraInsets={right:0,bottom:0}) {
  const direction=new Vector3().setFromSphericalCoords(1,phi,theta)
  const right=new Vector3(Math.cos(theta),0,-Math.sin(theta))
  const up=direction.clone().cross(right)
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity
  for(const room of rooms) {
    for(const x of [-1,1])for(const z of [-1,1])for(const y of [-.49,2.61]) {
      const corner=new Vector3(room.center[0]+x*room.size[0]/2,y,room.center[2]+z*room.size[1]/2)
      const horizontal=corner.dot(right), vertical=corner.dot(up)
      minX=Math.min(minX,horizontal);maxX=Math.max(maxX,horizontal)
      minY=Math.min(minY,vertical);maxY=Math.max(maxY,vertical)
    }
  }
  if(!focus && rooms.length===2 && rooms.some(r=>r.slot==='east')) minX-=1.12
  const top=insets.top??(focus?30:50)
  const bottom=Math.max(52,Math.min(height*.70,insets.bottom))
  const side=width>850?40:20
  const availableWidth=Math.max(width*.38,width-insets.right-side*2)
  const availableHeight=Math.max(height*.18,height-top-bottom)
  const padding=focus?.90:.96
  const zoom=Math.min(availableWidth/(maxX-minX),availableHeight/(maxY-minY))*padding
  const target=right.clone().multiplyScalar((minX+maxX)/2+insets.right/(2*zoom))
    .addScaledVector(up,(minY+maxY)/2+(top-bottom)/(2*zoom))
  return {zoom,target}
}
