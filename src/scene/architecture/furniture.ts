import { hubOttomans,plantFitsHub } from '../../studio/navigation'
import type { RoomDefinition, LoungeTemplate } from '../../contracts/studio'
import * as T from 'three'
import { Model, seeded, type Vec3 } from './model'

const brass = '#a88754'
const iron = '#293033'
const oak = '#ac7651'
export type DepartmentFurniture = Exclude<RoomDefinition['template'], LoungeTemplate>

function blade() {
  const geometry = new T.BufferGeometry()
  const coords: number[] = []
  // The rolled margins and bending tip keep the leaves legible under raking light.
  const vertex = (t:number, side:number): Vec3 => {
    const span = Math.sin(Math.PI*t)**.85
    return [side*.26*span, Math.sin(t*1.96)*.92-.035*Math.abs(side)*span, t*t*.78 + .08*(1-Math.abs(side))*span]
  }
  for(let row=0; row<7; row++){
    const a=row/7, b=(row+1)/7
    for(const side of [-1,0]){
      const v0=vertex(a,side), v1=vertex(b,side), v2=vertex(a,side+1), v3=vertex(b,side+1)
      coords.push(...v0,...v1,...v2,...v1,...v3,...v2)
    }
  }
  // Two-sided leaves also cast proper silhouettes when viewed from above.
  const back: number[] = []
  for (let i=0;i<coords.length;i+=9) back.push(...coords.slice(i,i+3), ...coords.slice(i+6,i+9), ...coords.slice(i+3,i+6))
  geometry.setAttribute('position', new T.Float32BufferAttribute([...coords,...back], 3))
  geometry.computeVertexNormals()
  return geometry
}
const leaf = blade()
export function plant(m: Model, pos: Vec3, size: number, seed = 1, potColor = '#d6c9aa') {
  m.at(pos, seed * .28, () => {
    m.drum([0,.21*size,0],.25*size,.42*size,potColor,'stone',.197*size)
    m.drum([0,.42*size,0],.25*size,.04*size,potColor,'stone')
    m.drum([0,.443*size,0],.22*size,.012*size,'#392f25')
    const rng = seeded(seed)
    const shades=['#49692f','#77903e','#325435','#5a813e','#384d26','#758b45']
    for(let i=0;i<17;i++){
      const angle = i*2.399+ rng()*.3, h=(.35+rng()*.43)*size, spread=(.07+rng()*.2)*size
      const tip:Vec3 = [Math.sin(angle)*spread, .39*size+h*.63, Math.cos(angle)*spread]
      m.rod([0,.42*size,0],tip,.009*size,'#6a7940','paint')
      m.geometry(leaf,tip,[(.3+rng()*.12)*size,h,h*(.77+rng()*.25)],shades[i%shades.length],'paint',[.1+rng()*.46,angle,0])
    }
  })
}

function sofaSegment(m: Model, x: number, z: number, angle: number) {
  m.at([x,0,z],angle,()=>{
    m.box([0,.19,0],[1.56,.22,.85],'#87765e','fabric',.095)
    m.box([0,.34,.02],[1.54,.34,.88],'#cbbda5','fabric',.13)
    for(const dx of [-.36,.36]) {
      m.box([dx,.48,.06],[.70,.21,.76],'#efe1cd','fabric',.092)
      m.box([dx,.70,-.32],[.74,.58,.23],'#e8d7bd','fabric',.09,[-.10,0,0])
    }
    m.box([-.45,.77,-.18],[.37,.33,.16],'#b7996e','fabric',.07,[-.15,0,-.17])
    for(const dx of [-.76,.76]){
      m.box([dx,.49,.04],[.18,.39,.80],'#d8c9b0','fabric',.085)
    }
    for(const dx of [-.58,.58]) for(const dz of [-.27,.27]) m.drum([dx,.11,dz],.04,.17,brass,'metal')
  })
}

function coffeeTable(m: Model) {
  m.at([-.08,0,.46],0,()=>{
    m.drum([0,.10,0],.36,.17,'#604636','wood')
    m.drum([0,.24,0],.29,.27,'#9f7958','wood')
    m.drum([0,.398,0],.64,.105,'#aa7d52','wood')
    m.drum([0,.457,0],.62,.016,'#c99c6c','wood')
    m.at([-.19,.47,.08],.18,()=>{
      m.box([0,.025,0],[.32,.045,.24],'#454c48')
      m.box([0,.054,0],[.28,.018,.22],'#e6d9c2')
    })
    plant(m,[.20,.465,-.06],.29,8,'#989372')
    m.drum([-.18,.495,-.17],.068,.064,'#ebe1ce')
    m.drum([-.18,.530,-.17],.048,.005,'#5b443b')
  })
}

export function hubFurniture(m: Model, template: LoungeTemplate, room: RoomDefinition) {
  // Textile inset and nested piping create a soft boundary around the lounge.
  m.box([-.06,.014,.38],[4.50,.027,3.06],'#937e64','fabric',.015)
  m.box([-.06,.031,.38],[4.43,.011,2.99],'#c7b69a','fabric')
  m.box([-.06,.040,.38],[4.36,.009,2.92],'#ac987a','fabric')
  for (const seat of template.seating) sofaSegment(m,seat.x,seat.z,seat.yaw)
  coffeeTable(m)
  for(const {x,z,color:c} of hubOttomans){
    m.drum([x,.09,z],.23,.13,brass,'metal')
    m.drum([x,.23,z],.31,.27,c,'fabric',.30)
    m.drum([x,.376,z],.298,.032,c,'fabric')
  }
  for (const item of template.plants) {
    const [x,,z]=item.at
    if(plantFitsHub(room,x,z)) plant(m,item.at,item.size,item.seed)
  }
  // A shaded reading light and side table anchor the back of the seating group.
  m.at([-1.51,0,-2.20],0,()=>{
    m.drum([0,.035,0],.27,.07,iron,'metal')
    m.rod([0,.06,0],[0,1.32,0],.027,brass)
    m.drum([0,1.38,0],.205,.36,'#ead6aa','fabric',.29)
    m.drum([0,1.202,0],.278,.016,'#ffe7a4','light')
  })
  m.at([1.56,0,-2.26],-.12,()=>{
    m.drum([0,.26,0],.13,.48,'#694b39','wood')
    m.drum([0,.51,0],.34,.065,'#a67d57','wood')
    m.box([.03,.57,0],[.33,.061,.24],'#576553','fabric',.01)
    m.box([-.01,.624,0],[.29,.037,.21],'#c59969','fabric',.008,[0,.16,0])
  })
}

export function screenFrame(m: Model, p: Vec3, w: number, h: number) {
  m.box(p,[w,h,.074],'#202927','metal',.036)
  m.box([p[0],p[1],p[2]+.038],[w-.065,h-.063,.012],'#152426')
}

function serverRack(m: Model, x: number, z: number) {
  m.at([x,0,z],0,()=>{
    m.box([0,.71,0],[.66,1.42,.57],'#515b62','metal',.044)
    m.box([0,.71,.30],[.58,1.32,.05],'#1a262d','metal',.017)
    for(let u=0;u<7;u++){
      const y=.19+u*.17
      m.box([0,y,.337],[.51,.14,.03],u%2?'#36434c':'#42505b','metal')
      for(let n=0;n<5;n++) m.box([-.16+n*.046,y,.355],[.019,.06,.007],'#19252c')
      m.box([.179,y,.359],[.049,.021,.011],u%3===0?'#a6d5a2':'#72c7f5','light')
    }
    m.drum([0,1.44,0],.14,.019,'#37464b','metal')
  })
}

export function officeChair(m: Model, seat: Vec3) {
  m.at(seat,0,()=>{
    m.drum([0,.244,0],.054,.32,'#7f8c91','metal')
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5, x=Math.cos(a)*.29, z=Math.sin(a)*.29
      m.rod([0,.13,0],[x,.09,z],.033,iron)
      m.ball([x,.067,z],[.055,.059,.055],iron)
    }
    m.box([0,.431,0],[.57,.099,.50],'#324352','fabric',.06)
    m.box([0,.69,-.20],[.55,.48,.085],'#364859','fabric',.05,[-.10,0,0])
  })
}

export function engineeringFurniture(m: Model, template: DepartmentFurniture, splitBack=false) {
  m.at(template.workstation,0,()=>{
    m.box([0,.80,0],[2.42,.10,.84],oak,'wood',.049)
    m.box([0,.746,0],[2.36,.026,.78],'#5c4638','wood')
    for(const dx of [-.98,.98]){
      m.box([dx,.391,-.02],[.093,.69,.48],'#42525b','metal',.028)
      m.box([dx,.047,0],[.29,.078,.60],'#3b4549','metal',.029)
    }
    m.box([0,.859,-.18],[.67,.025,.21],'#414c59','metal',.012)
    for(let row=0;row<3;row++) for(let key=0;key<12;key++)
      m.box([-.289+key*.052,.878,-.246+row*.062],[.039,.009,.042],'#a8b5be')
    m.ball([.47,.881,-.16],[.055,.035,.084],'#d5dcda')
    m.drum([.94,.898,.19],.069,.096,'#bdd1cd')
    m.drum([.94,.948,.19],.05,.005,'#493d30')
    // The narrow angled workstation display sits beside the actor's sightline.
    m.at([-.82,0,-.05],-.33,()=>{
      m.box([0,.87,0],[.29,.028,.19],'#38444d','metal')
      m.box([0,1.01,0],[.064,.28,.055],'#56636b','metal')
      screenFrame(m,[0,1.25,0],.61,.37)
      for(let k=0;k<4;k++) m.box([-.09+k*.012,1.34-k*.052,.048],[.28-k*.041,.012,.006],k%2?'#81c6bb':'#5e9cb9','light')
    })
  })
  officeChair(m,template.seat)
  serverRack(m,...template.rack)
  for (const item of template.plants) plant(m,item.at,item.size,item.seed,'#9aa39c')
  // Drafting credenza with drawers under the illuminated wall instruments.
  if(splitBack) return
  m.box([-.16,.37,-2.20],[2.96,.67,.52],'#515b60','metal',.024)
  m.box([-.16,.735,-2.20],[3.01,.075,.57],oak,'wood',.017)
  for(let i=0;i<4;i++){
    m.box([-1.27+i*.74,.37,-1.925],[.707,.61,.028],i%2?'#657078':'#606c72','metal')
    m.box([-1.27+i*.74,.584,-1.898],[.22,.026,.032],'#2a3840','metal')
  }
  for(let i=0;i<3;i++) m.box([-.98+i*.093,.955,-2.16],[.069,.36-i*.033,.24],['#c1a27d','#454d53','#a8b5b4'][i],'paint')
  plant(m,[1,.779,-2.17],.32,2)
}
