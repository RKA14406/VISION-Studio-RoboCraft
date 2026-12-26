import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { CanvasTexture, Color, PMREMGenerator, RepeatWrapping, SRGBColorSpace } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

function createGroundMap(workspace:boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = workspace?'#0c1015':'#171c24'
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.lineWidth = 1.0
  ctx.strokeStyle = '#343a43'
  if(workspace) {
    ctx.fillStyle='#495261'
    for(let x=32;x<1024;x+=64)for(let y=32;y<1024;y+=64) {
      ctx.beginPath()
      ctx.arc(x,y,2.8,0,Math.PI*2)
      ctx.fill()
    }
  } else for (let step = 0; step < 1024; step += 128) {
    ctx.beginPath()
    ctx.moveTo(0, step); ctx.lineTo(1024, step)
    ctx.moveTo(step, 0); ctx.lineTo(step, 1024); ctx.stroke()
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(20,20)
  texture.anisotropy = 8
  return texture
}

export function Stage({quality,topology,expanded,radius=0}: {radius?:number;quality:'high'|'balanced';topology:string;expanded:boolean}) {
  const {gl, scene, invalidate} = useThree()
  const workspace=!!gl.domElement.closest('.os-viewport')
  const ground = useMemo(()=>createGroundMap(workspace), [workspace])
  useEffect(() => () => ground.dispose(), [ground])
  useLayoutEffect(() => {
    const generator = new PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const env = generator.fromScene(room, .05)
    scene.environment = env.texture
    scene.environmentIntensity = .26
    scene.background = new Color('#22272b')
    room.dispose()
    generator.dispose()
    return () => { scene.environment = null; env.dispose() }
  }, [gl, scene])
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    invalidate()
  }, [gl, quality, topology, invalidate])
  const extent=radius>12?radius+1:0
  return <>
    <fog attach="fog" args={['#181c24', 29, 58]} />
    <hemisphereLight args={['#e5e5ef', '#6d5b50', .78]} />
    <directionalLight key={quality+extent} position={extent?[-extent,extent*1.65,extent]:[-6,10,6]} intensity={1.75} color="#ffe8ce" castShadow
      shadow-mapSize-width={quality === 'high' ? 2048 : 1024} shadow-mapSize-height={quality === 'high' ? 2048 : 1024}
      shadow-camera-left={extent?-extent:expanded?-16:-11} shadow-camera-right={extent|| (expanded?14:11)} shadow-camera-top={extent|| (expanded?16:9)} shadow-camera-bottom={extent?-extent:expanded?-15:-9}
      shadow-radius={3} shadow-camera-far={Math.max(45,extent*4)} shadow-normalBias={.018} shadow-bias={-.0002} />
    <directionalLight position={[4,5,-4]} intensity={.90} color="#aecfff" />
    <pointLight position={[-3.6,1.8,-1.55]} color="#ffaf60" intensity={9} distance={5} />
    <pointLight position={[4.5,2.2,-1.15]} color="#74aaff" intensity={7} distance={4.4} />
    <mesh rotation-x={-Math.PI/2} position-y={-.51} receiveShadow>
      <planeGeometry args={[160,160]}/><meshStandardMaterial map={ground} roughness={.94}/>
    </mesh>
  </>
}
