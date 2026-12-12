import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group, MathUtils, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { ActivityFrame } from '../../contracts/studio'

// Shared shapes stay in memory for the studio lifetime. A robot owns only its joints.
const shellShape = new RoundedBoxGeometry(1, 1, 1, 3, 0.34)
const plateShape = new RoundedBoxGeometry(1, 1, 1, 3, 0.20)
const softShape = new SphereGeometry(0.5, 20, 16)
const ceramic = new MeshStandardMaterial({ color: '#f8f4e9', metalness: 0.09, roughness: 0.33 })
const metal = new MeshStandardMaterial({ color: '#8795a4', metalness: 0.62, roughness: 0.3 })
const joint = new MeshStandardMaterial({ color: '#283442', metalness: 0.42, roughness: 0.36 })
const visor = new MeshStandardMaterial({ color: '#071426', metalness: 0.32, roughness: 0.19 })
const diode = new MeshStandardMaterial({
  color: '#bcf5ff', emissive: '#4fd6ff', emissiveIntensity: 1.65, roughness: 0.35,
})

type Triplet = [number, number, number]

function Part({ at, size, material = ceramic, shape = shellShape, turn }: {
  at: Triplet
  size: Triplet
  material?: MeshStandardMaterial
  shape?: typeof shellShape | typeof softShape
  turn?: Triplet
}) {
  return <mesh receiveShadow position={at} scale={size} rotation={turn}
    geometry={shape} material={material} />
}

function Hand({ side }: { side: number }) {
  return <>
    <Part at={[0, 0.016, 0.14]} size={[0.142, 0.14, 0.35]} turn={[-0.10, -side * 0.23, 0]} />
    <Part at={[-side * 0.044, 0.035, 0.30]} size={[0.105, 0.10, 0.10]} material={joint} shape={softShape} />
    <Part at={[-side * 0.055, 0.04, 0.365]} size={[0.164, 0.089, 0.13]} />
    {[-1, 0, 1].map((finger) =>
      <Part key={finger} at={[-side * 0.055 + finger * 0.047, 0.034, 0.435]}
        size={[0.038, 0.048, 0.096]} material={metal} />)}
  </>
}

const upright = new Vector3(0,1,0)
const beam = new Vector3()
type LegParts = {upper:Mesh|null;lower:Mesh|null;hinge:Mesh|null;foot:Mesh|null}
function legLink(mesh:Mesh,a:Vector3,b:Vector3,width:number) {
  beam.subVectors(b,a)
  mesh.position.copy(a).lerp(b,.5)
  mesh.scale.set(width,beam.length()+.045,width)
  mesh.quaternion.setFromUnitVectors(upright,beam.normalize())
}

/** Intersect two circles in the sagittal plane. The forward solution puts the knee in front. */
function solveKnee(knee:Vector3,hip:Vector3,ankle:Vector3,upperLength:number,lowerLength:number) {
  const dy=ankle.y-hip.y, dz=ankle.z-hip.z
  const span=Math.hypot(dy,dz)
  const along=(upperLength**2-lowerLength**2+span**2)/(2*span)
  const bend=Math.sqrt(Math.max(0,upperLength**2-along**2))
  knee.set(hip.x,hip.y+(along*dy+bend*dz)/span,hip.z+(along*dz-bend*dy)/span)
}

/** Joint motion is driven by the sampled activity and traveled distance. */
export function Robot({ readActivity, accent }: { readActivity: () => ActivityFrame; accent: string }) {
  const accentMaterial = useMemo(() => new MeshStandardMaterial({ color: accent, metalness: .34, roughness: .3 }), [accent])
  const eyeMaterial = useMemo(() => diode.clone(), [])
  const upperBody=useRef<Group>(null), head=useRef<Group>(null), eyes=useRef<Group>(null), hips=useRef<Group>(null)
  const left=useRef<Group>(null), right=useRef<Group>(null)
  const legs=useRef<LegParts[]>([0,1].map(()=>({upper:null,lower:null,hinge:null,foot:null})))
  const sit=useRef(1), pace=useRef(0), initialized=useRef(false)
  const reduced=useRef(false)
  const [hip,knee,ankle]=useMemo(()=>[new Vector3(),new Vector3(),new Vector3()],[])
  useEffect(()=>()=>accentMaterial.dispose(),[accentMaterial])
  useEffect(()=>()=>eyeMaterial.dispose(),[eyeMaterial])
  useEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)')
    const update=()=>{reduced.current=media.matches}
    update();media.addEventListener('change',update)
    return ()=>media.removeEventListener('change',update)
  },[])

  useFrame((_,dt)=>{
    if(!head.current||!eyes.current||!upperBody.current||!hips.current||!left.current||!right.current)return
    const frame=readActivity()
    if(!frame.running && initialized.current)return
    if(!initialized.current) {
      sit.current=frame.seated?1:0
      pace.current=(frame.speed??0)>.03?1:0
      initialized.current=true
    }
    const motion=frame.animation??'work'
    const time=frame.elapsedSeconds
    const delta=MathUtils.clamp(dt,0,.07)
    const micro=reduced.current?.25:1
    const exchange=(frame.exchange??0)*micro
    sit.current=MathUtils.damp(sit.current,frame.seated?1:0,11,delta)
    pace.current=MathUtils.damp(pace.current,(frame.speed??0)>.03?1:0,13,delta)
    const seated=sit.current, walking=pace.current
    const stride=frame.stride??0
    const stepLength=.43
    const wave=Math.cos(stride/stepLength*Math.PI)
    const rise=(1-seated)*.12+seated*(frame.seatOffset??0)
    const bob=Math.sin(time*2.5)*.009*micro + Math.abs(wave)*.024*walking
    upperBody.current.position.y=rise+bob
    upperBody.current.rotation.z=wave*.029*walking
    hips.current.position.y=rise+bob*.4
    const headYaw=motion==='think'?-.28:motion==='talk'?Math.sin(time*2.2)*.16:motion==='blocked'?Math.sin(time*7)*.13:Math.sin(time*1.1)*.061
    head.current.rotation.y=MathUtils.damp(head.current.rotation.y,headYaw*micro,7,delta)
    head.current.rotation.x=MathUtils.damp(head.current.rotation.x,
      motion==='rest'?.19:motion==='work'?.085:motion==='success'?-.16:motion==='blocked'?.15:motion==='talk'?.22*exchange:0,7,delta)
    head.current.rotation.z=MathUtils.damp(head.current.rotation.z,motion==='think'?.09:0,6,delta)
    const blinkPhase=(time+2.8)%4.9
    const blink=blinkPhase<.17?Math.sin(Math.PI*blinkPhase/.17)**2:0
    eyes.current.scale.y=(motion==='rest'?.38:motion==='success'?.68:1)*(1-blink*.92)
    const neutral=motion==='blocked'?'#ff946a':motion==='success'?'#b3ef91':motion==='rest'?'#c4beff':'#bcf5ff'
    if(eyeMaterial.userData.tone!==neutral){
      eyeMaterial.userData.tone=neutral
      eyeMaterial.color.set(neutral);eyeMaterial.emissive.set(neutral)
    }

    for(let i=0;i<2;i++){
      const side=i===0?-1:1
      const arm=i===0?left.current:right.current
      let pitch=1.19+side*.31*wave*walking
      if(motion==='work'||(motion==='success'&&seated>.6))pitch=(.024+Math.sin(time*12+i*1.7)*.085*micro)*seated+pitch*(1-seated)
      if(motion==='think'&&i===1)pitch=-.46+Math.sin(time*2)*.11*micro
      if(motion==='talk')pitch=.87+Math.sin(time*3.3+i*2)*.18*micro-(i===1?.32*exchange:0)
      if(motion==='success'&&i===1&&seated<.6)pitch=.10+Math.sin(time*6)*.17*micro
      if(motion==='rest')pitch=.82
      arm.rotation.x=MathUtils.damp(arm.rotation.x,pitch,12,delta)
      arm.rotation.y=MathUtils.damp(arm.rotation.y,motion==='think'&&i===1?-.46:motion==='talk'?-side*.2:0,9,delta)
      const {upper,lower,hinge,foot}=legs.current[i]
      if(!upper||!lower||!hinge||!foot)continue

      // The planted portion sweeps back by the same distance the root advances.
      const cycle=(stride/(stepLength*2)+i*.5)%1
      const planted=cycle<.60
      const swing=(cycle-.60)/.40
      const reach=stepLength*1.2
      const footZ=planted?reach/2-reach*cycle/.60:-reach/2+reach*swing*swing*(3-2*swing)
      const lift=planted?0:Math.sin(Math.PI*swing)*.115
      hip.set(side*.13,.533+rise+bob*.4,.045)
      ankle.set(hip.x,MathUtils.lerp(.053+lift*walking,.25+(frame.seatOffset??0),seated),
        MathUtils.lerp(footZ*walking,.27,seated))
      // The links retract for the compact desk seat and keep their lengths through each stride.
      solveKnee(knee,hip,ankle,MathUtils.lerp(.327,.245,seated),MathUtils.lerp(.362,.250,seated))
      legLink(upper,hip,knee,.155);legLink(lower,knee,ankle,.142)
      hinge.position.copy(knee)
      foot.position.copy(ankle);foot.position.z+=.064
      foot.rotation.x=planted?0:Math.sin(swing*Math.PI*2)*.24*walking
    }
  })

  return <group name="VISION robot" dispose={null}>
    <group ref={hips}><Part at={[0,.558,.01]} size={[.40,.165,.30]} material={joint}/></group>
    {[-1,1].map((side,i)=><group key={side}>
      <mesh ref={value=>{legs.current[i].upper=value}} geometry={shellShape} material={ceramic} receiveShadow position={[side*.126,.548,.136]} scale={[.17,.16,.26]}/>
      <mesh ref={value=>{legs.current[i].hinge=value}} geometry={softShape} material={joint} position={[side*.13,.485,.23]} scale={[.14,.14,.14]}/>
      <mesh ref={value=>{legs.current[i].lower=value}} geometry={shellShape} material={ceramic} receiveShadow position={[side*.13,.368,.231]} scale={[.143,.22,.138]}/>
      <mesh ref={value=>{legs.current[i].foot=value}} geometry={plateShape} material={joint} position={[side*.13,.251,.28]} scale={[.175,.104,.239]}/>
    </group>)}
    <group ref={upperBody}>
      <Part at={[0, 0.817, 0.008]} size={[0.492, 0.438, 0.350]} />
      <Part at={[0, 0.845, 0.18]} size={[0.204, 0.138, 0.028]} shape={plateShape} material={metal} />
      <Part at={[0, 0.851, 0.196]} size={[0.119, 0.020, 0.010]} shape={plateShape} material={diode} />
      <Part at={[0, 1.047, 0]} size={[0.19, 0.12, 0.183]} material={joint} />
      {[-1, 1].map(side => <group key={side}>
        <Part at={[side * 0.253, 0.943, 0.026]} size={[0.167, 0.165, 0.17]} shape={softShape} material={accentMaterial} />
        <Part at={[side * 0.277, 0.877, 0.088]} size={[0.143, 0.201, 0.145]} turn={[-0.62, 0, side * 0.12]} />
        <Part at={[side * 0.285, 0.839, 0.16]} size={[0.121, 0.122, 0.12]} shape={softShape} material={joint} />
        <group ref={side < 0 ? left : right} position={[side * 0.285, 0.839, 0.16]}>
          <Hand side={side} />
        </group>
      </group>)}
      <group ref={head} position={[0, 1.34, 0]}>
        <Part at={[0, 0, 0]} size={[0.794, 0.565, 0.558]} />
        <Part at={[0, -0.008, 0.238]} size={[0.698, 0.412, 0.135]} material={metal} />
        <Part at={[0, -0.007, 0.258]} size={[0.673, 0.384, 0.133]} material={visor} />
        <group ref={eyes} position={[0, 0.009, 0.324]}>
          {[-1, 1].map(side => <Part key={side} at={[side * 0.133, 0, 0]}
            size={[0.067, 0.115, 0.020]} material={eyeMaterial} />)}
        </group>
        <Part at={[0, -0.09, 0.326]} size={[0.062, 0.015, 0.009]} material={accentMaterial} />
        {[-1, 1].map(side => <group key={side}>
          <Part at={[side * 0.387, -0.02, -0.01]} size={[0.120, 0.22, 0.227]} material={joint} shape={softShape} />
          <Part at={[side * 0.426, -0.02, -0.01]} size={[0.084, 0.176, 0.183]} material={accentMaterial} shape={softShape} />
        </group>)}
        <Part at={[-0.22, 0.282, -0.103]} size={[0.038, 0.131, 0.038]} material={metal} turn={[0, 0, 0.18]} />
        <Part at={[-0.23, 0.348, -0.103]} size={[0.063, 0.057, 0.062]} material={diode} shape={softShape} />
      </group>
    </group>
  </group>
}
