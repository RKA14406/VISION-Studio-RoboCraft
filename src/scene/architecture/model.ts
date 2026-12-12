import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Vec3 = [number, number, number]
type Surface = 'paint' | 'metal' | 'fabric' | 'light' | 'wood' | 'stone'
const identity: Vec3 = [0, 0, 0]
const white: Vec3 = [1, 1, 1]
const box = new T.BoxGeometry(1, 1, 1)
const sphere = new T.SphereGeometry(1, 16, 10)
const cylinder = new T.CylinderGeometry(1, 1, 1, 32)
const materials: Record<Surface, T.Material> = {
  paint: new T.MeshStandardMaterial({ vertexColors: true, roughness: .73 }),
  metal: new T.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: .42 }),
  fabric: new T.MeshStandardMaterial({ vertexColors: true, roughness: .97 }),
  light: new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  wood: new T.MeshStandardMaterial({ vertexColors: true, roughness: .61 }),
  stone: new T.MeshStandardMaterial({ vertexColors: true, roughness: .75 }),
}

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// A seamless grayscale grain multiplies the local color. The same texture serves
// every wood component, including the feature-wall battens and the desk.
function microTexture(surface: 'wood' | 'stone' | 'fabric') {
  const side = 128
  const random = seeded(431)
  const pixels = new Uint8Array(side * side * 4)
  for (let y = 0; y < side; y++) {
    const band = Math.sin(y * Math.PI / 8) * 6 + Math.cos(y * Math.PI / 2) * 4
    for (let x = 0; x < side; x++) {
      const noise = random()
      const shade = surface === 'wood' ? 235 + band + noise * 9 :
        surface === 'fabric' ? 236 + 6 * ((x + y) % 2) + noise * 9 :
        noise < .048 ? 210 + noise * 290 : 240 + noise * 14
      const i = 4 * (x + y * side)
      pixels[i] = pixels[i + 1] = pixels[i + 2] = shade
      pixels[i + 3] = 255
    }
  }
  const texture = new T.DataTexture(pixels, side, side)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
for (const type of ['wood', 'stone', 'fabric'] as const) {
  ;(materials[type] as T.MeshStandardMaterial).map = microTexture(type)
}

/** Collect static pieces into one shadow-casting mesh per surface per room. */
export class Model {
  private pieces = new Map<Surface, T.BufferGeometry[]>()
  private pose = new T.Matrix4()
  private matrix = new T.Matrix4()
  private color = new T.Color()
  private orientation = new T.Quaternion()
  private euler = new T.Euler()
  private pos = new T.Vector3()
  private dims = new T.Vector3()

  at(position: Vec3, yaw: number, draw: () => void) {
    const previous = this.pose
    this.pose = previous.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(...position))
    draw()
    this.pose = previous
  }
  geometry(source: T.BufferGeometry, position: Vec3, dimensions: Vec3, color: string, surface: Surface = 'paint', rotation: Vec3 = identity) {
    const geometry = source.index ? source.toNonIndexed() : source.clone()
    geometry.clearGroups()
    this.orientation.setFromEuler(this.euler.set(...rotation))
    this.matrix.compose(this.pos.set(...position), this.orientation, this.dims.set(...dimensions))
    geometry.applyMatrix4(this.matrix.premultiply(this.pose))
    const count = geometry.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    this.color.set(color)
    for (let i = 0; i < count; i++) this.color.toArray(colors, i * 3)
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    if (!geometry.getAttribute('uv')) geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(count * 2), 2))
    const bucket = this.pieces.get(surface) ?? []
    bucket.push(geometry)
    this.pieces.set(surface, bucket)
  }
  box(p: Vec3, size: Vec3, color: string, surface: Surface = 'paint', radius = 0, rot: Vec3 = identity) {
    if (!radius) return this.geometry(box, p, size, color, surface, rot)
    const rounded = new RoundedBoxGeometry(...size, 2, Math.min(radius, Math.min(...size) * .48))
    this.geometry(rounded, p, white, color, surface, rot)
    rounded.dispose()
  }
  ball(p: Vec3, radii: Vec3, color: string, surface: Surface = 'paint', rot: Vec3 = identity) {
    this.geometry(sphere, p, radii, color, surface, rot)
  }
  drum(p: Vec3, r: number, h: number, color: string, surface: Surface = 'paint', bottom = r) {
    if (r === bottom) return this.geometry(cylinder, p, [r, h, r], color, surface)
    const tapered = new T.CylinderGeometry(r, bottom, h, 32)
    this.geometry(tapered, p, white, color, surface)
    tapered.dispose()
  }
  rod(a: Vec3, b: Vec3, r: number, color: string, surface: Surface = 'metal') {
    const start = new T.Vector3(...a), end = new T.Vector3(...b)
    const direction = end.clone().sub(start)
    const rotation = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction.clone().normalize()))
    this.geometry(cylinder, start.lerp(end, .5).toArray(), [r, direction.length(), r], color, surface, [rotation.x, rotation.y, rotation.z])
  }
  finish() {
    const group = new T.Group()
    for (const [type, pieces] of this.pieces) {
      const geometry = mergeGeometries(pieces)
      pieces.forEach(piece => piece.dispose())
      if (!geometry) throw Error('Room geometry could not be assembled')
      const mesh = new T.Mesh(geometry, materials[type])
      mesh.name = type
      mesh.castShadow = type !== 'light'
      mesh.receiveShadow = type !== 'light'
      group.add(mesh)
    }
    this.pieces.clear()
    return group
  }
}
