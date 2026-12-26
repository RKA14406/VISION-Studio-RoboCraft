import type { Attachment, CompanyLayout, Point3, RoomDefinition, WorkforceMember, Workstation } from '../contracts/studio'
import { departmentSize, deriveRooms, edgePoint } from './attachments'

// Leave hub doors at their original coordinates. Grow each quadrant away from both
// axes. A deeper east/west wing only pushes out its own north and south neighbours.
function displacement(slot:string, rooms:readonly RoomDefinition[]) {
  if(!slot.includes('-'))return 0
  const side=rooms.find(r=>r.slot===slot.split('-')[1])
  return (slot.startsWith('south')?1:-1)*((side?.size[1]??departmentSize[1])-departmentSize[1])/2
}

export function workforcePort(port:Attachment,rooms:readonly RoomDefinition[]):Attachment {
  const built=rooms.find(r=>r.slot===port.id)
  const center:Point3=built?.center??[port.center[0],0,port.center[2]+displacement(port.id,rooms)]
  const room=built?.openings[0]??port.room
  return {...port,center,room,to:edgePoint(center,built?.size??departmentSize,room.edge,room.offset)}
}

function department(base:RoomDefinition,people:readonly WorkforceMember[]):RoomDefinition {
  const slot=base.slot!
  const side=!slot.includes('-')
  const right=slot.endsWith('east')?1:-1
  const south=slot.startsWith('south')?1:-1
  const count=people.length
  // Grow in alternating bands. The side wings use pairs of rows for the central aisle.
  let columns=1,rows=1
  while(columns*rows<count){
    if(side&&rows===1)rows=2
    else if(columns<=rows)columns++
    else rows+=side?2:1
  }
  // Fixed pitches keep a clear cross aisle between desk rows. Reserve extra space
  // on the door axis and keep the original shell for the first workstation.
  const pitchX=2.52,pitchZ=2.55
  const margin=Math.max(0,count-1)*.075
  const width=Math.max(5.6,columns*pitchX+(side ? .62 : 1.02))+margin
  const depth=Math.max(5.8,rows*pitchZ+(side?1.36:.92))+margin
  const dx=right*(width-base.size[0])/2
  const dz=side?0:south*(depth-base.size[1])/2
  const stations:Workstation[]=people.map((person,i)=>{
    const row=Math.floor(i/columns),col=i%columns
    const x=side?(col-(columns-1)/2)*pitchX:
      right*((count===1?4.03:col===0?1.23:4.25+(col-1)*pitchX)-width/2)
    const z=(row-(rows-1)/2)*pitchZ-.35+(side&&rows>1?(row<rows/2?-.43:.43):0)
    return {...person,seat:[x,0,z],workstation:[x,0,z+.70]}
  })
  const opening=base.openings[0]
  return {...base,robot:undefined,stations,size:[width,depth],
    center:[base.center[0]+dx,0,base.center[2]+dz],
    openings:[{...opening,offset:opening.offset-(side?0:dx)}]}
}

export function deriveFloor(layout:CompanyLayout, workforce:readonly WorkforceMember[]|null):RoomDefinition[] {
  const rooms=deriveRooms(layout)
  if(workforce===null)return rooms
  const floor=rooms.map(r=>r.slot?department(r,workforce.filter(e=>e.departmentId===r.id)):r)
  for(const room of floor)if(room.slot)room.center[2]+=displacement(room.slot,floor)
  return floor
}
