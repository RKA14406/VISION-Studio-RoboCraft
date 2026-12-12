import type { CompanyLayout, SlotId, TemplateId } from '../contracts/studio'
import { instantiateDepartment, parseLayout, validateLayout } from './layout'
import { departments } from './templates'

// Keep stable IDs for the simulator's seeds and an explicit floor plan for repeatable captures.
const floorPlan: readonly [TemplateId, SlotId][] = [
  ['finance', 'north-west'],
  ['engineering', 'east'],
  ['strategy', 'west'],
  ['support', 'south-west'],
  ['marketing', 'north-east'],
  ['custom', 'south-east'],
]

export function createShowcaseLayout(): CompanyLayout {
  return validateLayout({
    version: 2,
    companyName: 'VISION Company',
    departments: floorPlan.map(([id, slot]) => {
      const template = departments.find(department => department.id === id)
      if (!template) throw new Error(`Showcase requires the ${id} department template.`)
      return instantiateDepartment(template, slot, id)
    }),
  })
}

// Presence of a valid draft is the marker, so mode and edits survive a reload atomically.
export const showcaseSessionKey = 'vision.company-studio.showcase'

export function readShowcaseSession(): CompanyLayout | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(showcaseSessionKey)
    return raw ? parseLayout(raw) : null
  } catch {
    return null
  }
}

export function setShowcaseSession(active: boolean, layout?: CompanyLayout): boolean {
  try {
    const storage = globalThis.sessionStorage
    if (!storage) return false
    if (active) storage.setItem(showcaseSessionKey, JSON.stringify(validateLayout(layout ?? createShowcaseLayout())))
    else storage.removeItem(showcaseSessionKey)
    return true
  } catch {
    return false
  }
}
