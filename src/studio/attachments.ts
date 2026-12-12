import type { Attachment, CompanyLayout, Department, Edge, Opening, Point3, RoomDefinition, SlotId } from '../contracts/studio'
import { departments, lounge } from './templates'

const hubCenter: Point3 = [-3.4,0,0]
const hubSize: [number,number] = [6.4,5.8]
export const departmentSize: [number,number] = [5.6,5.8]
const opposite: Record<Edge,Edge> = {north:'south',south:'north',east:'west',west:'east'}

export function edgePoint(center:Point3, [width,depth]:[number,number], edge:Edge, offset:number):Point3 {
  const [x,y,z] = center
  switch(edge) {
    case 'north': return [x+offset,y,z-depth/2]
    case 'south': return [x+offset,y,z+depth/2]
    case 'east': return [x+width/2,y,z+offset]
    case 'west': return [x-width/2,y,z+offset]
  }
}
function attachment(id:SlotId, label:string, edge:Edge, offset:number, center:Point3, roomOffset=0):Attachment {
  const width = edge==='east'||edge==='west' ? 1.6 : 1.06
  const hub:Opening={edge,offset,width}
  const room:Opening={edge:opposite[edge],offset:roomOffset,width}
  return {id,label,center,hub,room,from:edgePoint(hubCenter,hubSize,edge,offset),to:edgePoint(center,departmentSize,room.edge,roomOffset)}
}

export const attachments: readonly Attachment[] = [
  attachment('west','West','west',0,[-9.8,0,0]),
  attachment('east','East','east',0,[3,0,0]),
  attachment('north-west','Northwest','north',-2.56,[-6.34,0,-6.23],.38),
  attachment('north-east','Northeast','north',2.56,[-.46,0,-6.23],-.38),
  attachment('south-west','Southwest','south',-2.56,[-6.34,0,6.23],.38),
  attachment('south-east','Southeast','south',2.56,[-.46,0,6.23],-.38),
]

export function deriveRooms(layout:CompanyLayout):RoomDefinition[] {
  return [{
    id:'hub',name:'Central hub',accent:'#efb270',center:hubCenter,size:hubSize,
    template:lounge,openings:attachments.filter(port=>layout.departments.some(room=>room.slot===port.id)).map(port=>port.hub),
  }, ...layout.departments.map(deriveDepartment)]
}

function deriveDepartment(department:Department):RoomDefinition {
  const attachment = attachments.find(item=>item.id===department.slot)!
  const template = departments.find(item=>item.id===department.templateId)!
  return {...department,center:attachment.center,size:departmentSize,template,openings:[attachment.room]}
}
