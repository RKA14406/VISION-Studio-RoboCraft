import { describe,expect,it } from 'vitest'
import { createCompanySimulation } from '../src/activity/companySimulation'
import { canTransition } from '../src/activity/transitions'
import { attachments,deriveRooms } from '../src/studio/attachments'
import { buildNavigation,findRoute } from '../src/studio/navigation'
import { defaultLayout,instantiateDepartment } from '../src/studio/layout'
import { departments } from '../src/studio/templates'
import { useStudio } from '../src/studio/store'

const full=()=>({...defaultLayout(),departments:attachments.map((slot,i)=>instantiateDepartment(departments[i],slot.id,'department-'+i))})
function step(engine:ReturnType<typeof createCompanySimulation>,seconds:number) {
  for(let n=0;n<seconds*20;n++)engine.advance(.05)
}
function until(engine:ReturnType<typeof createCompanySimulation>,predicate:()=>boolean,seconds=140) {
  for(let n=0;n<seconds*20;n++){
    if(predicate())return true
    engine.advance(.05)
  }
  return predicate()
}

describe('local company simulation',()=>{
  it('allows setup, walk, wait, collaboration and completion transitions',()=>{
    expect(canTransition('working','walking')).toBe(true)
    expect(canTransition('walking','waiting')).toBe(true)
    expect(canTransition('waiting','collaborating')).toBe(true)
    expect(canTransition('collaborating','completed')).toBe(true)
    expect(canTransition('idle','completed')).toBe(false)
    expect(canTransition('resting','collaborating')).toBe(false)
  })
  it('uses the same simulation seed and clock independent of frame grouping',()=>{
    const a=createCompanySimulation(full(),7),b=createCompanySimulation(full(),7)
    for(let i=0;i<600;i++)a.advance(.05)
    for(let i=0;i<300;i++)b.advance(.1)
    expect(a.getSnapshot()).toEqual(b.getSnapshot())
  })
  it('freezes data and motion on pause and resumes at the selected speed',()=>{
    const run=createCompanySimulation(full())
    step(run,10)
    run.setRunning(false)
    const paused=run.getSnapshot(), time=run.time()
    const motion=paused.agents.map(a=>run.motion(a.id))
    step(run,10)
    expect(run.getSnapshot()).toBe(paused)
    expect(paused.agents.map(a=>run.motion(a.id))).toEqual(motion)
    run.setSpeed(.5);run.setRunning(true);step(run,2)
    expect(run.time()-time).toBeCloseTo(1)
    run.setSpeed(2);step(run,2)
    expect(run.time()-time).toBeCloseTo(5)
  })
  it('requires templates rather than editable department names to start',()=>{
    const run=createCompanySimulation(defaultLayout())
    expect(run.startDemo()).toBe(false)
    expect(run.getSnapshot().demo.missing).toEqual(['Customer Support','Business & Strategy','Finance'])
    expect(run.getSnapshot().demo.phase).toBe('idle')
  })
  it('reserves distinct hub positions and completes the mock handoffs at the right departments',()=>{
    const layout=full()
    const graph=buildNavigation(layout)
    for(const room of deriveRooms(layout).slice(1))expect(findRoute(graph,room.id+':desk','hub:meeting:1'),room.id).not.toBeNull()
    layout.departments.forEach((d,i)=>d.name='Division '+i)
    const run=createCompanySimulation(layout,3)
    expect(run.startDemo()).toBe(true)
    expect(until(run,()=>run.getSnapshot().agents.filter(a=>a.activity==='collaborating').length===2,73)).toBe(true)
    const people=run.getSnapshot().agents.filter(a=>a.activity==='collaborating')
    expect(people.map(a=>a.location)).toEqual(['Hub meeting area','Hub meeting area'])
    expect(run.motion(people[0].id)?.position).not.toEqual(run.motion(people[1].id)?.position)
    expect(until(run,()=>run.getSnapshot().demo.phase!=='running',100)).toBe(true)
    if(run.getSnapshot().demo.phase!=='approval')throw Error(JSON.stringify(run.getSnapshot(),null,2))
    expect(run.getSnapshot().demo.tasks.every(t=>t.status==='done')).toBe(true)
    expect(run.getSnapshot().events.some(e=>e.type==='request')).toBe(true)
    run.decide(true)
    expect(run.getSnapshot().demo.phase).toBe('approved')
  })
  it('completes when Engineering retains its original east connection',()=>{
    const ids=['strategy','engineering','finance','marketing','support','custom']
    const starter={...defaultLayout(),departments:attachments.map((port,i)=>{
      const template=departments.find(t=>t.id===ids[i])!
      return instantiateDepartment(template,port.id,template.id)
    })}
    const graph=buildNavigation(starter)
    for(const role of ['engineering','strategy'])for(const node of ['hub:meeting:1','hub:meeting:2']) {
      expect(findRoute(graph,role+':desk',node),role+' → '+node).not.toBeNull()
    }
    const run=createCompanySimulation(starter)
    run.startDemo()
    expect(until(run,()=>run.getSnapshot().demo.phase!=='running',100)).toBe(true)
    expect(run.getSnapshot().demo.phase,run.getSnapshot().demo.message).toBe('approval')
    run.decide(false)
    expect(run.getSnapshot().demo.phase).toBe('rejected')
  })
  it('bounds reservations during autonomous lounge visits and sends robots back to work',()=>{
    const run=createCompanySimulation(defaultLayout())
    const id=run.getSnapshot().agents[0].id
    expect(until(run,()=>run.getSnapshot().agents[0].activity==='resting',75)).toBe(true)
    expect(run.motion(id)?.seated).toBe(true)
    expect(run.getSnapshot().agents[0].location).toBe('Hub lounge')
    expect(until(run,()=>run.getSnapshot().agents[0].activity==='working',65)).toBe(true)
  })
  it('cancels a scenario and drops references when a moving department is removed',()=>{
    const layout=full()
    const run=createCompanySimulation(layout)
    run.startDemo()
    expect(until(run,()=>run.getSnapshot().agents.some(a=>a.activity==='walking'),40)).toBe(true)
    const walker=run.getSnapshot().agents.find(a=>a.activity==='walking')!
    run.setLayout({...layout,departments:layout.departments.filter(d=>d.id!==walker.departmentId)})
    expect(run.motion(walker.id)).toBeUndefined()
    expect(run.getSnapshot().agents).toHaveLength(5)
    expect(run.getSnapshot().demo.phase).toBe('cancelled')
    expect(run.getSnapshot().agents.every(a=>a.partner!==walker.name)).toBe(true)
    step(run,45)
    expect(run.getSnapshot().agents.every(a=>a.departmentId!==walker.departmentId)).toBe(true)
  })
  it('accepts bounded semantic inputs without changing persisted configuration',()=>{
    const layout=defaultLayout()
    const run=createCompanySimulation(layout)
    const id=layout.departments[0].robot.id
    expect(run.applyActivity({robotId:id,activity:'blocked',task:'Mock dependency missing',durationSeconds:2})).toBe(true)
    expect(run.getSnapshot().agents[0]).toMatchObject({activity:'blocked',animation:'blocked',task:'Mock dependency missing'})
    expect(run.applyActivity({robotId:id,activity:'completed',task:'Invalid transition',durationSeconds:2})).toBe(false)
    expect(run.applyActivity({robotId:id,activity:'working',task:'Invalid duration',durationSeconds:Infinity})).toBe(false)
    step(run,3)
    expect(run.getSnapshot().agents[0].activity).toBe('working')
    expect(layout.departments[0].robot.activity).toBe('auto')
  })
  it('handles cancellation and reset without changing layout records',()=>{
    const layout=full()
    const run=createCompanySimulation(layout)
    run.startDemo();step(run,4);run.cancelDemo()
    expect(run.getSnapshot().demo.phase).toBe('cancelled')
    expect(run.getSnapshot().agents.every(a=>a.partner===null)).toBe(true)
    run.reset()
    expect(run.time()).toBe(0)
    expect(run.getSnapshot().agents).toHaveLength(layout.departments.length)
    expect(run.getSnapshot().events).toEqual([])
    expect(run.getSnapshot().demo.phase).toBe('idle')
  })
  it('reconciles store undo, redo and imports during an active run',()=>{
    const studio=useStudio.getState
    useStudio.setState(useStudio.getInitialState(),true)
    const layout=full()
    expect(studio().importLayout(JSON.stringify(layout))).toBe(true)
    const run=createCompanySimulation(studio().layout)
    const stop=useStudio.subscribe((next,old)=>{if(next.layout!==old.layout)run.setLayout(next.layout)})
    try{
      run.startDemo();step(run,9)
      const engineer=layout.departments.find(d=>d.templateId==='engineering')!
      studio().removeRoom(engineer.id)
      expect(run.motion(engineer.robot.id)).toBeUndefined()
      expect(run.getSnapshot().demo.phase).toBe('cancelled')
      studio().undo();expect(run.motion(engineer.robot.id)).toBeDefined()
      studio().redo();expect(run.motion(engineer.robot.id)).toBeUndefined()
      studio().importLayout(JSON.stringify(defaultLayout()))
      expect(run.getSnapshot().agents.map(a=>a.id)).toEqual(['robot-engineering'])
    }finally{stop();useStudio.setState(useStudio.getInitialState(),true)}
  })
})
