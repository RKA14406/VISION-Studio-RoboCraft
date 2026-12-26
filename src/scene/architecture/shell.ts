import type { RoomDefinition } from '../../contracts/studio'
import { Model, seeded } from './model'
import { screenFrame } from './furniture'
import { wallFixtures, wallSpans } from './walls'

export function buildShell(m: Model, room: RoomDefinition) {
  const [w,d]=room.size
  const hub=room.template.kind==='lounge'
  const trim=room.accent
  const body=hub?'#aa9885':'#87949c'
  const inner=hub?'#ab9b85':'#536573'
  // Floor top is the common elevation used by both rooms and all connectors.
  m.box([0,-.35,0],[w-.10,.28,d-.10],'#383b3e','metal',.07)
  m.box([0,-.203,0],[w-.028,.061,d-.028],trim,'light',.029)
  m.box([0,-.113,0],[w,.14,d],'#5f6161','metal',.058)
  m.box([0,-.059,0],[w-.058,.089,d-.058],hub?'#998975':'#656b6d','stone',.03)
  const rand=seeded(hub?19:28)
  const nx=hub?7:Math.round(w/.7), nz=hub?6:Math.round(d/.53)
  const tw=(w-.16)/nx, td=(d-.15)/nz
  const shades=hub?['#a48f79','#ac9780','#a5927d','#ac9784','#a58f78']:
    ['#ae805e','#ad805a','#b28a67','#a27757','#b78d68']
  for(let j=0;j<nz;j++) {
    const offset=(j%2)*tw/2
    for(let i=-1;i<nx;i++){
      const start=Math.max(0,i*tw+offset), end=Math.min(nx*tw,(i+1)*tw+offset)
      if(end-start<.025) continue
      m.box([-(w-.16)/2+(start+end)/2,-.010,-(d-.15)/2+(j+.5)*td],
        [end-start-.012,.019,td-.012],shades[Math.floor(rand()*shades.length)],hub?'stone':'wood')
    }
  }
  // Brass and anodized rails protect the front lip and expose the module's section.
  const frontZ = d/2 - .014
  m.box([0,-.22,frontZ],[w-.26,.028,.026],trim,'light')
  for(const side of [-1,1]) {
    m.box([side*(w/2-.14),-.17,frontZ],[.11,.26,.055],'#51555b','metal',.018)
    m.ball([side*(w/2-.14),-.13,frontZ+.027],[.02,.02,.01],'#ccc3af','metal')
  }
  const fixtures=wallFixtures(room)
  const wallH=fixtures.wallHeight
  const backZ=-d/2+.1
  for(const [left,right] of wallSpans(room,'north',-w/2,w/2)){
    const x=(left+right)/2, length=right-left
    m.box([x,wallH/2,backZ],[length,wallH,.17],body,'paint',.035)
    m.box([x,wallH/2,backZ+.086],[length,wallH-.09,.028],inner)
    m.box([x,wallH+.018,backZ],[length,.065,.223],hub?'#b99a73':'#627c96','metal',.025)
    m.box([x,wallH+.045,backZ+.026],[length,.028,.134],trim,'light',.01)
    m.box([x,.102,backZ+.115],[length,.20,.064],hub?'#786b5b':'#414e57','metal')
  }

  for(const side of [-1,1]){
    const x=side*(w/2-.10)
    // A full-height return frames the back wall. The descending side walls
    // keep the furniture visible and leave a clear approach to either portal.
    for(const [anchor,span,height] of [
      [-d/2+.57,.98,wallH],[-d/2+1.44,.77,Math.min(1.32,wallH)],[d/2-.96,1.62,.34],
    ]) for(const [left,right] of wallSpans(room,side===1?'east':'west',anchor-span/2,anchor+span/2)){
      const z=(left+right)/2,len=right-left
      m.box([x,height/2,z],[.158,height,len],body,'paint',.020)
      m.box([x,height+.006,z],[.184,.050,len+.014],hub?'#bba787':'#6b8194','metal',.012)
      m.box([x,height+.035,z],[.109,.023,len-.006],trim,'light')
    }
  }

  // The two back-wall finishes give the departments distinct identities.
  if(hub){
    m.box([0,1.30,backZ+.13],[3.86,2.39,.09],'#543e32','wood')
    for(let i=0;i<40;i++){
      m.box([-1.89+i*.097,1.30,backZ+.208],[.069,2.38,.09],
        ['#5e402f','#50392c','#6a4830','#593d2c'][i%4],'wood')
    }
    for(const x of [-1.73,1.73]){
      m.box([x,1.27,backZ+.30],[.09,1.12,.085],'#aa8659','metal',.026)
      m.box([x,1.27,backZ+.348],[.055,1.02,.027],'#ffdf9b','light',.014)
    }
    // Small entry sconces light the concrete outside the timber wall.
    for(const x of [-2.76,2.76]) {
      if(!wallSpans(room,'north',x-.10,x+.10).some(([a,b])=>b-a>.19)) continue
      m.box([x,1.57,backZ+.14],[.19,.35,.13],'#574633','metal',.035)
      m.box([x,1.57,backZ+.213],[.122,.245,.022],'#ffe6b9','light')
    }
  }else{
    const {split, left, right, screenY, screenHeight, signX, signY, signWidth}=fixtures
    if(!split) m.box([-.23,1.61,backZ+.13],[3.66,1.40,.12],'#28333e','metal',.055)
    screenFrame(m,[left,screenY,backZ+.23],1.69,screenHeight)
    screenFrame(m,[right,screenY,backZ+.23],1.45,screenHeight)
    m.box([split?left:-.16,screenY+screenHeight/2+.17,backZ+.20],[split?1.59:3.45,.031,.042],trim,'light')
    m.box([signX,signY,backZ+.13],[signWidth,.235,.10],'#2f3d48','metal',.025)
    for(const x of [-w/2+.55,w/2-.72]){
      for(let i=0;i<4;i++) m.box([x+i*.045,wallH*.56,backZ+.12],[.016,wallH*.76,.02],'#465561','metal')
    }
  }
}
