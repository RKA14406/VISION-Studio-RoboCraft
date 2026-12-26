import type { AgentAnimation } from './simulation'

export type RoomId = string
export type Point3 = [number, number, number]
export type Edge = 'north' | 'south' | 'east' | 'west'
export type SlotId = 'west' | 'east' | 'north-west' | 'north-east' | 'south-west' | 'south-east'
export type TemplateId = 'engineering' | 'strategy' | 'marketing' | 'support' | 'finance' | 'custom'
export type ActivityKind = 'typing' | 'reviewing' | 'thinking'
export interface RobotIdentity {
  id: string
  name: string
  role: string
  activity: 'auto' | ActivityKind
}
export interface Department {
  id: RoomId
  slot: SlotId
  templateId: TemplateId
  name: string
  accent: string
  robot: RobotIdentity
}
export interface CompanyLayout {
  version: 2
  companyName: string
  departments: Department[]
}
export interface Opening {
  edge: Edge
  offset: number
  width: number
}
export interface Attachment {
  id: SlotId
  label: string
  center: Point3
  hub: Opening
  room: Opening
  from: Point3
  to: Point3
}
export interface LoungeTemplate {
  kind: 'lounge'
  seating: {x:number; z:number; yaw:number}[]
  plants: {at:Point3; size:number; seed:number}[]
}
export interface EngineeringTemplate {
  kind: TemplateId
  workstation: Point3
  seat: Point3
  workstationApproach: Point3
  rack: [number,number]
  plants: {at:Point3; size:number; seed:number}[]
}
export interface DepartmentTemplate extends EngineeringTemplate {
  id: TemplateId
  name: string
  accent: string
  description: string
  role: string
  robotName: string
}
export type RoomTemplate = LoungeTemplate | EngineeringTemplate
export interface ActivityFrame {
  kind: ActivityKind
  running: boolean
  elapsedSeconds: number
  animation?: AgentAnimation
  seated?: boolean
  seatOffset?: number
  stride?: number
  exchange?: number
  speed?: number
}
export type WorkforceMember = {employeeId:string;robotId:string;departmentId:string;name:string}
export interface Workstation extends WorkforceMember {
  seat: Point3
  workstation: Point3
}
export interface RoomDefinition {
  /** Defined only on employee-backed departments. Coordinates are room-local. */
  stations?: Workstation[]
  id: RoomId
  name: string
  center: Point3
  size: [number, number]
  template: RoomTemplate
  accent: string
  openings: Opening[]
  robot?: RobotIdentity
  slot?: SlotId
}
export interface Port {
  room: RoomId
  edge: Edge
  offset: number
}
export interface Connection {
  id: string
  from: Port
  to: Port | null
  width: number
}
export type CameraCommand = 'viewport' | 'focusRobot' | 'build' | 'reset' | 'focus' | 'zoomIn' | 'zoomOut' | 'rotateLeft' | 'rotateRight'
