import { createContext,useContext,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { createCompanySimulation } from '../activity/companySimulation'
import type { ActivityFrame } from '../contracts/studio'
import {deriveFloor} from '../studio/workforce'
import { useStudio } from '../studio/store'

export type CompanySimulation=ReturnType<typeof createCompanySimulation>
const SimulationContext=createContext<CompanySimulation|null>(null)
const activityKind = {work:'typing',think:'thinking',idle:'reviewing',walk:'reviewing',talk:'reviewing',wait:'thinking',rest:'reviewing',success:'reviewing',blocked:'thinking'} as const

export function Simulation({registry,running,children}:{registry:CompanySimulation;running:boolean;children:ReactNode}) {
  const layout=useStudio(s=>s.layout)
  const showcase=useStudio(s=>s.showcase)
  const personnel=useStudio(s=>s.workforce)
  const previousShowcase=useRef(showcase)
  useLayoutEffect(()=>{
    registry.setLayout(personnel?{...layout,departments:[]}:layout)
    registry.setStations(personnel?deriveFloor(layout,personnel).flatMap(room=>(room.stations??[]).map(person=>({
      ...person,location:room.name,position:[room.center[0]+person.seat[0],0,room.center[2]+person.seat[2]] as [number,number,number]
    }))):[])
    if(previousShowcase.current!==showcase)registry.reset()
    previousShowcase.current=showcase
  },[registry,layout,showcase,personnel])
  useEffect(()=>{
    registry.setRunning(running)
    if(!running)return
    let previous=performance.now(),frame:number
    function simulate(time:number){
      registry.advance(Math.min(Math.max(time-previous,0)/1000,.15))
      previous=time;frame=requestAnimationFrame(simulate)
    }
    frame=requestAnimationFrame(simulate)
    return ()=>cancelAnimationFrame(frame)
  },[registry,running])
  return <SimulationContext.Provider value={registry}>{children}</SimulationContext.Provider>
}

function currentSimulation(){
  const simulation=useContext(SimulationContext)
  if(!simulation)throw Error('Simulation provider is required')
  return simulation
}

export function useSimulation() {
  const registry=currentSimulation()
  const snapshot=useSyncExternalStore(registry.subscribe,registry.getSnapshot)
  return {
    snapshot,setSpeed:registry.setSpeed,reset:registry.reset,startDemo:registry.startDemo,
    cancelDemo:registry.cancelDemo,decide:registry.decide,
  }
}
export function useRobotActivity(id:string|null){
  const registry=currentSimulation()
  return useSyncExternalStore(registry.subscribe,()=>registry.getSnapshot().agents.find(a=>a.id===id)??null)
}
export function useApprovalAgent(id:string){
  const registry=currentSimulation()
  return useSyncExternalStore(registry.subscribe,()=>{
    const {demo}=registry.getSnapshot()
    return demo.phase==='approval'&&demo.tasks.at(-1)?.agentId===id
  })
}
export function readActivity(registry:CompanySimulation,id?:string):ActivityFrame {
  const motion=id?registry.motion(id):undefined
  const animation=motion?.animation??'idle'
  const execution=id?registry.executionActivity(id):undefined
  return {
    running:!!execution||registry.getSnapshot().running,
    elapsedSeconds:execution?Math.max(0,(Date.now()-execution.since)/1000):registry.time(),kind:activityKind[animation],
    animation,exchange:motion?.exchange??0,seated:motion?.seated??false,seatOffset:motion?.seatOffset??0,stride:motion?.stride??0,speed:motion?.speed??0,
  }
}
export function useSimulationRegistry(){
  const [registry]=useState(()=>{
    const {layout,workforce}=useStudio.getState()
    return createCompanySimulation(workforce?{...layout,departments:[]}:layout)
  })
  return registry
}
