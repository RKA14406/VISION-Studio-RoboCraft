import type { Attachment, CompanyLayout, Opening, Point3, RoomDefinition } from '../contracts/studio'
import { attachments, deriveRooms, edgePoint } from './attachments'

export interface NavNode {
  id:string
  roomId:string
  position:Point3
  kind:'aisle'|'portal'|'desk'|'meeting'|'lounge'
  yaw?:number
}
export interface NavigationGraph {
  nodes:Map<string,NavNode>
  edges:Map<string,string[]>
}

type Footprint = {x:number;z:number;w:number;d:number;yaw:number}
const clearance=.34
const spacing=.20
const block=(x:number,z:number,w:number,d=w,yaw=0):Footprint=>({x,z,w,d,yaw})

function collides(x:number,z:number,b:Footprint,padding:number) {
  const dx=x-b.x,dz=z-b.z,c=Math.cos(b.yaw),s=Math.sin(b.yaw)
  const px=Math.max(0,Math.abs(dx*c-dz*s)-b.w/2)
  const pz=Math.max(0,Math.abs(dx*s+dz*c)-b.d/2)
  return Math.hypot(px,pz)<padding
}

export const hubOttomans = [
  {x:.81,z:1.41,color:'#b98349'},
  {x:-.85,z:1.53,color:'#9b754f'},
] as const

export function plantFitsHub(room:RoomDefinition,x:number,z:number) {
  return !room.openings.some(port=>port.edge===(z<0?'north':'south') &&
    Math.abs(x-port.offset)<port.width/2+.28 && room.size[1]/2-Math.abs(z)<1.12)
}

function footprints(room:RoomDefinition) {
  const t=room.template
  const plants=t.plants.filter(({at:[x,,z]})=>t.kind!=='lounge'||plantFitsHub(room,x,z))
    .map(({at:[x,,z],size})=>block(x,z,.53*size))
  if(t.kind==='lounge') return [...plants,...t.seating.map(s=>block(s.x,s.z,1.71,.93,s.yaw)),
    block(-.08,.46,1.14),...hubOttomans.map(s=>block(s.x,s.z,.62)),block(-1.51,-2.20,.54),block(1.56,-2.26,.68)]
  const [x,,z]=t.workstation
  const [rx,rz]=t.rack
  const desk=t.kind==='support'?block(x,z,2.68,.96):t.kind==='finance'?block(x,z,2.56,1.01):block(x,z,2.42,t.kind==='strategy'?1.04:.91)
  const obstacles=[...plants,desk]
  if(t.kind==='strategy') return [...obstacles,block(x-1.42,z,.53,.60,Math.PI/2),block(x+1.42,z,.53,.60,Math.PI/2),block(1.97,-1.96,.79,.36)]
  obstacles.push(t.kind==='engineering'?block(rx,rz,.66,.65):block(rx,rz,1.02,.72,t.kind==='marketing'?-.31:0))
  if(t.kind==='custom') obstacles.push(block(-1.57,-1.15,1.4,.66,.27))
  if(t.kind==='support'||t.kind==='finance') obstacles.push(block(-1.87,-.66,.72,.52))
  if(t.kind==='engineering' && room.center[2]<=0 && !room.openings.some(p=>p.edge==='north')) obstacles.push(block(-.16,-2.20,3.01,.57))
  return obstacles
}

function connect(graph:NavigationGraph,a:string,b:string) {
  graph.edges.get(a)!.push(b)
  graph.edges.get(b)!.push(a)
}

export function buildNavigation(layout:CompanyLayout):NavigationGraph {
  const graph:NavigationGraph={nodes:new Map(),edges:new Map()}
  function add(node:NavNode) { graph.nodes.set(node.id,node);graph.edges.set(node.id,[]) }
  for(const room of deriveRooms(layout)) {
    const [cx,,cz]=room.center
    const [w,d]=room.size
    const furniture=footprints(room)
    const template=room.template
    const chair=template.kind==='lounge'?null:block(template.seat[0],template.seat[2]-.04,.58,.52)
    const obstacles=chair?[...furniture,chair]:furniture
    const stepNodes:NavNode[]=[]
    const clear=(x:number,z:number)=>!obstacles.some(o=>collides(x,z,o,clearance))
    const lineClear=(a:Point3,b:Point3,items:Footprint[],pad=clearance)=>{
      const steps=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.08))
      for(let i=0;i<=steps;i++){
        const t=i/steps
        if(items.some(o=>collides(a[0]+(b[0]-a[0])*t-cx,a[2]+(b[2]-a[2])*t-cz,o,pad)))return false
      }
      return true
    }
    for(let i=Math.ceil((-w/2+.38)/spacing);i*spacing<=w/2-.38;i++)for(let j=Math.ceil((-d/2+.36)/spacing);j*spacing<=d/2-.36;j++){
      const x=i*spacing,z=j*spacing
      if(!clear(x,z))continue
      const id=room.id+':g:'+i+':'+j
      const node:NavNode={id,roomId:room.id,kind:'aisle',position:[cx+x,0,cz+z]}
      add(node);stepNodes.push(node)
      for(const [di,dj] of [[0,-1],[-1,-1],[-1,0],[-1,1]]){
        const near=graph.nodes.get(room.id+':g:'+(i+di)+':'+(j+dj))
        if(near&&lineClear(node.position,near.position,obstacles))connect(graph,id,near.id)
      }
    }
    function lead(id:string,kind:NavNode['kind'],position:Point3,yaw?:number,terminal=false) {
      add({id,kind,roomId:room.id,position,yaw})
      const candidates=stepNodes.map(node=>({node,distance:Math.hypot(position[0]-node.position[0],position[2]-node.position[2])}))
        .filter(e=>e.distance<(terminal?1.05:.91)).sort((a,b)=>a.distance-b.distance)
      for(const {node} of candidates.filter(e=>lineClear(position,e.node.position,obstacles)).slice(0,3))connect(graph,id,node.id)
    }
    function seat(id:string,kind:'desk'|'lounge',x:number,z:number,yaw:number,approach:Point3,own:Footprint|null) {
      const position:Point3=[cx+x,0,cz+z]
      const exitId=id+':approach'
      lead(exitId,'aisle',approach,undefined,true)
      add({id,kind,roomId:room.id,position,yaw})
      // Reserve the last connector for boarding the actual seat. Its upholstery
      // is the intended contact surface. All other furniture remains solid.
      const blockers=(chair&&kind==='desk'?furniture:obstacles).filter(o=>!own||o.x!==own.x||o.z!==own.z)
      if(lineClear(position,approach,blockers,.065))connect(graph,id,exitId)
    }
    if(template.kind==='lounge'){
      lead('hub:meeting:1','meeting',[cx-.58,0,cz-2.16],1.18)
      lead('hub:meeting:2','meeting',[cx+.58,0,cz-2.16],-1.18)
      hubOttomans.forEach(({x,z},i)=>seat('hub:lounge:'+i,'lounge',x,z,i===0?-.95:.88,[cx+x,0,cz+2.28],block(x,z,.62)))
    } else {
      const [x,,z]=template.seat
      const [ax,,az]=template.workstationApproach
      seat(room.id+':desk','desk',x,z,0,[cx+ax,0,cz+az],null)
    }
    for (const port of attachments) {
      const used=layout.departments.find(entry=>entry.slot===port.id)
      if(!used|| (room.id!=='hub'&&room.id!==used.id))continue
      const opening:Opening=room.id==='hub'?port.hub:port.room
      const boundary=edgePoint(room.center,room.size,opening.edge,opening.offset)
      const dx=opening.edge==='east'?-.54:opening.edge==='west'?.54:0
      const dz=opening.edge==='south'?-.54:opening.edge==='north'?.54:0
      const inner:Point3=[boundary[0]+dx,0,boundary[2]+dz]
      const id=portalId(room.id,port)
      lead(id+':inside','aisle',inner)
      add({id,roomId:room.id,kind:'portal',position:boundary})
      if(lineClear(boundary,inner,obstacles,clearance))connect(graph,id,id+':inside')
    }
  }
  for(const room of layout.departments){
    const port=attachments.find(entry=>entry.id===room.slot)!
    connect(graph,portalId('hub',port),portalId(room.id,port))
  }
  return graph
}

function portalId(room:string,port:Attachment) {return room+':portal:'+port.id}

export function findRoute(graph:NavigationGraph,from:string,to:string,shouldVisit:(node:NavNode)=>boolean=()=>true):NavNode[]|null {
  if(!graph.nodes.has(from)||!graph.nodes.has(to))return null
  const queue=[from]
  const previous=new Map<string,string|null>([[from,null]])
  for(let i=0;i<queue.length;i++){
    const current=queue[i]
    if(current===to){
      const result:NavNode[]=[]
      for(let id:string|null=current;id!==null;id=previous.get(id)!)result.push(graph.nodes.get(id)!)
      return result.reverse()
    }
    for(const id of graph.edges.get(current)??[]) if(!previous.has(id) && (id===to||shouldVisit(graph.nodes.get(id)!))){queue.push(id);previous.set(id,current)}
  }
  return null
}
