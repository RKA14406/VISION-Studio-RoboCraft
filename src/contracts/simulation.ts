import type { Point3 } from './studio'

export type AgentActivity = 'idle'|'working'|'thinking'|'walking'|'collaborating'|'waiting'|'resting'|'completed'|'blocked'
export type AgentAnimation = 'idle'|'work'|'think'|'walk'|'talk'|'wait'|'rest'|'success'|'blocked'
export type SimulationSpeed = .5|1|2
export interface AgentSnapshot {
  id: string
  departmentId: string
  name: string
  role: string
  activity: AgentActivity
  activitySince: number
  executionMode?: 'local-tool'|'model'
  executionSince?: number
  animation: AgentAnimation
  task: string|null
  dependencies: string[]
  location: string
  destination: string|null
  partner: string|null
  partnerId: string|null
  running: boolean
  label: string
}
/** A semantic input for simulator fixtures or a later activity adapter. Movement stays local. */
export interface ActivityIntent {
  robotId: string
  activity: 'working'|'thinking'|'waiting'|'completed'|'blocked'
  task: string
  durationSeconds: number
}
export interface AgentMotion {
  position: Point3
  yaw: number
  seated: boolean
  seatOffset: number
  stride: number
  exchange: number
  speed: number
  animation: AgentAnimation
}
export interface SimulationEvent {
  id: number
  time: number
  type: 'handoff'|'assigned'|'started'|'request'|'arrival'|'completed'|'approval'|'blocked'|'info'
  text: string
  participants?: readonly [sourceId: string, targetId: string]
}
export interface DemoTask {
  id: string
  label: string
  department: string
  agentId: string
  dependencies: string[]
  status: 'pending'|'active'|'done'|'blocked'
}
export interface DemoSnapshot {
  phase: 'idle'|'running'|'approval'|'approved'|'rejected'|'cancelled'
  message: string
  missing: string[]
  tasks: DemoTask[]
}
export interface SimulationSnapshot {
  running: boolean
  speed: SimulationSpeed
  agents: AgentSnapshot[]
  events: SimulationEvent[]
  demo: DemoSnapshot
}
export const inquiry = 'الزبون بده موقع بسيط، بس ميزانيته ما بتتعدّى ٣٠٠ دينار. جهّزله عرض سعر.'
export const quotation = {
  items: [{label:'One-page website',amount:190}, {label:'Responsive QA',amount:60}, {label:'Launch handoff',amount:30}],
  total:280, budget:300, currency:'JOD',
} as const
