import { useSimulation } from '../app/Simulation'
import { useStudio } from '../studio/store'
import { ActivityBadge } from './activityPresentation'

export function ActivityOverlay({executionOnly=false}:{executionOnly?:boolean}) {
  const {snapshot}=useSimulation()
  const clean=useStudio(s=>s.cleanView)
  const build=useStudio(s=>s.mode==='build')
  if(clean||build) return null
  const approval=snapshot.demo.phase==='approval'?snapshot.demo.tasks.at(-1)?.agentId:null
  return <div className="scene-activity" aria-hidden="true">
    <span className="scene-handoff" hidden><i/></span>
    {snapshot.agents.filter(agent=>!executionOnly||agent.executionMode).map(agent=><div data-activity-agent={agent.id} className="scene-agent-label" key={agent.id} hidden>
      <ActivityBadge activity={approval===agent.id?'approval':agent.activity} label={approval===agent.id?undefined:agent.label}/>
    </div>)}
  </div>
}
