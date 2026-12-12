import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCompanySimulation } from '../src/activity/companySimulation'
import { defaultLayout, layoutKey } from '../src/studio/layout'
import { createShowcaseLayout, showcaseSessionKey } from '../src/studio/showcase'
import { frameRooms } from '../src/scene/cameraFraming'
import { deriveRooms } from '../src/studio/attachments'
import { indicatorDetail } from '../src/ui/activityPresentation'

function storage() {
  const map = new Map<string,string>()
  return {
    getItem:(key:string)=>map.get(key)??null,
    setItem:(key:string,value:string)=>map.set(key,value),
    removeItem:(key:string)=>map.delete(key),
  }
}

describe('studio workspace isolation',()=>{
  let personal:ReturnType<typeof storage>, session:ReturnType<typeof storage>
  const saved={...defaultLayout(),companyName:'Private design studio'}
  beforeEach(()=>{
    personal=storage()
    session=storage()
    personal.setItem(layoutKey,JSON.stringify(saved))
    vi.stubGlobal('localStorage',personal)
    vi.stubGlobal('sessionStorage',session)
    vi.resetModules()
  })
  afterEach(()=>vi.unstubAllGlobals())

  it('keeps showcase edits and historical personal changes in separate workspaces',async()=>{
    const {useStudio}=await import('../src/studio/store')
    const get=useStudio.getState
    get().setCompanyName('Personal before tour')
    const own=personal.getItem(layoutKey)
    get().enterShowcase()
    expect(get().layout.departments).toHaveLength(6)
    expect(get().mode).toBe('operations')
    get().setCompanyName('Showcase draft')
    expect(personal.getItem(layoutKey)).toBe(own)
    expect(JSON.parse(session.getItem(showcaseSessionKey)!).companyName).toBe('Showcase draft')
    get().leaveShowcase()
    expect(get().layout.companyName).toBe('Personal before tour')
    expect(session.getItem(showcaseSessionKey)).toBeNull()
    get().undo()
    expect(get().layout.companyName).toBe(saved.companyName)
  })

  it('reloads the isolated draft and can reopen the personalized save',async()=>{
    session.setItem(showcaseSessionKey,JSON.stringify({...createShowcaseLayout(),companyName:'Open showroom'}))
    const {useStudio}=await import('../src/studio/store')
    expect(useStudio.getState().layout.companyName).toBe('Open showroom')
    useStudio.getState().leaveShowcase()
    expect(useStudio.getState().layout).toEqual(saved)
  })

  it('restores the personal company even when tab storage is unavailable',async()=>{
    vi.stubGlobal('sessionStorage',undefined)
    const {useStudio}=await import('../src/studio/store')
    useStudio.getState().enterShowcase()
    expect(useStudio.getState().showcase).toBe(true)
    useStudio.getState().leaveShowcase()
    expect(useStudio.getState().layout).toEqual(saved)
  })

  it('clears stable robot selection and follow when a department is removed',async()=>{
    const {useStudio}=await import('../src/studio/store')
    const get=useStudio.getState
    get().selectRobot('robot-engineering')
    get().followRobot('robot-engineering')
    expect(get().selectedRobot).toBe('robot-engineering')
    expect(get().followingRobot).toBe('robot-engineering')
    get().setCompanyName('Studio rename')
    expect(get().selectedRobot).toBe('robot-engineering')
    get().removeRoom('engineering')
    expect([get().selectedRobot,get().followingRobot]).toEqual([null,null])
    expect(get().selected).toBe('hub')
    get().undo()
    expect(get().layout.departments[0].robot.id).toBe('robot-engineering')
    expect(get().selectedRobot).toBeNull()
  })
})

it('uses time and zoom to declutter indicators while keeping a selected agent legible',()=>{
  expect(indicatorDetail('working',1,28,false)).toBe('hidden')
  expect(indicatorDetail('working',1,46,false)).toBe('icon')
  expect(indicatorDetail('working',1,70,false)).toBe('label')
  expect(indicatorDetail('working',4,70,false)).toBe('hidden')
  expect(indicatorDetail('working',10,28,true)).toBe('label')
  expect(indicatorDetail('approval',12,70,false)).toBe('label')
})

it('shifts automatic camera fits into the unobstructed part of a desktop or mobile viewport',()=>{
  const rooms=deriveRooms(createShowcaseLayout())
  const bare=frameRooms(rooms,1366,678,0,.77,false)
  const drawer=frameRooms(rooms,1366,678,0,.77,false,{right:350,bottom:0})
  const small=frameRooms(rooms,390,754,0,.77,false,{right:0,bottom:460})
  const mobileBare=frameRooms(rooms,390,754,0,.77,false)
  expect((drawer.target.x-bare.target.x)*drawer.zoom).toBeCloseTo(175)
  expect(drawer.zoom).toBeLessThanOrEqual(bare.zoom)
  expect(small.target.y).toBeLessThan(mobileBare.target.y)
  expect(small.zoom).toBeLessThanOrEqual(mobileBare.zoom)
})

it('links handoff events and workflow steps to stable existing robot identities',()=>{
  const engine=createCompanySimulation(createShowcaseLayout())
  engine.setSpeed(2)
  expect(engine.startDemo()).toBe(true)
  const observed=new Set<string>()
  for(let i=0;i<600;i++){
    engine.advance(.1)
    for(const item of engine.getSnapshot().events){
      if(item.type==='handoff')observed.add(item.participants!.join('>'))
    }
    if(engine.getSnapshot().demo.phase==='approval')break
  }
  const snapshot=engine.getSnapshot()
  expect(snapshot.demo.phase).toBe('approval')
  expect([...observed]).toEqual([
    'robot-support>robot-strategy','robot-strategy>robot-engineering',
    'robot-engineering>robot-finance','robot-finance>robot-strategy',
  ])
  expect(snapshot.demo.tasks.every(task=>snapshot.agents.some(agent=>agent.id===task.agentId))).toBe(true)
})
