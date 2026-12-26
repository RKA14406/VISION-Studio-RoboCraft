import type { RoomDefinition } from '../../contracts/studio'

/** Wall fragments retain the full width of any connected portal. */
export function wallSpans(room: RoomDefinition, edge: 'north'|'east'|'west', start:number, end:number) {
  const spans:[number,number][]=[]
  let cursor=start
  const openings=room.openings.filter(opening=>opening.edge===edge).sort((a,b)=>a.offset-b.offset)
  for (const opening of openings) {
    const lo=Math.max(start,opening.offset-opening.width/2)
    const hi=Math.min(end,opening.offset+opening.width/2)
    if(hi<=cursor || lo>=end) continue
    if(lo>cursor+.02) spans.push([cursor,lo])
    cursor=Math.max(cursor,hi)
  }
  if(end>cursor+.02) spans.push([cursor,end])
  return spans
}

export function wallFixtures(room:RoomDefinition) {
  const cutaway=room.center[2]>0
  const doorway=room.openings.some(opening=>opening.edge==='north')
  const split=doorway||cutaway
  const side=room.size[0]/2-.95
  return {
    cutaway, split,
    wallHeight: room.template.kind==='lounge'?2.55:cutaway?1.28:2.44,
    left:split?-side:-.87, right:split?side:.83,
    screenY:cutaway?.60:1.53, screenHeight:cutaway?.56:.94,
    signX:split?-side:-.10, signY:cutaway?1.08:2.32,
    signWidth:split?1.74:2.45,
  }
}
