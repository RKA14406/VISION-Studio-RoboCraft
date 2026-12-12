import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { CanvasTexture, Color, PMREMGenerator, RepeatWrapping, SRGBColorSpace } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

function createGroundMap() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#171c24'
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.lineWidth = 1.0
  ctx.strokeStyle = '#343a43'
  for (let step = 0; step < 1024; step += 128) {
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

export function Stage({quality,topology,expanded}: {quality:'high'|'balanced';topology:string;expanded:boolean}) {
  const {gl, scene, invalidate} = useThree()
  const ground = useMemo(createGroundMap, [])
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
  return <>
    <fog attach="fog" args={['#181c24', 29, 58]} />
    <hemisphereLight args={['#e5e5ef', '#6d5b50', .78]} />
    <directionalLight key={quality} position={[-6,10,6]} intensity={1.75} color="#ffe8ce" castShadow
      shadow-mapSize-width={quality === 'high' ? 2048 : 1024} shadow-mapSize-height={quality === 'high' ? 2048 : 1024}
      shadow-camera-left={expanded?-16:-11} shadow-camera-right={expanded?14:11} shadow-camera-top={expanded?16:9} shadow-camera-bottom={expanded?-15:-9}
      shadow-radius={3} shadow-camera-far={45} shadow-normalBias={.018} shadow-bias={-.0002} />
    <directionalLight position={[4,5,-4]} intensity={.90} color="#aecfff" />
    <pointLight position={[-3.6,1.8,-1.55]} color="#ffaf60" intensity={9} distance={5} />
    <pointLight position={[4.5,2.2,-1.15]} color="#74aaff" intensity={7} distance={4.4} />
    <mesh rotation-x={-Math.PI/2} position-y={-.51} receiveShadow>
      <planeGeometry args={[160,160]}/><meshStandardMaterial map={ground} roughness={.94}/>
    </mesh>
  </>
}
