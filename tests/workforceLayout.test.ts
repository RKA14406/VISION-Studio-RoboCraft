import {describe,it,expect} from 'vitest'
import {attachments,deriveRooms} from '../src/studio/attachments'
import {floorDocument,instantiateDepartment,parseLayout} from '../src/studio/layout'
import {deriveFloor,workforcePort} from '../src/studio/workforce'
import {departments} from '../src/studio/templates'
import type {CompanyLayout,RoomDefinition} from '../src/contracts/studio'

const full:CompanyLayout={version:2,companyName:'Layout fixture',departments:attachments.map((port,i)=>
  instantiateDepartment(departments[i],port.id,'dept-'+i))}
const group=(departmentId:string,n:number)=>Array.from({length:n},(_,i)=>({
  departmentId,employeeId:departmentId+'-person-'+i,robotId:departmentId+'-robot-'+i,name:'Analyst'
}))

function inspect(floor:RoomDefinition[]){
  for(const [i,a] of floor.entries()){
    for(const b of floor.slice(i+1)){
      const dx=Math.abs(a.center[0]-b.center[0])-(a.size[0]+b.size[0])/2
      const dz=Math.abs(a.center[2]-b.center[2])-(a.size[1]+b.size[1])/2
      expect(Math.max(dx,dz),a.id+' vs '+b.id).toBeGreaterThan(.22)
    }
    if(!a.slot)continue
    const port=workforcePort(attachments.find(p=>p.id===a.slot)!,floor)
    const side=!a.slot.includes('-')
    expect(port.to[side?2:0]).toBeCloseTo(port.from[side?2:0])
    expect(a.robot).toBeUndefined()
    for(const [j,station] of a.stations!.entries()){
      const [x,,z]=station.seat
      expect(station.departmentId).toBe(a.id)
      expect(station.workstation).toEqual([x,0,z+.7])
      expect(a.size[0]/2-Math.abs(x)).toBeGreaterThan(1.15)
      expect(a.size[1]/2+z).toBeGreaterThan(.85)
      expect(a.size[1]/2-z).toBeGreaterThan(1.35)
      for(const b of a.stations!.slice(j+1)){
        const dx=Math.abs(x-b.seat[0]),dz=Math.abs(z-b.seat[2])
        expect(dx>=2.5||dz>=2.5).toBe(true)
      }
      if(!side)expect(Math.abs(x-port.room.offset)).toBeGreaterThan(1.18)
      if(side&&a.stations!.length>1)expect(Math.abs(z+.35)).toBeGreaterThan(1.6)
    }
  }
}

describe('server roster to physical company',()=>{
  it('round-trips a department-only floor without importing or exporting legacy employees',()=>{
    const v2=structuredClone(full)
    v2.departments[0].robot.name='Former employee'
    const doc=floorDocument(v2)
    expect(JSON.stringify(doc)).not.toContain('Former employee')
    expect(doc.departments[0]).not.toHaveProperty('robot')
    const restored=parseLayout(JSON.stringify(doc))
    expect(floorDocument(restored)).toEqual(doc)
    expect(deriveFloor(restored,[]).flatMap(room=>room.stations??[])).toEqual([])
    expect(()=>parseLayout(JSON.stringify({...v2,version:3}))).toThrow()
  })
  it.each([0,1,2,5,10])('fits %i same-role hires in each possible slot with five neighbors',n=>{
    for(const department of full.departments){
      const roster=group(department.id,n)
      const floor=deriveFloor(full,roster)
      inspect(floor)
      const room=floor.find(r=>r.id===department.id)!
      expect(room.stations!.map(s=>s.employeeId)).toEqual(roster.map(e=>e.employeeId))
      expect(floor.flatMap(r=>r.stations??[])).toHaveLength(n)
      expect(deriveFloor(parseLayout(JSON.stringify(full)),structuredClone(roster))).toEqual(floor)
      expect(deriveFloor(full,null)).toEqual(deriveRooms(full))
    }
  })
  it('grows monotonically up to the execution service limit, with a reversible transfer',()=>{
    for(const department of full.departments){
      let width=0,depth=0
      for(let count=1;count<=24;count++){
        const roster=group(department.id,count)
        const floor=deriveFloor(full,roster)
        const room=floor.find(r=>r.id===department.id)!
        expect(room.size[0]).toBeGreaterThanOrEqual(width)
        expect(room.size[1]).toBeGreaterThanOrEqual(depth)
        expect(room.size[0]*room.size[1]).toBeGreaterThan(width*depth)
        ;[width,depth]=room.size
        inspect(floor)
      }
    }
    const staff=[10,5,2,1,1,5].flatMap((n,i)=>group(full.departments[i].id,n))
    const before=deriveFloor(full,staff)
    inspect(before)
    const next=staff.map((p,i)=>i===0?{...p,departmentId:full.departments[1].id}:p)
    const after=deriveFloor(full,next)
    inspect(after)
    expect(after[1].stations).toHaveLength(9)
    expect(after[2].stations).toHaveLength(6)
    expect(deriveFloor(full,staff)).toEqual(before)
  })
})
