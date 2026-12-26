import type { CompanySimulation } from '../app/Simulation'
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrthographicCamera, Vector3 } from 'three'
import { useStudio } from '../studio/store'
import { attachments } from '../studio/attachments'
import { deriveFloor,workforcePort } from '../studio/workforce'
import { markerPoint } from './Connections'

declare global {
  interface Window {
    workforceBenchmark?:()=>{employeeId:string;robotId:string;departmentId:string;x:number;y:number}[]
    studioBenchmark?: {
      sample: () => { frames: number[]; calls:number; triangles:number; geometries:number; textures:number; renderer:string; dpr:number; zoom:number; position:number[]; points:Record<string,number[]>; selectedRobot:string|null; followingRobot:string|null; simulationTime:number; agents:{id:string;activity:string;location:string;position:number[];screen:number[]}[] }
      clear: () => void
    }
  }
}
// Enabled explicitly for browser checks. Keep the sample window and GPU resources bounded.
export function Benchmark({simulation}:{simulation:CompanySimulation}) {
  const {gl, camera,scene} = useThree()
  const frames = useRef<number[]>([])
  const previous = useRef(0)
  useFrame(() => {
    const now = performance.now()
    if (previous.current && frames.current.length < 2000) frames.current.push(now - previous.current)
    previous.current = now
  })
  useEffect(() => {
    const context = gl.getContext()
    const extension = context.getExtension('WEBGL_debug_renderer_info')
    const renderer = extension ? context.getParameter(extension.UNMASKED_RENDERER_WEBGL) : context.getParameter(context.RENDERER)
    function screen(p:readonly number[]) {
      const v = new Vector3(p[0],p[1],p[2]).project(camera)
      const rect = gl.domElement.getBoundingClientRect()
      return [rect.left+(v.x+1)*rect.width/2, rect.top+(1-v.y)*rect.height/2]
    }
    const visibleAgents=()=>{
      const {workforce}=useStudio.getState()
      return (workforce??[]).flatMap(person=>{
        const robot=scene.getObjectByName('employee:'+person.robotId)
        if(!robot||!scene.getObjectByName('workstation:'+person.robotId))return []
        const position=robot.getWorldPosition(new Vector3()).toArray()
        const head=robot.localToWorld(new Vector3(0,1.34,0))
        const projected=screen(head.toArray())
        return [{person,position,projected}]
      })
    }
    window.workforceBenchmark=()=>{
      const rect=gl.domElement.getBoundingClientRect()
      return visibleAgents().map(({person,projected})=>({...person,x:projected[0]-rect.left,y:projected[1]-rect.top}))
    }
    window.studioBenchmark = {
      clear: () => { frames.current=[]; previous.current=0 },
      sample: () => {
        const {layout,workforce,selectedRobot,followingRobot}=useStudio.getState()
        const rooms=deriveFloor(layout,workforce)
        const free=attachments.map(p=>workforcePort(p,rooms)).filter(port=>!layout.departments.some(room=>room.slot===port.id))
        return {frames:frames.current.slice(),calls:gl.info.render.calls,triangles:gl.info.render.triangles,geometries:gl.info.memory.geometries,textures:gl.info.memory.textures,renderer,dpr:gl.getPixelRatio(),zoom:(camera as OrthographicCamera).zoom,position:camera.position.toArray(),
          selectedRobot,followingRobot,simulationTime:simulation.time(),agents:workforce?visibleAgents().map(({person,position,projected})=>({
            id:person.robotId,activity:simulation.executionActivity(person.robotId)?.activity??'idle',
            location:person.departmentId,position,screen:projected
          })):simulation.getSnapshot().agents.map(a=>{
            const motion=simulation.motion(a.id)
            const position=motion?.position??[]
            return {id:a.id,activity:a.activity,location:a.location,position,
              screen:motion?screen([motion.position[0],motion.seated?1.05+motion.seatOffset:1.5,motion.position[2]]):[]}
          }),points:{
          ...Object.fromEntries(rooms.map(r=>[r.id,screen([r.center[0],.05,r.center[2]+1.9])])),
          ...Object.fromEntries(free.map(port=>[port.id,screen(markerPoint(port))])),
          ...(free[0] ? {expansion:screen(markerPoint(free[0]))} : {})
        }}
      }
    }
    return () => { delete window.studioBenchmark;delete window.workforceBenchmark }
  }, [gl,camera,scene,simulation])
  return null
}
