import { BoxGeometry,CylinderGeometry,EdgesGeometry,MeshBasicMaterial,MeshStandardMaterial,PlaneGeometry,RingGeometry } from 'three'
const box = new BoxGeometry()
export const edgesGeometry = new EdgesGeometry(box)
export const planeGeometry = {
 box, plane:new PlaneGeometry(), disk:new CylinderGeometry(.43,.46,.08,32), ring:new RingGeometry(.33,.36,32),
 trim:new MeshStandardMaterial({color:'#454746',roughness:.68,metalness:.25}),
 stone:new MeshStandardMaterial({color:'#a99882',roughness:.81}),
 rail:new MeshStandardMaterial({color:'#cfba94',roughness:.42,metalness:.45}),
 plus:new MeshBasicMaterial({color:'#d7e8b5'}),
}
