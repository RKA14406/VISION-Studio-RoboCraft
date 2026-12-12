import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it.each(['{', '{"version":2,"quality":"balanced"}', '{"version":1,"quality":"typo"}'])(
  'ignores an unreadable or incompatible stored quality record (%s)',
  async record => {
    const storage = { getItem: () => record, setItem: vi.fn() }
    vi.stubGlobal('localStorage', storage)
    const { useStudio } = await import('../src/studio/store')
    expect(useStudio.getState().quality).toBe('high')
    expect(storage.setItem).not.toHaveBeenCalled()
  }
)

it('retains the session quality when browser storage rejects a write', async () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => { throw new Error('Storage unavailable') },
  })
  const { useStudio } = await import('../src/studio/store')
  useStudio.getState().setQuality('balanced')
  expect(useStudio.getState().quality).toBe('balanced')
})
