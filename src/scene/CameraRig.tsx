import type { CompanySimulation } from '../app/Simulation'
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { ComponentRef } from 'react'
import { MathUtils, MOUSE, type Object3D, OrthographicCamera, Spherical, Vector3 } from 'three'
import { useStudio } from '../studio/store'
import { attachments, departmentSize } from '../studio/attachments'
import { deriveFloor, workforcePort } from '../studio/workforce'
import { frameRooms } from './cameraFraming'
import type { CameraCommand } from '../contracts/studio'

const initialOffset = new Vector3(3.4, 16, 20)
const initialAngle = Math.atan2(initialOffset.x, initialOffset.z)
const initialPolar = new Spherical().setFromVector3(initialOffset).phi
const minAngle = initialAngle - 0.9
const maxAngle = initialAngle + 0.9
type Fit = 'reset'|'focus'|'build'|'focusRobot'
type Transition = { target: Vector3; zoom: number; theta: number; phi: number }

export function CameraRig({simulation}:{simulation:CompanySimulation}) {
  const { camera: rawCamera, size, invalidate, gl, scene } = useThree()
  const camera = rawCamera as OrthographicCamera
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const desired = useRef<Transition | null>(null)
  const initialized = useRef(false)
  const lastFit = useRef<Fit|null>('reset')
  const followAnchor = useRef(new Vector3())
  const followDelta = useRef(new Vector3())
  const followed=useRef<Object3D|undefined>(undefined)
  const bounds=useRef(16)
  const spherical = useRef(new Spherical())
  const difference = useRef(new Vector3())
  const limits = useRef({min: 15, max: 190})
  const command = useCallback((action: CameraCommand, immediate = false) => {
    const orbit = controls.current
    if (!orbit) return
    const studio = useStudio.getState()
    const rooms = deriveFloor(studio.layout,studio.workforce)
    bounds.current=Math.max(16,...rooms.flatMap(r=>[Math.abs(r.center[0])+r.size[0]/2,Math.abs(r.center[2])+r.size[1]/2]))
    const workspace=!!gl.domElement.closest('.os-viewport')
    const defaultTheta=workspace?(rooms.length>3?.27:.43):initialAngle
    const defaultPhi=rooms.length>3?.77:initialPolar
    const gutter=Math.min(68,size.height*.2)
    const workspaceInsets=workspace?{right:0,top:gutter,bottom:gutter}:undefined
    const overview = frameRooms(rooms,size.width,size.height,defaultTheta,workspace?defaultPhi:initialPolar,false,workspaceInsets)
    limits.current = { min: overview.zoom * .46, max: Math.max(overview.zoom * 3.8, size.height/3.8) }
    orbit.minZoom = limits.current.min
    orbit.maxZoom = limits.current.max
    const fitAction=action==='viewport'?lastFit.current:action
    if(!fitAction)return
    if(action!=='viewport' && fitAction!=='focusRobot')lastFit.current=null
    const previous = desired.current
    const angles = new Spherical().setFromVector3(camera.position.clone().sub(orbit.target))
    const pose = { target: (previous?.target ?? orbit.target).clone(), zoom: previous?.zoom ?? camera.zoom, theta: previous?.theta ?? angles.theta, phi: previous?.phi ?? angles.phi }
    if (fitAction==='reset'||fitAction==='focus'||fitAction==='build'||fitAction==='focusRobot') {
      lastFit.current=fitAction
      const selected = rooms.find(r => r.id === studio.selected)
      const robotId = studio.followingRobot??studio.selectedRobot??selected?.robot?.id
      const station=selected?.stations?.find(s=>s.robotId===robotId)
      const agent=fitAction==='focusRobot'&&robotId?
        selected&&station?{position:new Vector3(...selected.center).add(new Vector3(...station.seat)).toArray() as [number,number,number]}:
        simulation.motion(robotId):undefined
      const employee=agent?simulation.getSnapshot().agents.find(item=>item.id===robotId):undefined
      const partner=employee?.activity==='collaborating'&&!studio.followingRobot&&employee.partnerId
        ? simulation.motion(employee.partnerId) : undefined
      const room = fitAction==='focus' ? selected : agent && selected ? {...selected,center:agent.position,size:[2.8,2.8] as [number,number]} : undefined
      if(agent)followAnchor.current.fromArray(agent.position)
      if(action==='reset'){pose.theta=defaultTheta;pose.phi=defaultPhi}
      const draft=fitAction==='build' ? attachments.find(port=>port.id===studio.draft?.slot) : undefined
      const slot=draft&&workforcePort(draft,rooms)
      const subjects=room?(partner?[room,{...room,center:partner.position}]:[room]):slot?[...rooms,{...rooms[0],center:slot.center,size:departmentSize}]:rooms
      const drawer=document.querySelector('[data-camera-panel]')?.getBoundingClientRect()
      const insets = {right:drawer && size.width>850?size.width-drawer.left:0,
        bottom:drawer && size.width<=850?gl.domElement.getBoundingClientRect().bottom-drawer.top+12:0}
      const fit=frameRooms(subjects,size.width,size.height,pose.theta,pose.phi,Boolean(room),workspaceInsets??insets)
      pose.zoom=fit.zoom
      pose.target.copy(fit.target)
    } else if (fitAction === 'zoomIn' || fitAction === 'zoomOut') {
      pose.zoom = MathUtils.clamp(pose.zoom * (fitAction === 'zoomIn' ? 1.22 : 1 / 1.22), orbit.minZoom, orbit.maxZoom)
    } else {
      pose.theta = MathUtils.clamp(pose.theta + (fitAction === 'rotateRight' ? 0.26 : -0.26), minAngle, maxAngle)
    }
    if (immediate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      orbit.target.copy(pose.target)
      camera.position.setFromSphericalCoords(initialOffset.length(), pose.phi, pose.theta).add(pose.target)
      camera.zoom = pose.zoom
      camera.updateProjectionMatrix()
      orbit.update()
      desired.current = null
    } else desired.current = pose
    invalidate()
  }, [camera, gl, invalidate, simulation, size.height, size.width])

  useLayoutEffect(() => {
    if (!controls.current) return
    command(initialized.current ? 'viewport' : 'reset', true)
    initialized.current = true
  }, [command])
  useEffect(() => {
    let scheduled=0
    const update = () => {cancelAnimationFrame(scheduled);scheduled=requestAnimationFrame(()=>command('viewport'))}
    const unsub=useStudio.subscribe((next,previous)=>{
      if(next.panelOpen!==previous.panelOpen||next.cleanView!==previous.cleanView||next.mode!==previous.mode||
        (next.workforce!==null&&(next.workforce!==previous.workforce||next.layout!==previous.layout)))update()
    })
    return ()=>{unsub();cancelAnimationFrame(scheduled)}
  },[command])
  useEffect(() => useStudio.subscribe((next, prev) => {
    if (next.cameraRequest !== prev.cameraRequest) command(next.cameraRequest.command)
  }), [command])
  useFrame((_, delta) => {
    const orbit = controls.current
    if (!orbit) return
    const pose = desired.current
    const {followingRobot:following,workforce}=useStudio.getState()
    const motion=following&&workforce===null?simulation.motion(following):undefined
    if(following&&workforce) {
      const id='employee:'+following
      if(!followed.current?.parent||followed.current.name!==id)followed.current=scene.getObjectByName(id)
    }else followed.current=undefined
    if(motion||followed.current) {
      const previous=followAnchor.current
      const offset=followDelta.current
      if(motion)offset.set(...motion.position)
      else followed.current!.getWorldPosition(offset)
      offset.sub(previous)
      offset.multiplyScalar(1-Math.exp(-6*Math.min(delta,.08)))
      if(offset.lengthSq()>.00000002) {
        previous.add(offset)
        if(pose) pose.target.add(offset)
        else {
          orbit.target.add(offset)
          camera.position.add(offset)
          orbit.update()
          invalidate()
        }
      }
    }
    if (!pose) return
    const factor = 1 - Math.exp(-11 * Math.min(delta, 0.08))
    const angle = spherical.current.setFromVector3(difference.current.copy(camera.position).sub(orbit.target))
    angle.theta = MathUtils.lerp(angle.theta, pose.theta, factor)
    angle.phi = MathUtils.lerp(angle.phi, pose.phi, factor)
    orbit.target.lerp(pose.target, factor)
    camera.position.setFromSpherical(angle).add(orbit.target)
    camera.zoom = MathUtils.lerp(camera.zoom, pose.zoom, factor)
    camera.updateProjectionMatrix()
    orbit.update()
    if (Math.abs(angle.theta - pose.theta) + Math.abs(angle.phi - pose.phi) + Math.abs(camera.zoom - pose.zoom) + orbit.target.distanceTo(pose.target) < .004) desired.current = null
    invalidate()
  })
  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.16} rotateSpeed={0.65} panSpeed={0.75}
    minAzimuthAngle={minAngle} maxAzimuthAngle={maxAngle} minPolarAngle={0.38} maxPolarAngle={1.19}
    mouseButtons={{ LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
    onStart={() => { desired.current = null; lastFit.current=null; useStudio.getState().followRobot(null) }}
    onChange={() => { const o = controls.current; if (o) o.target.clampScalar(-bounds.current,bounds.current); invalidate() }} />
}
