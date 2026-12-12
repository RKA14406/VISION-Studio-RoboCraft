import type { AgentActivity, AgentAnimation } from '../contracts/simulation'

export const animations:Record<AgentActivity,AgentAnimation> = {
  idle:'idle', working:'work', thinking:'think', walking:'walk', collaborating:'talk',
  waiting:'wait', resting:'rest', completed:'success', blocked:'blocked',
}

export const transitions:Record<AgentActivity,readonly AgentActivity[]> = {
  idle:['working','thinking','walking','waiting','blocked'],
  working:['idle','thinking','walking','completed','waiting','blocked'],
  thinking:['working','idle','walking','completed','waiting','blocked'],
  walking:['idle','waiting','working','resting','blocked'],
  collaborating:['completed','waiting','walking','idle','blocked'],
  waiting:['completed','collaborating','working','thinking','walking','idle','blocked'],
  resting:['idle','walking','waiting','blocked'],
  completed:['idle','working','thinking','walking','waiting','blocked'],
  blocked:['idle','waiting','walking','working'],
}
export function canTransition(from:AgentActivity,to:AgentActivity) {
  return from===to||transitions[from].includes(to)
}
