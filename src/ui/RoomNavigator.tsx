import { useMemo } from 'react'
import type { CSSProperties } from 'react'
import { useStudio } from '../studio/store'
import { attachments, deriveRooms } from '../studio/attachments'
import { Icon } from './Icons'
import { templateIcon } from './BuildPanel'

export function RoomNavigator({showPorts=true}:{showPorts?:boolean}={}) {
  const layout = useStudio(s => s.layout)
  const selected = useStudio(s => s.selected)
  const draft = useStudio(s => s.draft)
  const select = useStudio(s => s.selectRoom)
  const chooseSlot = useStudio(s => s.chooseSlot)
  const rooms = useMemo(() => deriveRooms(layout), [layout])
  const hub = rooms[0]
  function position(x:number, z:number) {
    return {left: (50 + (x - hub.center[0]) * 5.2) + '%', top: (50 + (z - hub.center[2]) * 5.0) + '%'}
  }
  return <nav className="room-nav" aria-label="Ground floor rooms">
    <h3 className="instrument-label">Floor plan</h3>
    <div className="floor-plan layout-plan">
      {showPorts&&attachments.filter(slot => !rooms.some(room => room.slot === slot.id)).map(slot =>
        <button key={slot.id} type="button" className="plan-port" style={position(slot.center[0],slot.center[2])} aria-label={'Build at '+slot.label+' connection'} title={'Build at '+slot.label+' connection'} aria-pressed={draft?.slot === slot.id} onClick={() => chooseSlot(slot.id)}><Icon name="plus" size={13}/></button>)}
      {rooms.map(room => <button key={room.id} type="button" className="plan-room" aria-pressed={room.id === selected} aria-label={'Select ' + room.name} title={room.name} onClick={() => select(room.id)} style={{...position(room.center[0],room.center[2]), '--room-accent':room.accent} as CSSProperties}>
        <Icon name={room.template.kind === 'lounge' ? 'hub' : templateIcon[room.template.kind]} size={17}/>
      </button>)}
    </div>
  </nav>
}
