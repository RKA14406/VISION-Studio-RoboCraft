import type { RoomDefinition } from '../../contracts/studio'
import { officeChair, plant, type DepartmentFurniture } from './furniture'
import { Model } from './model'

function guestChair(m:Model, x:number, z:number, yaw:number, color:string) {
  m.at([x,0,z],yaw,()=>{
    for(const dx of [-.19,.19]) for(const dz of [-.16,.16]){
      m.rod([dx,.43,dz],[dx*1.22,.028,dz*1.28],.029,'#7e6851')
    }
    m.box([0,.43,0],[.51,.13,.48],color,'fabric',.06)
    m.box([0,.65,-.19],[.52,.40,.12],color,'fabric',.06,[-.12,0,0])
  })
}

function planningTable(m:Model, template:DepartmentFurniture, accent:string) {
  m.at(template.workstation,0,()=>{
    m.box([0,.79,0],[2.38,.12,1.04],'#8c694f','wood',.057)
    for(const x of [-.74,.74]){
      m.drum([x,.38,0],.115,.72,'#685344','wood')
      m.drum([x,.063,0],.31,.09,'#9b8157','metal')
    }
    m.box([-.18,.859,.15],[.98,.011,.61],'#e8dac1')
    m.box([-.18,.867,.15],[.81,.007,.49],'#9bb0a0')
    const route=[[-.50,.18],[-.36,.10],[-.17,.15],[.04,.30]]
    route.forEach(([x,z],i)=>{
      m.drum([x,.904,z],.045,.07,i%2?'#a46d4d':accent)
      if(i>0) m.rod([route[i-1][0],.88,route[i-1][1]],[x,.88,z],.012,'#e4d593')
    })
    deskControls(m,'#47444d')
    m.box([.52,.866,.20],[.38,.024,.29],'#493e47','fabric',.009,[0,.13,0])
    m.drum([.64,.909,-.18],.08,.12,'#cabbc7')
    m.drum([.64,.972,-.18],.063,.008,'#4e453c')
  })
  officeChair(m,template.seat)
  const [x,,z]=template.workstation
  guestChair(m,x-1.42,z,Math.PI*.5,'#9890a3')
  guestChair(m,x+1.42,z,-Math.PI*.5,'#9890a3')
  m.at([1.97,0,-1.96],0,()=>{
    m.box([0,.55,0],[.79,1.04,.36],'#86694f','wood',.024)
    for(let row=0;row<2;row++){
      m.box([0,.35+row*.47,.19],[.70,.36,.03],'#4c463e')
      for(let i=0;i<5;i++) m.box([-.23+i*.09,.30+row*.47,.226],[.069,.25+(i%3)*.03,.12],
        ['#89928a','#bf9a74','#c6bba9','#776579','#657483'][i],'fabric')
    }
  })
}

export function strategyFurniture(m:Model, room: RoomDefinition, template: DepartmentFurniture) {
  planningTable(m,template,room.accent)
  for (const item of template.plants) plant(m,item.at,item.size,item.seed,'#b2a69b')
}

function deskControls(m:Model, wood:string) {
  m.box([0,.863,-.19],[.65,.028,.20],'#303c43','metal',.011)
  for(let row=0;row<3;row++)for(let i=0;i<11;i++)
    m.box([-.28+i*.056,.88,-.248+row*.057],[.039,.011,.037],row===2?'#b3ada2':'#a6b0b2')
  m.box([-.68,1.02,.11],[.05,.32,.05],'#3a464a','metal')
  m.box([-.68,1.18,.11],[.67,.34,.07],wood,'metal',.027)
  m.box([-.68,1.18,.155],[.59,.26,.01],'#1b2225')
  for(let i=0;i<4;i++) m.box([-.70,1.25-i*.05,.162],[.37-i*.058,.012,.003],'#a2d1d0','light')
}

function cabinet(m:Model, x:number, z:number, color:string, drawers:number) {
  m.at([x,0,z],0,()=>{
    m.box([0,.49,0],[.92,.91,.55],color,'wood',.033)
    for(let i=0;i<drawers;i++){
      const h=.79/drawers, y=.16+(i+.5)*h
      m.box([0,y,.282],[.81,h-.027,.025],color,'wood',.01)
      m.box([0,y,.312],[.24,.021,.027],'#bda983','metal',.007)
    }
  })
}

export function specializedFurniture(m:Model, room:RoomDefinition, template:DepartmentFurniture) {
  const style=template.kind
  const accent=room.accent
  const walnut='#936847'
  const graphite='#3e4546'
  m.at(template.workstation,0,()=>{
    if(style==='support'){
      m.drum([0,.389,.185],.39,.72,'#515c56','metal')
      m.box([0,.79,0],[2.68,.12,.96],'#b99471','wood',.058)
      m.box([.76,.40,.27],[1.03,.67,.19],'#59766a','fabric',.08)
      m.box([.84,.88,.13],[.34,.07,.29],'#424b46','metal',.027)
      for(const x of [.72,.94]) m.ball([x,1.025,.12],[.072,.09,.067],graphite,'metal')
      m.rod([.72,1.095,.12],[.94,1.095,.12],.025,graphite)
    } else if(style==='finance'){
      m.box([0,.79,0],[2.56,.12,1.01],walnut,'wood',.037)
      m.box([.85,.41,.04],[.69,.72,.84],'#705842','wood',.027)
      for(let i=0;i<3;i++)m.box([.85,.22+i*.19,.477],[.35,.028,.037],'#cab084','metal',.005)
      for(let i=0;i<3;i++)m.box([.67,.87+i*.02,.19],[.4,.024,.3],['#ece4cd','#a49773','#cfd1c3'][i])
    } else {
      m.box([0,.79,0],[2.38,.12,.91],style==='marketing'?'#a98169':'#ba9a73','wood',.049)
      for(const x of [-.93,.93])for(const z of [-.26,.29])m.rod([x,.75,z],[x*1.12,.023,z*1.15],.044,graphite)
      for(let i=0;i<3;i++)m.box([.59+i*.10,.867,.19],[.24,.016,.33],i===2?accent:'#ddd1bb','paint',.005,[0,i*.12,0])
    }
    deskControls(m,graphite)
  })
  officeChair(m,template.seat)
  const [x,z]=template.rack
  if(style==='marketing'){
    m.at([x,0,z],-.31,()=>{
      m.box([0,.71,0],[.91,.10,.71],walnut,'wood',.038)
      for(const n of [-1,1])m.rod([n*.32,.69,0],[n*.40,.028,.15],.04,graphite)
      m.box([0,.99,0],[.69,.52,.07],'#ead6c7','fabric',.046)
      for(let i=0;i<6;i++)m.box([-.23+(i%3)*.22,.90+Math.floor(i/3)*.20,.048],[.155,.135,.012],[accent,'#443746','#da936a','#80979f','#69687b','#b37383'][i])
      m.rod([.42,.73,.06],[.42,1.42,.06],.025,graphite)
      m.box([.41,1.43,.14],[.28,.16,.12],'#f9dabe','light',.022)
    })
  }else if(style==='custom'){
    m.at([-1.57,0,-1.15],.27,()=>{
      m.box([0,.24,0],[1.4,.32,.61],'#576760','fabric',.12)
      m.box([0,.49,-.25],[1.36,.47,.20],'#6f8376','fabric',.07)
      m.box([-.39,.48,.03],[.34,.27,.14],accent,'fabric',.06)
    })
    cabinet(m,x,z,'#a48764',2)
  }else{
    cabinet(m,x,z,style==='finance'?'#907951':'#5a7669',style==='finance'?4:2)
    m.at([-1.87,0,-.66],0,()=>{
      m.box([0,.63,0],[.72,1.2,.34],'#6c6357','wood',.032)
      for(let i=0;i<7;i++)m.box([-.26+i*.083,.67,.204],[.066,.46+(i%2)*.12,.15],i%2?accent:'#c0b494','fabric')
    })
  }
  for(const entry of template.plants)plant(m,entry.at,entry.size,entry.seed,'#b9afa2')
}

// Shared furnishings stay on the perimeter. Seats and equipment belong to
// individual stations so an unstaffed office never acquires a phantom desk.
export function workforceFurniture(m:Model,room:RoomDefinition) {
  const [w,d]=room.size
  const back=-d/2
  const trim=room.accent
  const style=room.template.kind
  const oak=style==='finance'?'#775740':style==='strategy'?'#845f4e':'#967456'
  const clear=(x:number,z:number,rx:number,rz:number)=>
    !room.stations?.some(({seat,workstation})=>
      Math.abs(x-seat[0])<rx+.54&&Math.abs(z-seat[2])<rz+.55||
      Math.abs(x-workstation[0])<rx+.96&&Math.abs(z-workstation[2])<rz+.44)
  const cutaway=room.center[2]>0
  if(!cutaway&&clear(0,back+.60,1.50,.34)){
    m.at([0,0,back+.60],0,()=>{
      m.box([0,.32,0],[2.88,.59,.52],'#47535d','metal',.032)
      m.box([0,.64,0],[2.94,.068,.57],oak,'wood',.014)
      for(let i=0;i<4;i++){
        m.box([-1.06+.71*i,.33,.28],[.678,.5,.046],i%2?'#52616a':'#5d6970','paint',.01)
        m.box([-1.06+.71*i,.49,.31],[.22,.025,.025],'#c9b492','metal')
      }
      for(let i=0;i<6;i++)m.box([-.98+i*.082,.792,0],[.066,.28+i%3*.043,.24],[trim,'#e6cfa4','#36444d'][i%3],'fabric')
      plant(m,[1,.674,0],.31,7)
    })
  }
  for(const side of [-1,1]){
    const x=side*(w/2-.66)
    if(clear(x,back+.84,.33,.47)){
      if(side===1&&!cutaway){
        cabinet(m,x,back+.75,oak,3)
        plant(m,[x,.96,back+.75],.37,11)
      }else plant(m,[x,0,back+.84],.73,side+6)
    }
    if(!room.openings.some(p=>p.edge==='south')&&clear(x,d/2-.61,.4,.45))
      plant(m,[x,0,d/2-.61],side===1?.54:.40,side+11,'#949e95')
  }
}
