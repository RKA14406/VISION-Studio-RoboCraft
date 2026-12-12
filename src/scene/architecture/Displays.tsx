import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import type { ActivityFrame, RoomDefinition } from '../../contracts/studio'
import { wallFixtures } from './walls'

function panelCanvas(w:number,h:number) {
  const canvas=document.createElement('canvas')
  canvas.width=w; canvas.height=h
  const ctx=canvas.getContext('2d')!
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return {ctx,texture}
}

function drawBrand(ctx:CanvasRenderingContext2D) {
  const cx=256
  ctx.fillStyle='#fff1d5'
  ctx.beginPath()
  ctx.moveTo(cx-75,16); ctx.lineTo(cx-35,16); ctx.lineTo(cx+4,81)
  ctx.lineTo(cx+42,16);ctx.lineTo(cx+78,16);ctx.lineTo(cx+14,121)
  ctx.lineTo(cx-10,121);ctx.closePath();ctx.fill()
  ctx.textAlign='center'
  ctx.font='bold 77px "Segoe UI", sans-serif'
  ctx.fillText('V I S I O N',cx,214)
}

function drawMonitor(ctx:CanvasRenderingContext2D, telemetry:boolean, t:number) {
  const w=512,h=256
  ctx.fillStyle='#142b37';ctx.fillRect(0,0,w,h)
  ctx.fillStyle='#9ddbf7'
  ctx.font='bold 17px Consolas, monospace'
  ctx.fillText(telemetry?'ASSEMBLY  /  AXON':'ROBOCRAFT  /  LOGIC',20,29)
  ctx.fillStyle='#386074';ctx.fillRect(20,42,470,2)
  if(telemetry){
    ctx.strokeStyle='#24495a';ctx.lineWidth=1
    for(let x=22;x<491;x+=24){ctx.beginPath();ctx.moveTo(x,52);ctx.lineTo(x,226);ctx.stroke()}
    for(let y=58;y<235;y+=22){ctx.beginPath();ctx.moveTo(20,y);ctx.lineTo(490,y);ctx.stroke()}
    const project=(x:number,y:number,z:number)=>[216+(x-z)*46,146-y*42+(x+z)*19]
    ctx.strokeStyle='#81d7ea';ctx.lineWidth=2
    for(const [dx,dy,dz,scale] of [[0,0,0,1.1],[0,1.5,0,.65]]){
      for(let index=0;index<8;index++){
        const corner=[index&1?1:-1,index&2?1:-1,index&4?1:-1]
        for(let axis=0;axis<3;axis++) {
          if(corner[axis]===1) continue
          const end=[...corner];end[axis]=1
          const a=project(dx+corner[0]*scale,dy+corner[1]*scale,dz+corner[2]*scale)
          const b=project(dx+end[0]*scale,dy+end[1]*scale,dz+end[2]*scale)
          ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()
        }
      }
    }
    for(let i=0;i<7;i++){ctx.fillStyle=i%2?'#648b94':'#74bbc3';ctx.fillRect(378,65+i*23,34+((i*11)%52),4)}
    ctx.fillStyle='#78d3de';ctx.fillRect(31,65+(t*18)%151,6,10)
  }else{
    for(let i=0;i<13;i++){
      const y=58+i*14, indent=(i%4)*12
      ctx.fillStyle='#527283';ctx.fillRect(20,y,12,3)
      ctx.fillStyle=i%4===0?'#ceac86':'#73b8c9'
      ctx.fillRect(46+indent,y,37+(i*31)%90,4)
      ctx.fillStyle='#648294';ctx.fillRect(187+indent,y,22+(i*23)%58,4)
    }
    ctx.fillStyle='#1b3a49';ctx.fillRect(330,56,160,175)
    ctx.strokeStyle='#82d4c4';ctx.lineWidth=3;ctx.beginPath()
    for(let i=0;i<144;i++){const y=151+Math.sin(i*.084+t)*17+Math.sin(i*.23+t*.6)*7;i?ctx.lineTo(337+i,y):ctx.moveTo(337+i,y)}ctx.stroke()
    ctx.fillStyle='#82c4d5';ctx.fillRect(342,202,79,5)
  }
}

function drawDepartmentPanel(ctx:CanvasRenderingContext2D,kind:string,title:string,accent:string,index:number) {
  ctx.fillStyle='#252c30';ctx.fillRect(0,0,512,256)
  ctx.fillStyle='#ebeee6';ctx.font='bold 19px "Segoe UI"';ctx.fillText(title,22,31)
  ctx.fillStyle=accent;ctx.fillRect(22,43,467,2)
  const line = (points:readonly (readonly [number,number])[],color:string,width=4) => {
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath()
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
    ctx.stroke()
  }
  const rectangle = (x:number,y:number,w:number,h:number,color:string) => {
    ctx.fillStyle=color;ctx.fillRect(x,y,w,h)
  }
  if(kind==='marketing' && !index){
    for(let column=0;column<3;column++){
      const x=23+column*157
      rectangle(x,61,146,149,'#41434c')
      rectangle(x+6,67,134,88,column%2?'#713d57':'#4c3350')
      ctx.globalAlpha=.8
      rectangle(x+15,84,70-column*6,28,accent)
      rectangle(x+15,117,100-column*11,5,'#eac6d2')
      ctx.globalAlpha=1
      rectangle(x+11,174,109-column*9,7,'#ccd0cc')
      rectangle(x+11,190,72-column*8,4,'#a0a4a3')
    }
    return
  }
  if(kind==='finance' && index){
    for(let row=0;row<5;row++)rectangle(24,70+row*34,464,1,'#51554a')
    const values=[177,161,173,124,136,103,77]
    line(values.map((y,i)=>[43+i*69,y] as const),accent,6)
    line(values.map((y,i)=>[43+i*69,y+34-i*2] as const),'#93afaa',3)
    return
  }
  if(kind==='support' && index){
    const response=[145,135,152,121,105,164,120,151,145,132,153,115,99,156,119,146]
    line(response.map((y,i)=>[27+i*30,y] as const),accent,5)
    for(let i=0;i<3;i++)rectangle(29+i*153,196,124,19,i===0?accent:'#4f665c')
    return
  }
  if(kind==='custom'){
    for(let i=0;i<6;i++){
      const x=25+(i%3)*157,y=61+Math.floor(i/3)*88
      rectangle(x,y,139,73,index&&i%2?'#414942':'#39474a')
      rectangle(x+9,y+12,47+i*6,5,i%2?'#b0bbb6':accent)
      rectangle(x+9,y+28,92-i*5,4,'#889896')
      rectangle(x+9,y+42,66+i*5,4,'#889896')
    }
    return
  }
  for(let row=0;row<5;row++){
    const y=65+row*32
    rectangle(22,y,466,24,'#364147')
    if(kind==='marketing'){
      for(let column=0;column<6;column++)rectangle(30+column*75,y+4,63,15,(row+column)%3===0?accent:'#596065')
    }else if(kind==='strategy'){
      if(index)rectangle(42+row*50,y+5,150-row*15,13,accent)
      else rectangle(41+row*78,210-row*30,44,18+row*30,accent)
    }else{
      if(kind==='support'){
        ctx.fillStyle=accent;ctx.beginPath();ctx.arc(44,y+12,7,0,Math.PI*2);ctx.fill()
        line([[434,y+13],[441,y+18],[454,y+5]],accent,3)
      }else{
        rectangle(323,y+7,31+9*(row%3),8,accent)
        rectangle(424,y+7,29+9*(row%4),8,accent)
      }
      rectangle(74,y+9,84+row*17,4,'#a6adab')
    }
  }
}
export function Displays({room, readActivity}:{room:RoomDefinition; readActivity:()=>ActivityFrame}) {
  const isHub=room.template.kind==='lounge'
  const isEngineering=room.template.kind==='engineering'
  const {left,right,screenY,screenHeight,signX,signY,signWidth}=wallFixtures(room)
  const backZ=-room.size[1]/2+.1
  const panels=useMemo(()=>{
    if(isHub){
      const main=panelCanvas(512,256)
      drawBrand(main.ctx)
      return [main]
    }
    const instruments=[panelCanvas(512,256),panelCanvas(512,256),panelCanvas(512,64)]
    if(isEngineering) {
      drawMonitor(instruments[0].ctx,false,0)
      drawMonitor(instruments[1].ctx,true,0)
    } else {
      const titles = {
        strategy:['MARKET OUTLOOK','QUARTERLY ROADMAP'],
        marketing:['CAMPAIGN STUDIO','LAUNCH CALENDAR'],
        support:['SERVICE QUEUE','CUSTOMER HEALTH'],
        finance:['GENERAL LEDGER','CASH FORECAST'],
        custom:['WORKSPACE NOTES','REFERENCE BOARD'],
      }
      const kind = room.template.kind
      if(kind==='lounge'||kind==='engineering') return instruments
      instruments.slice(0,2).forEach(({ctx},i)=>drawDepartmentPanel(ctx,kind,titles[kind][i],room.accent,i))
    }
    const label=instruments[2].ctx
    label.fillStyle='#f2f3ed';label.textAlign='center';label.font='bold 44px "Segoe UI", sans-serif'
    label.fillText(room.name.toUpperCase(),256,47,482)
    return instruments
  },[isHub,isEngineering,room.template.kind,room.name,room.accent])
  const last=useRef(-1)
  useFrame(()=>{
    const {running,elapsedSeconds:time} = readActivity()
    if(!isEngineering || !running || (time>=last.current && time-last.current<.24)) return
    last.current=time
    for(let i=0;i<2;i++) {
      drawMonitor(panels[i].ctx,i===1,time)
      panels[i].texture.needsUpdate=true
    }
  })
  useEffect(()=>()=>panels.forEach(panel=>panel.texture.dispose()),[panels])
  const sign=(idx:number,x:number,y:number,z:number,w:number,h:number,transparent=false)=>(
    <mesh position={[x,y,z]}>
      <planeGeometry args={[w,h]}/>
      <meshBasicMaterial map={panels[idx].texture} transparent={transparent} alphaTest={transparent?.15:0} toneMapped={false} />
    </mesh>
  )
  return isHub ? sign(0,0,1.44,backZ+.26,2.38,1.19,true) : <>
    {sign(0,left,screenY,backZ+.28,1.59,screenHeight-.10)}
    {sign(1,right,screenY,backZ+.28,1.35,screenHeight-.10)}
    {sign(2,signX,signY,backZ+.246,signWidth-.13,.28,true)}
  </>
}
