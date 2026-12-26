import { useMemo } from 'react'
import type { CSSProperties } from 'react'
import { useStudio } from '../studio/store'
import { attachments, deriveRooms } from '../studio/attachments'
import { departments } from '../studio/templates'
import { Icon } from './Icons'
import { templateIcon } from './BuildPanel'
import { tr, uiLocale } from './locale'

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
  return <nav className="room-nav" aria-label={tr('Ground floor rooms')}>
    <h3 className="instrument-label">{tr('Floor plan')}</h3>
    <div className="floor-plan layout-plan">
      {showPorts&&attachments.filter(slot => !rooms.some(room => room.slot === slot.id)).map(slot => {
        const label = uiLocale() === 'ar-JO' ? tr('Build at')+' '+tr(slot.label) : 'Build at '+slot.label+' connection'
        return <button key={slot.id} type="button" className="plan-port" style={position(slot.center[0],slot.center[2])} aria-label={label} title={label} aria-pressed={draft?.slot === slot.id} onClick={() => chooseSlot(slot.id)}><Icon name="plus" size={13}/></button>
      })}
      {rooms.map(room => {
        const standard = room.template.kind === 'lounge' || departments.some(d => d.id === room.template.kind && d.name === room.name)
        const name = standard ? tr(room.name) : room.name
        return <button key={room.id} type="button" className="plan-room" aria-pressed={room.id === selected} aria-label={tr('Select ') + name} title={name} onClick={() => select(room.id)} style={{...position(room.center[0],room.center[2]), '--room-accent':room.accent} as CSSProperties}>
          <Icon name={room.template.kind === 'lounge' ? 'hub' : templateIcon[room.template.kind]} size={17}/>
        </button>
      })}
    </div>
  </nav>
}
