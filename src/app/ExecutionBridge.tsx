import { useEffect } from 'react'
import { useStudio } from '../studio/store'
import { taskActive } from '../contracts/execution'
import type { CompanySimulation } from './Simulation'
import { projectExecution,refreshExecution,useExecution,useExecutionPolling } from './executionClient'

export function ExecutionBridge({registry,poll=true}:{registry:CompanySimulation;poll?:boolean}) {
  const snapshot=useExecution(state=>state.snapshot)
  const status=useExecution(state=>state.status)
  const showcase=useStudio(state=>state.showcase)
  useExecutionPolling(poll&&!showcase)
  useEffect(()=>{
    if(poll&&!showcase&&(import.meta.env.MODE==='employee'||new URLSearchParams(location.search).has('classic')))void refreshExecution()
  },[poll,showcase])
  useEffect(()=>{
    const project=()=>{
      const next=showcase||status!=='available'?new Map():projectExecution(snapshot?.tasks??[],Date.now())
      registry.setExecutionActivity(next)
      const hasProjection=next.size>0
      if(useExecution.getState().hasProjection!==hasProjection)useExecution.setState({hasProjection})
    }
    project()
    const recent=snapshot?.tasks.filter(task=>!taskActive(task.status)).map(task=>Date.parse(task.updatedAt)+8001-Date.now())??[]
    const deadlines=recent.filter(value=>value>0).map(value=>window.setTimeout(project,value))
    return ()=>deadlines.forEach(id=>window.clearTimeout(id))
  },[registry,snapshot,status,showcase])
  return null
}
