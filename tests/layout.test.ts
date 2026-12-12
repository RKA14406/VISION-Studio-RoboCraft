import { beforeEach, expect, it } from 'vitest'
import { connections, portPosition, rooms, useStudio } from '../src/studio/store'

beforeEach(() => useStudio.setState(useStudio.getInitialState(), true))

it('aligns the connected doorway pair and preserves one free hub port', () => {
  expect(rooms.map(room => room.id).sort()).toEqual(['engineering', 'hub'])
  expect(connections).toHaveLength(2)
  const linked = connections.find(connection => connection.to)!
  const free = connections.find(connection => !connection.to)!
  expect(new Set([linked.from.room, linked.to!.room])).toEqual(new Set(['engineering', 'hub']))
  const a = portPosition(linked.from), b = portPosition(linked.to!)
  expect(a[1]).toBe(b[1])
  expect(a[2]).toBe(b[2])
  expect(linked.from.edge).not.toBe(linked.to!.edge)
  expect(linked.width).toBeGreaterThan(0)
  expect(free.from.room).toBe('hub')
})

it('keeps room topology intact while previewing an expansion', () => {
  const before = JSON.stringify({ rooms, connections })
  useStudio.getState().previewExpansion()
  expect(useStudio.getState().previewOpen).toBe(true)
  useStudio.getState().closePreview()
  expect(useStudio.getState().previewOpen).toBe(false)
  useStudio.getState().selectRoom('hub')
  expect(useStudio.getState().selected).toBe('hub')
  expect(JSON.stringify({ rooms, connections })).toBe(before)
})

it('delivers successive identical camera intents independently of room selection', () => {
  useStudio.getState().selectRoom('engineering')
  useStudio.getState().camera('focus')
  const first = useStudio.getState().cameraRequest
  useStudio.getState().camera('focus')
  expect(useStudio.getState().cameraRequest).not.toBe(first)
  expect(useStudio.getState().cameraRequest.command).toBe('focus')
  expect(useStudio.getState().selected).toBe('engineering')
})
