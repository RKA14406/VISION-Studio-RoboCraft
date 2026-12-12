import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { OrthographicCamera, Vector3 } from 'three'
import type { CompanySimulation } from '../app/Simulation'
import { useStudio } from '../studio/store'
import { indicatorDetail } from '../ui/activityPresentation'

interface Label {id:string;node:HTMLElement; left:number;top:number;width:number}
const invisible = (element:HTMLElement) => { if(!element.hidden)element.hidden=true }

export function ActivityProjection({simulation}:{simulation:CompanySimulation}) {
  const root=useRef<HTMLElement|null>(null)
  const labels=useRef<Label[]>([])
  const occupied=useRef<Label[]>([])
  const panel=useRef<DOMRect|null>(null)
  const viewTop=useRef(60)
  const points=useRef([new Vector3(),new Vector3()])
  const line=useRef<HTMLElement|null>(null)

  useEffect(()=>{
    const host=document.querySelector<HTMLElement>('#studio-view')
    root.current=host
    const sync=()=>{
      labels.current=Array.from(host?.querySelectorAll<HTMLElement>('[data-activity-agent]')??[],node=>({
        id:node.dataset.activityAgent!,node,left:0,top:0,width:0,
      }))
      line.current=host?.querySelector<HTMLElement>('.scene-handoff')??null
      panel.current=document.querySelector('[data-camera-panel]')?.getBoundingClientRect()??null
      viewTop.current=host?.getBoundingClientRect().top??60
    }
    const observer=new MutationObserver(sync)
    if(host) observer.observe(host,{childList:true,subtree:true})
    const hud=document.querySelector('.studio-hud')
    if(hud) observer.observe(hud,{childList:true,subtree:true})
    window.addEventListener('resize',sync)
    sync()
    return ()=>{observer.disconnect();window.removeEventListener('resize',sync)}
  },[])

  useFrame(({camera,size})=>{
    if(!root.current||!labels.current.length)return
    const studio=useStudio.getState()
    const snapshot=simulation.getSnapshot()
    const time=simulation.time()
    const zoom=(camera as OrthographicCamera).zoom
    const selection=studio.selectedRobot
    const approval=snapshot.demo.phase==='approval'?snapshot.demo.tasks.at(-1)?.agentId:null
    const obstacle=panel.current
    const placed=occupied.current
    placed.length=0
    const p=points.current[0]
    function show(label:Label) {
      const agent=snapshot.agents.find(item=>item.id===label.id)
      const motion=simulation.motion(label.id)
      if(!motion||!agent){invisible(label.node);return}
      const elapsed=agent.executionSince!==undefined?(Date.now()-agent.executionSince)/1000:
        agent.activitySince===0 && approval!==label.id?Infinity:time-agent.activitySince
      const detail=indicatorDetail(approval===label.id?'approval':agent.activity,elapsed,zoom,label.id===selection)
      if(detail==='hidden'){invisible(label.node);return}
      p.set(motion.position[0],motion.seated?1.72+motion.seatOffset:2.04,motion.position[2]).project(camera)
      const x=(p.x+1)*size.width/2,y=(1-p.y)*size.height/2-5
      const width=detail==='label'?Math.max(72,(approval===label.id?17:agent.label.length)*6+26):28
      const clash=placed.some(item=>Math.abs(y-item.top)<24 && Math.abs(x-item.left)<(width+item.width)/2+6)
      const covered=obstacle && x+width/2>obstacle.left && x-width/2<obstacle.right && y+viewTop.current+8>obstacle.top && y+viewTop.current-21<obstacle.bottom
      if(clash||covered||x<width/2+8||x>size.width-width/2-8||y<40||y>size.height-56){invisible(label.node);return}
      label.left=x;label.top=y;label.width=width
      label.node.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-100%)'
      if(label.node.dataset.detail!==detail) label.node.dataset.detail=detail
      if(label.node.hidden)label.node.hidden=false
      placed.push(label)
    }
    const picked=labels.current.find(label=>label.id===selection)
    if(picked) show(picked)
    for(const label of labels.current) if(label!==picked)show(label)
    const connector=line.current
    if(!connector)return
    let event
    if(studio.mode==='operations'&&zoom>=40) {
      for(let index=snapshot.events.length-1;index>=0;index--) {
        const candidate=snapshot.events[index]
        if(time-candidate.time>=1.8)break
        if(candidate.participants){event=candidate;break}
      }
    }
    const pair=event?.participants
    const start=pair?simulation.motion(pair[0]):undefined
    const end=pair?simulation.motion(pair[1]):undefined
    if(!event||!start||!end){invisible(connector);return}
    const q=points.current[1]
    p.set(start.position[0],1.68,start.position[2]).project(camera)
    q.set(end.position[0],1.68,end.position[2]).project(camera)
    const x=(p.x+1)*size.width/2,y=(1-p.y)*size.height/2
    const dx=(q.x-p.x)*size.width/2,dy=(p.y-q.y)*size.height/2
    const span=Math.hypot(dx,dy)
    if(span<24||p.x<-1||q.x>1||p.y>.82||q.y>.82||obstacle&&Math.max(x,x+dx)>obstacle.left){
      invisible(connector);return
    }
    connector.style.width=span+'px'
    connector.style.transform='translate3d('+x+'px,'+y+'px,0) rotate('+Math.atan2(dy,dx)+'rad)'
    const elapsed=time-event.time
    connector.style.opacity=String(Math.min(.75,(1.8-elapsed)*.75))
    connector.style.setProperty('--handoff-progress',Math.min(100,elapsed/1.45*100)+'%')
    if(connector.hidden)connector.hidden=false
  })
  return null
}
