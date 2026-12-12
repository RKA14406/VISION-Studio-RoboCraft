/** Visits to the desk are semantic events. Rendering can sample the clock independently. */
import type { ActivityKind } from '../contracts/studio'

export interface ActivitySnapshot {
  kind: ActivityKind
  label: string
  running: boolean
}

interface Clock {
  now(): number
  schedule(callback: () => void, delayMs: number): ReturnType<typeof setTimeout>
  cancel(timer: ReturnType<typeof setTimeout>): void
}

const browserClock: Clock = {
  now: () => performance.now(),
  schedule: (callback, delay) => setTimeout(callback, delay),
  cancel: (timer) => clearTimeout(timer),
}

const labels: Record<ActivityKind, string> = {
  typing: 'Writing code',
  reviewing: 'Reviewing a build',
  thinking: 'Tracing a solution',
}

export function advanceSeed(seed:number) {
  return (Math.imul(seed,1664525)+1013904223)>>>0
}

export function createActivityProvider(seed = 2048, clock: Clock = browserClock) {
  const subscribers = new Set<() => void>()
  let randomState = seed >>> 0
  let elapsed = 0
  let resumedAt = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let snapshot: ActivitySnapshot = { kind: 'typing', label: labels.typing, running: false }

  function random() {
    randomState = advanceSeed(randomState)
    return randomState / 4294967296
  }

  function duration(kind: ActivityKind) {
    return kind === 'typing' ? 5600 + random() * 4200 : 1700 + random() * 2600
  }

  let nextTransition = duration('typing')

  function elapsedMs() {
    return elapsed + (snapshot.running ? clock.now() - resumedAt : 0)
  }

  function publish(next: ActivitySnapshot) {
    snapshot = next
    subscribers.forEach((listener) => listener())
  }

  function scheduleTransition() {
    timer = clock.schedule(() => {
      if (!snapshot.running) return
      let kind = snapshot.kind
      const now = elapsedMs()
      while (now >= nextTransition) {
        kind = kind === 'typing' ? (random() < 0.7 ? 'reviewing' : 'thinking') : 'typing'
        nextTransition += duration(kind)
      }
      if (kind !== snapshot.kind) publish({ kind, label: labels[kind], running: true })
      if (snapshot.running) scheduleTransition()
    }, Math.max(1, nextTransition - elapsedMs()))
  }

  return {
    getSnapshot: () => snapshot,
    elapsedMs,
    subscribe(listener: () => void) {
      subscribers.add(listener)
      return () => { subscribers.delete(listener) }
    },
    setRunning(running: boolean) {
      if (running === snapshot.running) return
      elapsed = elapsedMs()
      resumedAt = clock.now()
      if (timer !== undefined) clock.cancel(timer)
      publish({ ...snapshot, running })
      if (running) scheduleTransition()
    },
  }
}

export const activity = createActivityProvider()
