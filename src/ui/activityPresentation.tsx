import type { AgentActivity } from '../contracts/simulation'
import { Icon } from './Icons'

export type VisualActivity = AgentActivity | 'approval'
export const activityPresentation: Record<VisualActivity,{icon:string;label:string;duration:number}> = {
  idle: {icon:'bot',label:'Idle',duration:0},
  working: {icon:'code',label:'Working',duration:2.5},
  thinking: {icon:'think',label:'Thinking',duration:3},
  walking: {icon:'walk',label:'Walking',duration:2.7},
  waiting: {icon:'clock',label:'Waiting',duration:3},
  collaborating: {icon:'chat',label:'Collaborating',duration:5},
  resting: {icon:'rest',label:'Resting',duration:3.4},
  completed: {icon:'check',label:'Completed',duration:2.7},
  blocked: {icon:'alert',label:'Blocked',duration:3.5},
  approval: {icon:'operations',label:'Approval required',duration:Infinity},
}

export function indicatorDetail(activity:VisualActivity, elapsed:number, zoom:number, selected:boolean) {
  if (!selected && (zoom<39 || elapsed>=activityPresentation[activity].duration)) return 'hidden'
  return zoom>=66 || selected ? 'label' : 'icon'
}

export function ActivityBadge({activity,label}:{activity:VisualActivity;label?:string}) {
  const style=activityPresentation[activity]
  return <span className="activity-badge" data-activity={activity}>
    <Icon name={style.icon} size={14}/><span className="activity-label">{label??style.label}</span>
  </span>
}
