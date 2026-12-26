import type { CompanyLayout, Department, DepartmentTemplate, SlotId } from '../contracts/studio'
import { attachments } from './attachments'
import { departments as templates, engineering } from './templates'

/** Phase 1 stored render preferences only. Layouts use a separate versioned record. */
export const layoutKey = 'vision.company-studio.layout'
export const recoveryKey = 'vision.company-studio.layout.recovery'
export const historyLimit = 40

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readText(value: unknown, field: string, maxLength = 64): string {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error(`Enter a valid ${field}.`)
  }
  const text = value.trim()
  if (!text || text.length > maxLength) {
    throw new Error(`The ${field} must contain between 1 and ${maxLength} characters.`)
  }
  return text
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The company layout could not be read.'
}

function readId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value) || value === 'hub') {
    throw new Error('Each department and robot needs a valid, non-hub identifier.')
  }
  return value
}

export function instantiateDepartment(template: DepartmentTemplate, slot: SlotId, id: string): Department {
  return {
    id, slot, templateId: template.id, name: template.name, accent: template.accent,
    robot: { id: `robot-${id}`, name: template.robotName, role: template.role, activity: 'auto' },
  }
}

export function defaultLayout(): CompanyLayout {
  return { version: 2, companyName: 'VISION Company', departments: [instantiateDepartment(engineering, 'east', 'engineering')] }
}

function readDepartment(value: unknown, version: 1 | 2 | 3): Department {
  if (!isRecord(value)) throw new Error('Invalid department record.')
  const id = readId(value.id)
  const template = templates.find(option => option.id === value.templateId)
  const attachment = attachments.find(option => option.id === value.slot)
  if (!template) throw new Error('Choose an available department template.')
  if (!attachment) throw new Error('Choose a valid hub connection.')
  const defaults = instantiateDepartment(template, attachment.id, id)
  // The v1 import format stored department identity, slot and template. Its optional
  // customization fields receive template defaults before the common validation below.
  const record = version === 1 ? { ...defaults, ...value } : value
  // V3 stores floor geometry and decoration only. Legacy simulation metadata is
  // reconstructed for the shared editor, never used as an employee identity.
  if(version===3&&Object.hasOwn(record,'robot'))throw new Error('Employee data cannot be imported with a floor plan.')
  const rawRobot = version===3 ? defaults.robot : record.robot
  if (!isRecord(rawRobot)) throw new Error('Each department needs one robot record.')
  const robot = version === 1 ? { ...defaults.robot, ...rawRobot } : rawRobot
  const activity = robot.activity
  if (activity !== 'auto' && activity !== 'typing' && activity !== 'reviewing' && activity !== 'thinking') {
    throw new Error('Choose a supported robot activity.')
  }
  if (typeof record.accent !== 'string' || !/^#[\da-f]{6}$/i.test(record.accent)) {
    throw new Error('Choose a six-digit hex room color.')
  }
  return {
    id, templateId: template.id, slot: attachment.id,
    name: readText(record.name, 'department name'), accent: record.accent.toLowerCase(),
    robot: {
      id: readId(robot.id), name: readText(robot.name, 'robot name'),
      role: readText(robot.role, 'robot role'), activity,
    },
  }
}

export function validateLayout(value: unknown): CompanyLayout {
  if (!isRecord(value) || (value.version !== 3 && value.version !== 2 && value.version !== 1)) {
    throw new Error('The layout has an unsupported or missing version.')
  }
  const version = value.version
  if (!Array.isArray(value.departments) || value.departments.length > attachments.length) {
    throw new Error(`A company can have up to ${attachments.length} connected departments.`)
  }
  const companyName = readText(value.companyName, 'company name')
  const departments = value.departments.map(item => readDepartment(item, version))
  const slots = new Set<string>()
  const roomIds = new Set<string>()
  const robotIds = new Set<string>()
  for (const department of departments) {
    if (slots.has(department.slot)) throw new Error('Two departments cannot share a hub connection.')
    if (roomIds.has(department.id) || robotIds.has(department.robot.id)) {
      throw new Error('Duplicate department or robot identifier.')
    }
    slots.add(department.slot)
    roomIds.add(department.id)
    robotIds.add(department.robot.id)
  }
  return { version: 2, companyName, departments }
}

export function floorDocument(layout:CompanyLayout){
  return {version:3,companyName:layout.companyName,
    departments:layout.departments.map(({id,slot,templateId,name,accent})=>({id,slot,templateId,name,accent}))}
}

export function parseLayout(raw: string): CompanyLayout {
  let data: unknown
  try { data = JSON.parse(raw) }
  catch { throw new Error('The layout must be a valid JSON document.') }
  return validateLayout(data)
}

export function loadLayout(key=layoutKey,fallback=defaultLayout()): { layout: CompanyLayout; notice: string | null; damaged: string | null } {
  let raw: string | null = null
  try {
    raw = globalThis.localStorage?.getItem(key) ?? null
    if (raw !== null) return { layout: parseLayout(raw), notice: null, damaged: null }
  } catch (error) {
    const notice = raw === null
      ? 'Local storage is unavailable. You can still edit and export this company.'
      : `Saved company could not be loaded. ${errorMessage(error)} Showing the starter layout.`
    return { layout: fallback, notice, damaged: raw }
  }
  return { layout: fallback, notice: null, damaged: null }
}
