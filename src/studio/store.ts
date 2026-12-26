import { create } from 'zustand'
import type { CameraCommand, CompanyLayout, Connection, Department, Point3, Port, RobotIdentity, WorkforceMember, RoomId, SlotId, TemplateId } from '../contracts/studio'
import { attachments, deriveRooms, edgePoint } from './attachments'
import { defaultLayout, errorMessage, floorDocument, historyLimit, instantiateDepartment, layoutKey, loadLayout, parseLayout, recoveryKey, validateLayout } from './layout'
import { departments as templates } from './templates'
import { createShowcaseLayout, readShowcaseSession, setShowcaseSession } from './showcase'

// Snapshot of the Phase 1 benchmark retained for its original scene fixtures.
export const rooms = deriveRooms(defaultLayout())
export const connections: readonly Connection[] = [
  { id: 'hub-engineering', from: { room: 'hub', edge: 'east', offset: 0 }, to: { room: 'engineering', edge: 'west', offset: 0 }, width: 1.6 },
  { id: 'west-expansion', from: { room: 'hub', edge: 'west', offset: 0 }, to: null, width: 1.6 },
]

export function portPosition(port: Port): Point3 {
  const room = rooms.find(candidate => candidate.id === port.room)
  if (!room) throw new Error('Unknown room for connection')
  return edgePoint(room.center, room.size, port.edge, port.offset)
}

export type StudioMode = 'observe' | 'build' | 'operations'
type Quality = 'high' | 'balanced'
export const preferencesKey = 'vision.company-studio.preferences'
type DepartmentPatch = Partial<Pick<Department, 'name' | 'accent'>> & {
  robot?: Partial<Pick<RobotIdentity, 'name' | 'role' | 'activity'>>
}

function isQuality(value: unknown): value is Quality {
  return value === 'high' || value === 'balanced'
}

function loadQuality(): Quality {
  try {
    const value = globalThis.localStorage?.getItem(preferencesKey)
    if (value) {
      const saved = JSON.parse(value)
      if (saved?.version === 1 && isQuality(saved.quality)) return saved.quality
    }
  } catch {
    // Blocked storage and malformed preferences both permit an in-memory session.
  }
  return 'high'
}

interface StudioState {
  layout: CompanyLayout
  past: CompanyLayout[]
  future: CompanyLayout[]
  selected: RoomId | null
  mode: StudioMode
  selectionRevision:number
  selectedRobot: string | null
  followingRobot: string | null
  panelOpen: boolean
  cleanView: boolean
  showcase: boolean
  running: boolean
  quality: Quality
  previewOpen: boolean
  draft: { slot: SlotId; templateId: TemplateId | null } | null
  notice: string | null
  cameraRequest: { id: number; command: CameraCommand }
  selectRoom(id: RoomId): void
  setMode(mode: StudioMode): void
  selectRobot(id: string, reveal?: boolean): void
  followRobot(id: string | null): void
  setPanel(open: boolean): void
  toggleCleanView(): void
  openCompany(profile:{id:string;name:string}|null): void
  createOffice(templateId:TemplateId,name?:string): Department|null
  workforce:readonly WorkforceMember[]|null
  syncWorkforce(people:readonly WorkforceMember[]):void
  enterShowcase(): void
  leaveShowcase(): void
  toggleRunning(): void
  setQuality(quality: Quality): void
  camera(command: CameraCommand): void
  previewExpansion(slot?: SlotId): void
  chooseSlot(slot: SlotId): void
  chooseTemplate(templateId: TemplateId): void
  confirmBuild(): boolean
  closePreview(): void
  updateDepartment(id: RoomId, patch: DepartmentPatch): boolean
  removeRoom(id: RoomId): boolean
  setCompanyName(name: string): boolean
  undo(): boolean
  redo(): boolean
  resetCompany(): boolean
  exportLayout(): string
  importLayout(raw: string): boolean
  clearNotice(): void
}

const closedPreview = { previewOpen: false, draft: null } as const

export const useStudio = create<StudioState>((set, get) => {
  const initial = loadLayout()
  const session = readShowcaseSession()
  const initialLayout = session ?? initial.layout
  let activeLayoutKey=layoutKey
  let companyDefault=defaultLayout()
  let damaged = initial.damaged
  let personal: Pick<StudioState, 'layout' | 'past' | 'future' | 'selected' | 'notice'> | null = null

  function transitionWorkspace() {
    // Wait for the drawer and its bounds to update before fitting the new layout.
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => get().camera('reset'))
  }

  function reject(notice: string): false {
    set({ notice })
    return false
  }

  function write(layout: CompanyLayout): string | null {
    if (get().showcase) {
      return setShowcaseSession(true, layout) ? null : 'Showcase changes are available until this page is closed.'
    }
    try {
      const storage = globalThis.localStorage
      if (storage) {
        if (damaged !== null) storage.setItem(activeLayoutKey===layoutKey?recoveryKey:activeLayoutKey+'.recovery', damaged)
        storage.setItem(activeLayoutKey, JSON.stringify(get().workforce?floorDocument(layout):layout))
        damaged = null
      }
      return null
    } catch {
      return 'Local save failed. Changes are available for this session. Export a copy to keep them.'
    }
  }

  function robotRoom(id:string|null) {
    const {layout,workforce}=get()
    return workforce===null?layout.departments.find(room=>room.robot.id===id)?.id:
      workforce.find(person=>person.robotId===id)?.departmentId
  }

  function apply(layout: CompanyLayout, past: CompanyLayout[], future: CompanyLayout[], selected: RoomId | null) {
    const { selectedRobot, followingRobot,workforce } = get()
    if(workforce?.some(e=>get().layout.departments.some(d=>d.id===e.departmentId)&&!layout.departments.some(d=>d.id===e.departmentId)))
      return reject('Transfer or remove the assigned employees first.')
    const exists = selected === 'hub' || layout.departments.some(room => room.id === selected)
    set({
      layout, past, future, selected: exists ? selected : 'hub',
      selectedRobot: exists&&robotRoom(selectedRobot)===selected ? selectedRobot : null,
      followingRobot: exists&&robotRoom(followingRobot)===selected ? followingRobot : null,
      ...closedPreview, notice: write(layout),
    })
    return true
  }

  function commit(candidate: CompanyLayout, selected = get().selected, replaceOnMatch = false): boolean {
    try {
      const layout = validateLayout(candidate)
      const state = get()
      if (JSON.stringify(layout) === JSON.stringify(state.layout)) {
        // An explicit import or reset also repairs a corrupt save when the
        // recovered starter layout already matches the chosen document.
        if (replaceOnMatch) return apply(layout, state.past, state.future, selected)
        set({ notice: null })
        return true
      }
      return apply(layout, [...state.past, state.layout].slice(-historyLimit), [], selected)
    } catch (error) {
      return reject(errorMessage(error))
    }
  }

  function preview(slot?: SlotId) {
    const state = get()
    const free = attachments.filter(port => !state.layout.departments.some(room => room.slot === port.id))
    const target = slot === undefined ? free[0] : free.find(port => port.id === slot)
    if (!target) {
      reject(free.length ? 'Choose an available hub connection.' : 'All hub connections are occupied.')
      return
    }
    set({ previewOpen: true, mode: 'build', panelOpen: true, cleanView: false, selectedRobot: null, followingRobot: null, notice: null, draft: { slot: target.id, templateId: state.draft?.templateId ?? null } })
    if (state.draft?.templateId) requestAnimationFrame(() => get().camera('build'))
  }

  return {
    layout: initialLayout, past: [], future: [],
    selected: initialLayout.departments.find(room => room.id === 'engineering')?.id ?? 'hub',
    mode: session ? 'operations' : 'observe', selectedRobot: null, followingRobot: null,
    panelOpen: Boolean(session) || (globalThis.matchMedia?.('(min-width: 851px)').matches ?? true),
    cleanView: false, showcase: Boolean(session),
    ...closedPreview, running: true, quality: loadQuality(), notice: session ? null : initial.notice,
    cameraRequest: { id: 0, command: 'reset' },
    selectionRevision:0,workforce:null,
    selectRoom: id => {
      if (id === 'hub' || get().layout.departments.some(room => room.id === id)) {
        set({ selectionRevision:get().selectionRevision+1,selected: id, selectedRobot: null, followingRobot: null, ...closedPreview, notice: null })
      }
    },
    setMode: mode => {
      set({ mode, panelOpen: true, cleanView: false, followingRobot: null, ...closedPreview })
      if (mode === 'build') {
        const { layout } = get()
        if (layout.departments.length < attachments.length) preview()
      }
    },
    selectRobot: (id, reveal = true) => {
      const state = get()
      const room = state.layout.departments.find(item => item.id === robotRoom(id))
      if (!room) return
      set({
        selectionRevision:state.selectionRevision+1, selected: room.id, selectedRobot: id,
        followingRobot: state.followingRobot === id ? id : null,
        ...closedPreview,
        ...(reveal && !state.cleanView ? { mode: 'observe' as const, panelOpen: true } : {}),
      })
    },
    followRobot: id => {
      if (id && !robotRoom(id)) return
      set({ followingRobot: id })
      if (id) get().camera('focusRobot')
    },
    setPanel: panelOpen => set({ panelOpen, ...(panelOpen ? { cleanView: false } : {}) }),
    toggleCleanView: () => set(state => ({
      cleanView: !state.cleanView,
      ...(state.cleanView ? {} : { ...closedPreview }),
    })),
    openCompany: profile => {
      const key=profile?layoutKey+'.'+profile.id:layoutKey
      if(key===activeLayoutKey&&!get().showcase)return
      activeLayoutKey=key
      companyDefault=profile?{version:2,companyName:profile.name,departments:[]}:defaultLayout()
      const saved=loadLayout(key,companyDefault)
      damaged=saved.damaged
      personal=null
      setShowcaseSession(false)
      set({workforce:[],layout:saved.layout,notice:saved.notice,past:[],future:[],showcase:false,selected:'hub',selectedRobot:null,
        followingRobot:null,mode:'observe',cleanView:false,...closedPreview})
      transitionWorkspace()
    },
    createOffice: (templateId,name) => {
      const {layout}=get()
      const template=templates.find(item=>item.id===templateId)
      const slot=attachments.find(item=>!layout.departments.some(room=>room.slot===item.id))
      if(!template||!slot){reject('There are no free office connections.');return null}
      const room=instantiateDepartment(template,slot.id,crypto.randomUUID())
      if(name)room.name=name
      return commit({...layout,departments:[...layout.departments,room]},room.id)?room:null
    },
    syncWorkforce: people => {
      const state=get()
      if(state.showcase)return
      // Never copy model settings, capability grants or other profile fields into a floor plan.
      const workforce=people.map(({employeeId,robotId,departmentId,name})=>({employeeId,robotId,departmentId,name}))
      if(JSON.stringify(workforce)===JSON.stringify(state.workforce))return
      const current=workforce.find(person=>person.robotId===state.selectedRobot)
      const room=state.layout.departments.find(d=>d.id===current?.departmentId)
      set({workforce,selected:room?.id??state.selected,selectedRobot:room?state.selectedRobot:null,
        followingRobot:room&&state.followingRobot===state.selectedRobot?state.followingRobot:null})
    },
    enterShowcase: () => {
      const state = get()
      if (state.showcase) return
      personal = { layout: state.layout, past: state.past, future: state.future, selected: state.selected, notice: state.notice }
      const layout = createShowcaseLayout()
      const saved = setShowcaseSession(true, layout)
      set({ workforce:null, layout, past: [], future: [], selected: 'hub', selectedRobot: null, followingRobot: null, mode: 'operations',
        panelOpen: true, cleanView: false, showcase: true, ...closedPreview,
        notice: saved ? null : 'The showcase is available until this page is closed.' })
      transitionWorkspace()
    },
    leaveShowcase: () => {
      if (!get().showcase) return
      const cleared = setShowcaseSession(false)
      const lingering = !cleared && readShowcaseSession()!==null
      const saved = loadLayout(activeLayoutKey,companyDefault)
      set({ ...(personal ?? { layout: saved.layout, past: [], future: [], selected: 'hub', notice: saved.notice }),
        showcase: false, mode: 'observe', cleanView: false, selectedRobot: null, followingRobot: null, ...closedPreview,
        ...(lingering?{notice:'The browser could not clear the showcase draft. Your personal company save is intact.'}:{}) })
      personal = null
      transitionWorkspace()
    },
    toggleRunning: () => set(state => ({ running: !state.running })),
    setQuality: quality => {
      if (!isQuality(quality) || quality === get().quality) return
      set({ quality })
      try { globalThis.localStorage?.setItem(preferencesKey, JSON.stringify({ version: 1, quality })) }
      catch { set({ notice: 'Display quality changed for this session. Local storage is unavailable.' }) }
    },
    camera: command => set(state => ({
      ...(['focusRobot', 'viewport'].includes(command) ? {} : { followingRobot: null }),
      cameraRequest: { id: state.cameraRequest.id + 1, command } })),
    previewExpansion: preview,
    chooseSlot: preview,
    chooseTemplate: templateId => {
      const { draft } = get()
      if (draft && templates.some(template => template.id === templateId)) {
        set({ draft: { ...draft, templateId }, notice: null })
        get().camera('build')
      }
    },
    confirmBuild: () => {
      const { layout, draft } = get()
      const template = templates.find(option => option.id === draft?.templateId)
      if (!draft || !template) return reject('Choose a connection and a department template.')
      const room = instantiateDepartment(template, draft.slot, crypto.randomUUID())
      if (!commit({ ...layout, departments: [...layout.departments, room] }, room.id)) return false
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => get().camera('focus'))
      else get().camera('focus')
      return true
    },
    closePreview: () => set({ ...closedPreview, mode: 'observe' }),
    updateDepartment: (id, patch) => {
      const { layout } = get()
      const current = layout.departments.find(room => room.id === id)
      if (!current) return reject('Choose a department to edit.')
      const updated = {
        ...current, name: patch.name ?? current.name, accent: patch.accent ?? current.accent,
        robot: {
          ...current.robot, name: patch.robot?.name ?? current.robot.name,
          role: patch.robot?.role ?? current.robot.role, activity: patch.robot?.activity ?? current.robot.activity,
        },
      }
      return commit({ ...layout, departments: layout.departments.map(room => room.id === id ? updated : room) })
    },
    removeRoom: id => {
      if (id === 'hub') return reject('The central hub is permanent.')
      const { layout } = get()
      if (!layout.departments.some(room => room.id === id)) return reject('Choose an existing department.')
      return commit({ ...layout, departments: layout.departments.filter(room => room.id !== id) })
    },
    setCompanyName: companyName => commit({ ...get().layout, companyName }),
    undo: () => {
      const { past, future, layout, selected } = get()
      const previous = past.at(-1)
      return previous ? apply(previous, past.slice(0, -1), [...future, layout], selected) : false
    },
    redo: () => {
      const { past, future, layout, selected } = get()
      const next = future.at(-1)
      return next ? apply(next, [...past, layout], future.slice(0, -1), selected) : false
    },
    resetCompany: () => commit(companyDefault, activeLayoutKey===layoutKey?'engineering':'hub', true),
    exportLayout: () => JSON.stringify(get().workforce?floorDocument(get().layout):get().layout, null, 2),
    importLayout: raw => {
      try { return commit(parseLayout(raw), 'hub', true) }
      catch (error) { return reject(errorMessage(error)) }
    },
    clearNotice: () => set({ notice: null }),
  }
})
