import { afterEach, expect, it, vi } from 'vitest'
import { createActivityProvider } from '../src/activity/provider'

afterEach(() => vi.useRealTimers())

it('publishes repeatable semantic changes for equal seeds and elapsed time', () => {
  vi.useFakeTimers()
  function record(seed: number) {
    const provider = createActivityProvider(seed)
    const transitions: string[] = []
    provider.subscribe(() => transitions.push(provider.getSnapshot().kind))
    provider.setRunning(true)
    vi.advanceTimersByTime(100_000)
    provider.setRunning(false)
    return transitions
  }
  const first = record(71)
  expect(first[0]).toBe('typing')
  expect(first.length).toBeGreaterThan(8)
  expect(new Set(first).size).toBeGreaterThan(1)
  expect(record(71)).toEqual(first)
})

it('freezes elapsed time while paused and cancels timers on stop', () => {
  vi.useFakeTimers()
  const provider = createActivityProvider(1)
  const listener = vi.fn()
  const unsubscribe = provider.subscribe(listener)
  provider.setRunning(true)
  provider.setRunning(true)
  expect(vi.getTimerCount()).toBe(1)
  vi.advanceTimersByTime(1400)
  provider.setRunning(false)
  expect(provider.elapsedMs()).toBe(1400)
  const paused = provider.getSnapshot()
  vi.advanceTimersByTime(20_000)
  expect(provider.getSnapshot()).toBe(paused)
  expect(provider.elapsedMs()).toBe(1400)
  expect(vi.getTimerCount()).toBe(0)
  unsubscribe()
  provider.setRunning(true)
  vi.advanceTimersByTime(600)
  expect(provider.elapsedMs()).toBe(2000)
  provider.setRunning(false)
  expect(listener).toHaveBeenCalledTimes(2)
})
