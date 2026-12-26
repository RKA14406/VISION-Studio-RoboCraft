import {useEffect, useMemo} from 'react'
import {AdditiveBlending, CanvasTexture, Color, InstancedMesh, MeshBasicMaterial, NormalBlending, Object3D, PlaneGeometry, Shape, Path, ShapeGeometry, SRGBColorSpace} from 'three'
import type { RoomDefinition } from '../../contracts/studio'
import { wallFixtures, wallSpans } from './walls'

type Patch = [x:number,y:number,z:number,width:number,height:number,color:string,faceWall?:boolean]
function makeGradient() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const falloff = ctx.createRadialGradient(64,64,0,64,64,64)
  falloff.addColorStop(0,'rgba(255,255,255,0.96)')
  falloff.addColorStop(.35,'rgba(255,255,255,0.57)')
  falloff.addColorStop(.75,'rgba(255,255,255,0.12)')
  falloff.addColorStop(1,'rgba(255,255,255,0)')
  ctx.fillStyle = falloff
  ctx.fillRect(0,0,128,128)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

function makePatches(items:Patch[], map:CanvasTexture, luminous:boolean) {
  const mat = new MeshBasicMaterial({map,transparent:true,depthWrite:false,
    blending:luminous ? AdditiveBlending : NormalBlending,opacity:luminous?.64:.44,toneMapped:false})
  const mesh = new InstancedMesh(new PlaneGeometry(),mat,items.length)
  const pose = new Object3D()
  items.forEach(([x,y,z,w,h,c,wall],i)=>{
    pose.position.set(x,y,z)
    pose.rotation.set(wall?0:-Math.PI/2,0,0)
    pose.scale.set(w,h,1); pose.updateMatrix()
    mesh.setMatrixAt(i,pose.matrix); mesh.setColorAt(i,new Color(c))
  })
  mesh.renderOrder = luminous ? 2 : 1
  mesh.raycast = () => {}
  return mesh
}

function roundedPath(target: Path, width:number, height:number, radius:number) {
  const x=width/2, y=height/2, r=radius
  target.moveTo(-x+r,-y)
  target.lineTo(x-r,-y); target.quadraticCurveTo(x,-y,x,-y+r)
  target.lineTo(x,y-r); target.quadraticCurveTo(x,y,x-r,y)
  target.lineTo(-x+r,y); target.quadraticCurveTo(-x,y,-x,y-r)
  target.lineTo(-x,-y+r); target.quadraticCurveTo(-x,-y,-x+r,-y)
}
function LoungeInlay() {
  const geometry = useMemo(()=>{
    const shape=new Shape(), cutout=new Path()
    roundedPath(shape,4.84,3.38,.25)
    roundedPath(cutout,4.79,3.33,.225)
    shape.holes.push(cutout)
    return new ShapeGeometry(shape,10)
  },[])
  useEffect(()=>()=>geometry.dispose(),[geometry])
  return <mesh geometry={geometry} position={[-.06,.005,.38]} rotation-x={-Math.PI/2}>
    <meshBasicMaterial color="#ffd496" toneMapped={false}/>
  </mesh>
}

export function LightDetails({room}:{room:RoomDefinition}) {
  const details = useMemo(()=>{
    const map = makeGradient()
    const [width,depth] = room.size
    const hub = room.template.kind==='lounge'
    const wallZ = -depth/2+.1
    const contacts:Patch[] = [[0,-.505,0,width*1.25,depth*1.18,'#07080b']]
    const lights:Patch[] = []
    if (hub) {
      contacts.push([-1.44,.047,.28,2.55,1.48,'#442c19'],[1.31,.048,-.14,2.5,1.48,'#442c19'],[-.08,.047,.46,1.42,1.2,'#452f26'])
      for(const x of [-1.73,1.73]) {
        lights.push([x,1.35,wallZ+.31,.9,2.3,'#df8d41',true],[x,.022,-2.02,1.8,1.4,'#d58648'])
      }
      for(const x of [-2.76,2.76]) {
        if(wallSpans(room,'north',x-.10,x+.10).some(([a,b])=>b-a>.19)) lights.push([x,1.56,wallZ+.16,.71,1.7,'#d88c46',true])
      }
    } else {
      if(room.stations){
        for(const {seat,workstation} of room.stations) {
          contacts.push([workstation[0],.003,workstation[2],2.25,1.26,'#37251a'],[seat[0],.004,seat[2],1.1,1.2,'#30261d'])
        }
      }else contacts.push([0,.003,.95,3.0,1.24,'#37251a'],[0,.004,.18,1.1,1.2,'#30261d'],[1.92,.005,-1.87,1.08,1.01,'#212a37'])
      const {left,split,screenY,screenHeight,wallHeight}=wallFixtures(room)
      lights.push([split?left:0,wallHeight-.17,wallZ+.115,split?1.55:width-.42,.48,room.accent,true])
      lights.push([split?left:-.23,screenY+screenHeight/2+.16,wallZ+.215,split?1.55:3.5,.39,room.accent,true])
    }
    const shadow = makePatches(contacts,map,false)
    const light = makePatches(lights,map,true)
    return {map, shadow, light}
  },[room])
  useEffect(()=>()=>{ for(const mesh of [details.shadow,details.light]) {mesh.dispose(); mesh.geometry.dispose(); (mesh.material as MeshBasicMaterial).dispose()} details.map.dispose() },[details])
  return <><primitive object={details.shadow}/><primitive object={details.light}/>{room.template.kind==='lounge' && <LoungeInlay/>}</>
}
