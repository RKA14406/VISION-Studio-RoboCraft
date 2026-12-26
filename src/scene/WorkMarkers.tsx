import {placementRevision} from './RoomArrival'
import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Matrix4, Vector3 } from 'three'
import { useExecution } from '../app/executionClient'
import type {TaskStatus} from '../contracts/execution'
import {missionGraph} from './missionGraph'
import { deriveFloor } from '../studio/workforce'
import { useStudio } from '../studio/store'
import './workMarkers.css'

interface Props { onRoom:(id:string,robotId?:string)=>void; onTask:(id:string)=>void; ar:boolean; taskId?:string }

const statusLabels:Record<TaskStatus,[string,string]>={
  queued:['Queued','في الانتظار'], running:['Working','قيد التنفيذ'], waiting:['Delegated','تم التفويض'],
  approval:['Awaiting approval','بانتظار الموافقة'], 'needs-information':['Needs information','بانتظار معلومات'],
  'needs-permission':['Needs permission','يلزم إذن'], partial:['Partial','اكتمل جزئيًا'],
  unsupported:['Unsupported','غير مدعوم'], completed:['Completed','مكتملة'],
  blocked:['Blocked','متوقفة'], cancelled:['Cancelled','ملغاة'], failed:['Failed','فشلت'],
}

interface Bounds {x:number;y:number;w:number;h:number}
function edgePath(from:Bounds,to:Bounds) {
  const dx=to.x-from.x, dy=to.y-from.y
  const span=Math.hypot(dx,dy)
  if(span<1)return ''
  // Trim the endpoints to the edges of the actual (localized) buttons.
  const trim=({w,h}:Bounds)=>Math.min(w/(2*Math.abs(dx)),h/(2*Math.abs(dy)))+6/span
  const a=trim(from),b=trim(to)
  if((1-a-b)*span<20)return ''
  const x=from.x+dx*a,y=from.y+dy*a,u=to.x-dx*b,v=to.y-dy*b
  const bend=Math.min(.16,50/span)
  return 'M'+x+','+y+' Q'+((x+u)/2+dy*bend)+','+((y+v)/2-dx*bend)+' '+u+','+v
}

const topLeft=()=>[0,0] as [number,number]
export function WorkMarkers({onRoom,onTask,ar,taskId}:Props) {
  const layout=useStudio(s=>s.layout)
  const workforce=useStudio(s=>s.workforce)
  const selectedRobot=useStudio(s=>s.selectedRobot)
  const selected=useStudio(s=>s.selected)
  const snapshot=useExecution(s=>s.snapshot)
  const invalidate=useThree(s=>s.invalidate)
  const canvas=useThree(s=>s.gl.domElement)
  const size=useThree(s=>s.size)
  const portal=useMemo(()=>({current:canvas.closest<HTMLElement>('#studio-view')??canvas.parentElement!}),[canvas])
  const overlay=useRef<HTMLDivElement>(null)
  const matrix=useRef(new Matrix4())
  const previous=useRef(new Matrix4())
  const vector=useRef(new Vector3())
  const dirty=useRef(true)
  const revision=useRef(-1)
  const {pins,edges}=useMemo(()=>{
    const tasks=snapshot?.tasks??[]
    const {parent:root,links,family,forEmployee}=missionGraph(tasks,taskId)
    const floor=deriveFloor(layout,workforce??[])
    const pins=floor.filter(room=>room.slot).flatMap(room=>{
      const people=snapshot?.employees.filter(e=>e.departmentId===room.id)??[]
      const relevant=people.filter(e=>family.some(t=>t.employeeId===e.employeeId)||e.robotId===selectedRobot)
      // Label the room at rest. Show only involved workers during a handoff.
      const shown=relevant.length?relevant:[people.length===1?people[0]:undefined]
      return shown.map((employee,index)=>{
        const task=employee&&forEmployee(employee.employeeId)
        const duplicate=employee&&snapshot?.employees.some(other=>other!==employee&&other.name===employee.name)
        const label=employee?employee.name+(duplicate?' · '+employee.employeeId.slice(0,8):''):''
        const [x,,z]=room.center
        const spread=layout.departments.length>2?(room.slot!.endsWith('east')?1:-1):0
        const shift=shown.length>1?(index-(shown.length-1)/2)*4.5:spread
        const anchor=new Vector3(x+shift,2.35,z-room.size[1]/2+.28)
        const active=room.id===selected&&(!employee||!selectedRobot||employee.robotId===selectedRobot)
        return {room,employee,label,task,anchor,active,count:people.length,key:employee?.employeeId??'room:'+room.id,
          priority:task?.status==='approval'?4:task?3:active?2:0}
      })
    }).sort((a,b)=>b.priority-a.priority)
    const parent=pins.find(p=>p.task&&p.task===root)
    const edges=parent&&root?pins.flatMap(pin=>{
      const link=links.find(l=>l.child===pin.task)
      if(!link)return []
      const receipt=!!link.receipt
      return [{from:receipt?pin:parent,to:receipt?parent:pin,receipt,active:['queued','running','waiting','approval'].includes(link.child.status)}]
    }):[]
    return {pins,edges}
  },[layout,selected,selectedRobot,workforce,snapshot,taskId])

  // A single DOM layer projects all departments. A resize or a snapshot can trigger
  // a draw even in demand mode while the decorative animation is paused.
  useLayoutEffect(()=>{
    dirty.current=true
    invalidate()
  },[pins,ar,invalidate,size])
  const observe=useMemo(()=>{
    const observer=new ResizeObserver(()=>{dirty.current=true;invalidate()})
    return (node:HTMLDivElement|null)=>{
      observer.disconnect()
      overlay.current=node
      if(!node)return
      for(const child of node.querySelectorAll<HTMLElement>('.work-pin'))observer.observe(child)
      dirty.current=true
      invalidate()
    }
  },[pins,invalidate])

  useFrame(({camera,size,scene})=>{
    const host=overlay.current
    if(!host)return
    camera.updateMatrixWorld()
    matrix.current.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(!dirty.current&&revision.current===placementRevision&&matrix.current.equals(previous.current))return
    revision.current=placementRevision
    dirty.current=false
    previous.current.copy(matrix.current)
    const placed=new Map<string,Bounds>()
    const heads=new Map<string,{x:number;y:number}>()
    for(const person of workforce??[]){
      const object=scene.getObjectByName('employee:'+person.robotId)
      if(!object)continue
      const p=object.localToWorld(vector.current.set(0,1.34,0)).applyMatrix4(matrix.current)
      heads.set(person.employeeId,{x:(1+p.x)*size.width/2,y:(1-p.y)*size.height/2})
    }
    const gutter=Math.min(65,size.height*.2)
    const markers=Array.from(host.querySelectorAll<HTMLElement>('.work-pin'),node=>({node,w:node.offsetWidth,h:node.offsetHeight}))
    pins.forEach(({room,anchor,key,employee,active},i)=>{
      const marker=markers[i]
      if(!marker||marker.node.dataset.room!==room.id)return
      const {node,w,h}=marker
      const p=vector.current.copy(anchor).applyMatrix4(matrix.current)
      let projected=Math.round((1+p.x)*size.width/2)
      let y=Math.round((1-p.y)*size.height/2)-h/2
      const head=heads.get(key)
      if(active&&employee&&head&&head.x>0&&head.x<size.width&&head.y>0&&head.y<size.height&&
        (y<gutter-h||projected<0||projected>size.width||Math.abs(head.x-projected)>240)){
        projected=Math.round(head.x)
        y=Math.max(gutter+h/2,head.y-h/2-Math.max(34,matrix.current.elements[5]*size.height*.4))
      }
      if(y>=gutter-h)y=Math.max(y,gutter+h/2)
      // Keep room labels and their click targets away from the actual robot heads.
      let x:number|undefined
      const original=y
      for(const dy of [0,-24,24,-52,52,-88,88]){
        y=original+dy
        if(y<gutter+h/2||y>=size.height-gutter-h/2)continue
        const nearby=Array.from(placed.values()).filter(b=>Math.abs(y-b.y)<(h+b.h)/2+6)
        const avoid=Array.from(heads.values()).filter(head=>Math.abs(y-head.y)<h/2+14)
        x=[projected,projected-w*.45,projected+w*.45,projected-w*.85,projected+w*.85]
          .find(test=>test>w/2+6&&test<size.width-w/2-6&&
            !avoid.some(b=>Math.abs(test-b.x)<w/2+14)&&!nearby.some(b=>Math.abs(test-b.x)<(w+b.w)/2+6))
        if(x!==undefined)break
      }
      if(x===undefined){
        node.style.visibility='hidden'
        return
      }
      node.style.visibility='visible'
      node.style.transform='translate3d('+Math.round(x-w/2)+'px,'+Math.round(y-h/2)+'px,0)'
      placed.set(key,{x,y,w,h})
    })
    host.querySelectorAll<SVGPathElement>('.work-leader').forEach(path=>{
      const id=path.dataset.id!
      const pin=placed.get(id),head=heads.get(id)
      path.setAttribute('d',pin&&head?'M'+pin.x+','+pin.y+' L'+head.x+','+(head.y-Math.max(10,matrix.current.elements[5]*size.height*.27)):'')
    })
    host.querySelectorAll<SVGPathElement>('.work-edge').forEach((path,i)=>{
      const edge=edges[i]
      const from=edge&&placed.get(edge.from.key),to=edge&&placed.get(edge.to.key)
      path.setAttribute('d',from&&to?edgePath(from,to):'')
    })
  })

  return <Html portal={portal} calculatePosition={topLeft} zIndexRange={[1,1]} wrapperClass="work-overlay" style={{pointerEvents:'none'}}>
    <div ref={observe} dir={ar?'rtl':'ltr'} style={{width:size.width,height:size.height}}>
      <svg width="100%" height="100%" aria-hidden="true">
        <defs>
          {['delegation','receipt'].map(id=><marker id={'work-'+id} key={id} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
            <path fill={id==='receipt'?'#c7f77a':'#8dc6ff'} d="M0 0L6 3L0 6Z"/>
          </marker>)}
        </defs>
        {pins.map(({employee,active,count,task,key})=>employee&&(active||count>1&&task)?
          <path key={key} data-id={key} className="work-leader" fill="none" stroke={active?'#c7f77a':'#8dc6ff'} strokeWidth="1.6" strokeDasharray="3 3"/>:null)}
        {edges.map(({from,to,receipt,active})=><path key={from.key+'-'+to.key} className="work-edge" data-working={active} fill="none"
          stroke={receipt?'#c7f77a':'#8dc6ff'} strokeWidth="2.5" strokeDasharray={receipt?undefined:'7 4'}
          markerEnd={receipt?'url(#work-receipt)':'url(#work-delegation)'}/>)}
      </svg>
      {pins.map(({room,employee,label,task,key,active,count})=>{
        const receipt=task&&edges.some(e=>e.receipt&&e.from.task===task)
        const status=task&&(receipt?(ar?'تم إرجاع النتيجة':'Result returned'):statusLabels[task.status][ar?1:0])
        return <div key={key} className="work-pin" data-room={room.id} data-employee={employee?.employeeId} data-selected={active}>
          <button type="button" aria-pressed={active} onClick={()=>onRoom(room.id,employee?.robotId)} title={room.name+(employee?' · '+label+' · '+employee.role:'')}>
            <i style={{backgroundColor:room.accent}}/><bdi>{room.name}</bdi>
            {employee?<bdi>{label}</bdi>:<bdi>{count} {ar?'موظفين':'employees'}</bdi>}
          </button>
          {task&&<button type="button" data-status={task.status} onClick={()=>onTask(task.taskId)}
            title={task.label+' · '+new Date(task.updatedAt).toLocaleString(ar?'ar':'en')}>
            {status}{task.artifacts.length>0&&<span> · {task.artifacts.length} {ar?'ملف':task.artifacts.length===1?'file':'files'}</span>}
          </button>}
        </div>
      })}
    </div>
  </Html>
}
