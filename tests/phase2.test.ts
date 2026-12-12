import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachments, deriveRooms } from '../src/studio/attachments'
import { defaultLayout, historyLimit, instantiateDepartment, layoutKey, parseLayout, recoveryKey } from '../src/studio/layout'
import { departments, engineering } from '../src/studio/templates'
import type { Department, SlotId } from '../src/contracts/studio'

const populated = () => ({
  ...defaultLayout(),
  departments: attachments.map((port, n) =>
    instantiateDepartment(departments[n % departments.length], port.id, `dept-${n}`)),
})

describe('company import and geometry', () => {
  it('places six independent departments without overlapping footprints and opens paired ports', () => {
    const layout = parseLayout(JSON.stringify(populated()))
    const rooms = deriveRooms(layout)
    const hub = rooms[0]
    expect(rooms).toHaveLength(7)
    expect(hub.id).toBe('hub')
    expect(hub.openings).toHaveLength(6)
    for (let n=1; n<rooms.length; n++) {
      const room=rooms[n], port=attachments.find(a=>a.id===room.slot)!
      expect(hub.openings).toContainEqual(port.hub)
      expect(room.openings).toEqual([port.room])
      expect(port.hub.width).toBe(port.room.width)
      const acrossX = ['east','west'].includes(port.hub.edge)
      expect(port.from[acrossX ? 2 : 0]).toBeCloseTo(port.to[acrossX ? 2 : 0])
      for (const prior of rooms.slice(0,n)) {
        const separateX = Math.abs(prior.center[0]-room.center[0]) >= (prior.size[0]+room.size[0])/2
        const separateZ = Math.abs(prior.center[2]-room.center[2]) >= (prior.size[1]+room.size[1])/2
        expect(separateX || separateZ).toBe(true)
      }
    }
  })

  it.each([
    ['a shared connection', (first:Department,other:Department)=>{ other.slot=first.slot }],
    ['a duplicate department ID', (first:Department,other:Department)=>{ other.id=first.id }],
    ['a duplicate robot ID', (first:Department,other:Department)=>{ other.robot.id=first.robot.id }],
    ['the reserved hub ID', (_first:Department,other:Department)=>{ other.id='hub' }],
    ['an invalid connection', (_first:Department,other:Department)=>{ other.slot='roof' as SlotId }],
  ] as const)('rejects %s', (_name, damage) => {
    const layout = populated()
    damage(layout.departments[0],layout.departments[1])
    expect(()=>parseLayout(JSON.stringify(layout))).toThrow()
  })

  it('upgrades a minimal v1 import to a validated v2 department and robot', () => {
    const doc={version:1,companyName:'Test',departments:[{id:'old',slot:'east',templateId:'engineering'}]}
    const migrated=parseLayout(JSON.stringify(doc))
    expect(migrated.version).toBe(2)
    expect(migrated.departments[0]).toEqual(instantiateDepartment(engineering,'east','old'))
    expect(parseLayout(JSON.stringify(migrated))).toEqual(migrated)
  })
})

describe('builder transactions and recovery', () => {
  let records: Map<string,string>
  beforeEach(()=>{
    records = new Map()
    vi.stubGlobal('localStorage', {getItem:(key:string)=>records.get(key) ?? null,setItem:(key:string,value:string)=>records.set(key,value)})
    vi.resetModules()
  })
  afterEach(()=>vi.unstubAllGlobals())

  it('commits build and customization together with valid history, preserving stable robot and room IDs',async()=>{
    const {useStudio} = await import('../src/studio/store')
    const state=useStudio.getState
    const initial=state().layout
    state().previewExpansion('west')
    expect(state().confirmBuild()).toBe(false)
    expect(state().layout).toBe(initial)
    state().chooseTemplate('strategy')
    expect(state().confirmBuild()).toBe(true)
    const built=state().layout.departments.find(room=>room.slot==='west')!
    const id=built.id
    expect(state().selected).toBe(id)
    expect(state().updateDepartment(id,{name:'Production',accent:'#AbCdEf',robot:{name:'Ada',role:'Lead',activity:'thinking'}})).toBe(true)
    const updated=state().layout.departments.find(room=>room.id===id)!
    expect(updated).toMatchObject({name:'Production',accent:'#abcdef',robot:{...built.robot,name:'Ada',role:'Lead',activity:'thinking'}})
    expect(state().removeRoom('hub')).toBe(false)
    state().previewExpansion('west')
    expect(state().confirmBuild()).toBe(false)
    expect(state().removeRoom(id)).toBe(true)
    expect(state().selected).toBe('hub')
    expect(state().undo()).toBe(true)
    expect(state().layout.departments).toContainEqual(updated)
    expect(state().redo()).toBe(true)
    expect(state().layout.departments).not.toContainEqual(updated)
    state().undo()
    state().setCompanyName('New branch')
    expect(state().redo()).toBe(false)
    const exported = state().exportLayout()
    expect(JSON.parse(records.get(layoutKey)!)).toEqual(JSON.parse(exported))
    state().resetCompany()
    expect(state().importLayout(exported)).toBe(true)
    expect(state().layout.companyName).toBe('New branch')
    expect(state().layout.departments).toContainEqual(updated)
  })

  it('preserves corrupt save bytes before explicit recovery and rejects invalid replacement atomically',async()=>{
    records.set(layoutKey,'{bad')
    const {useStudio}=await import('../src/studio/store')
    const state=useStudio.getState
    expect(state().notice).toMatch(/saved company/i)
    const initial=state().layout
    expect(records.get(layoutKey)).toBe('{bad')
    expect(state().importLayout('{"version":9}')).toBe(false)
    expect(state().layout).toBe(initial)
    expect(state().past).toHaveLength(0)
    expect(records.get(layoutKey)).toBe('{bad')
    expect(state().resetCompany()).toBe(true)
    expect(records.get(recoveryKey)).toBe('{bad')
    expect(parseLayout(records.get(layoutKey)!)).toEqual(defaultLayout())
  })

  it('caps undo history and preserves the current layout after a rejected edit',async()=>{
    const {useStudio}=await import('../src/studio/store')
    const state=useStudio.getState
    for(let n=0;n<historyLimit+3;n++) state().setCompanyName(`Studio ${n}`)
    expect(state().past.length).toBe(historyLimit)
    const before=state().layout, history=state().past
    expect(state().updateDepartment('engineering',{accent:'invalid'})).toBe(false)
    expect(state().layout).toBe(before)
    expect(state().past).toBe(history)
    for(let n=0;n<historyLimit;n++) expect(state().undo()).toBe(true)
    expect(state().undo()).toBe(false)
  })
})
