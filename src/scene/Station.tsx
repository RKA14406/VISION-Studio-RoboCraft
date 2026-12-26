import { useMemo, type ReactNode } from 'react'
import type { Group } from 'three'
import type { RoomDefinition, TemplateId } from '../contracts/studio'
import { Model } from './architecture/model'
import { officeChair, screenFrame } from './architecture/furniture'
import { RoomArrival } from './RoomArrival'
import { useStudio } from '../studio/store'

type StationDefinition=NonNullable<RoomDefinition['stations']>[number]

// One baked desk per department style. Clones share geometry, shaders and textures.
const desks=new Map<TemplateId,Group>()
function desk(kind:TemplateId) {
  const cached=desks.get(kind)
  if(cached)return cached
  const m=new Model()
  const metal='#37434c'
  const wood={engineering:'#ac7651',strategy:'#99694e',finance:'#946748',support:'#ba9676',marketing:'#a98169',custom:'#ba9a73'}[kind]
  m.box([0,.79,0],[1.78,.12,.78],wood,'wood',.04)
  m.box([0,.718,0],[1.65,.03,.7],metal,'metal')
  for(const x of [-.69,.69]){
    m.box([x,.39,0],[.07,.68,.41],metal,'metal',.018)
    m.box([x,.055,0],[.18,.08,.62],metal,'metal',.02)
  }
  m.box([0,.866,-.19],[.66,.026,.20],'#263139','metal',.01)
  for(let i=0;i<3;i++)for(let j=0;j<11;j++)
    m.box([-.274+j*.055,.884,-.246+i*.056],[.039,.009,.036],'#b6b8b5')
  m.ball([.46,.881,-.16],[.055,.035,.081],'#d5dcda')
  m.at([-.57,0,.12],-.23,()=>{
    m.box([0,.867,0],[.23,.025,.15],metal,'metal')
    m.box([0,.99,0],[.052,.25,.04],metal,'metal')
    screenFrame(m,[0,1.19,0],.59,.37)
    for(let k=0;k<4;k++)m.box([-.044+k*.019,1.29-k*.058,.048],[.28-k*.049,.013,.006],k%2?'#81c6bb':'#5e9cb9','light')
  })
  if(kind==='support'){
    for(const x of [.45,.68])m.ball([x,.94,.17],[.067,.09,.067],metal,'metal')
    m.rod([.45,1.01,.17],[.68,1.01,.17],.025,metal)
  }else if(kind==='engineering'){
    m.drum([.64,.91,.18],.08,.12,'#b9cbca')
    m.drum([.64,.972,.18],.06,.005,'#493d30')
  }else{
    for(let i=0;i<3;i++)m.box([.54+i*.021,.863+i*.023,.16],[.36,.021,.26],['#ebe0cb','#9cb0ab','#d6bd96'][i],'paint',0,[0,i*.11,0])
    if(kind==='finance') {
      m.box([.61,.39,.03],[.45,.68,.62],'#755a43','wood',.025)
      for(let i=0;i<3;i++)m.box([.61,.2+i*.19,.35],[.26,.028,.02],'#c9ae81','metal')
    }
  }
  const group=m.finish()
  desks.set(kind,group)
  return group
}
const chairModel=new Model()
officeChair(chairModel,[0,0,0])
const chair=chairModel.finish()

export function Station({room,station,children}:{room:RoomDefinition;station:StationDefinition;children:ReactNode}){
  const kind=room.template.kind
  const table=useMemo(()=>kind==='lounge'?null:desk(kind).clone(),[kind])
  const seat=useMemo(()=>chair.clone(),[])
  const [x,y,z]=station.seat
  const [a,b,c]=station.workstation
  const [cx,cy,cz]=room.center
  if(!table)return null
  return <RoomArrival center={[cx+x,cy+y,cz+z]} stationId={station.robotId} animate>
    <group name={'workstation:'+station.robotId} dispose={null} onClick={event=>{
      if(event.delta>5)return
      event.stopPropagation()
      useStudio.getState().selectRobot(station.robotId,false)
    }}>
      <primitive object={seat}/>
      <primitive object={table} position={[a-x,b-y,c-z]}/>
    </group>
    {children}
  </RoomArrival>
}
