import { createHash,randomBytes,randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Artifact,CompanyProfile,Employee,Task,Usage } from '../src/contracts/execution.ts'

export function hash(value:string|Uint8Array) { return createHash('sha256').update(value).digest('hex') }

export class ExecutionStorage {
  readonly db:DatabaseSync
  constructor(path:string) {
    if(path!==':memory:')mkdirSync(dirname(path),{recursive:true})
    this.db=new DatabaseSync(path)
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS owners (tokenHash TEXT PRIMARY KEY, company TEXT UNIQUE NOT NULL);
      CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, owner TEXT NOT NULL, body TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS workspaces_owner ON workspaces(owner);
      CREATE TABLE IF NOT EXISTS employees (company TEXT, id TEXT, robot TEXT, body TEXT, PRIMARY KEY(company,id), UNIQUE(company,robot));
      CREATE TABLE IF NOT EXISTS former_employees (company TEXT NOT NULL, id TEXT NOT NULL, robot TEXT NOT NULL, name TEXT NOT NULL,
        PRIMARY KEY(company,id), UNIQUE(company,robot));
      CREATE TABLE IF NOT EXISTS tasks (company TEXT, id TEXT, request TEXT, fingerprint TEXT, updated TEXT, body TEXT, PRIMARY KEY(company,id), UNIQUE(company,request));
      CREATE TABLE IF NOT EXISTS artifacts (company TEXT, id TEXT, data BLOB, body TEXT, PRIMARY KEY(company,id));
      CREATE TABLE IF NOT EXISTS cursors (company TEXT PRIMARY KEY, value INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS spend (id INTEGER PRIMARY KEY CHECK(id=1), reserved INTEGER NOT NULL);
      INSERT OR IGNORE INTO spend VALUES(1,0);
      CREATE TABLE IF NOT EXISTS revoked_google (company TEXT,id TEXT,PRIMARY KEY(company,id));
      CREATE TABLE IF NOT EXISTS drive_writes (company TEXT,action TEXT,fileId TEXT,PRIMARY KEY(company,action));
    `)
  }
  close(){this.db.close()}
  transaction<T>(work:()=>T):T {
    this.db.exec('BEGIN IMMEDIATE')
    try {const result=work();this.db.exec('COMMIT');return result}
    catch(error){this.db.exec('ROLLBACK');throw error}
  }
  owner(token:string|undefined) {
    if(!token||!(/^[a-f0-9]{64}$/.test(token)))return null
    return (this.db.prepare('SELECT company FROM owners WHERE tokenHash=?').get(hash(token))?.company as string|undefined)??null
  }
  createOwner() {
    const token=randomBytes(32).toString('hex'),companyId=randomUUID()
    this.db.prepare('INSERT INTO owners VALUES (?,?)').run(hash(token),companyId)
    return {token,companyId}
  }
  companies(owner:string) {
    return this.db.prepare('SELECT body FROM workspaces WHERE owner=? ORDER BY rowid').all(owner)
      .map(row=>this.parse<CompanyProfile>(row)!)
  }
  company(id:string) {
    return this.parse<CompanyProfile>(this.db.prepare('SELECT body FROM workspaces WHERE id=?').get(id))
  }
  saveCompany(owner:string,company:CompanyProfile) {
    this.db.prepare('INSERT INTO workspaces VALUES (?,?,?)').run(company.id,owner,JSON.stringify(company))
  }
  updateCompany(company:CompanyProfile) {
    this.db.prepare('UPDATE workspaces SET body=? WHERE id=?').run(JSON.stringify(company),company.id)
  }
  permitsCompany(owner:string,id:string) {
    return owner===id||!!this.db.prepare('SELECT 1 FROM workspaces WHERE owner=? AND id=?').get(owner,id)
  }
  usageTotal(company:string):Usage {
    const keys=['requests','inputTokens','outputTokens','estimatedMicrousd','unconfirmedMicrousd'] as const
    const columns=keys.map(key=>`COALESCE(SUM(json_extract(body,'$.usage.${key}')),0) AS ${key}`).join(',')
    return this.db.prepare(`SELECT ${columns} FROM tasks WHERE company=?`).get(company) as unknown as Usage
  }
  employee(company:string,id:string) {
    return this.parse<Employee>(this.db.prepare('SELECT body FROM employees WHERE company=? AND id=?').get(company,id))
  }
  employees(company:string) {
    return this.db.prepare('SELECT body FROM employees WHERE company=? ORDER BY rowid').all(company).map(row=>this.parse<Employee>(row)!)
  }
  saveEmployee(company:string,value:Employee) {
    this.db.prepare(`INSERT INTO employees VALUES (?,?,?,?)
      ON CONFLICT(company,id) DO UPDATE SET body=excluded.body WHERE robot=excluded.robot`)
      .run(company,value.employeeId,value.robotId,JSON.stringify(value))
  }
  formerEmployees(company:string) {
    return this.db.prepare('SELECT id AS employeeId,name,robot AS robotId FROM former_employees WHERE company=?').all(company) as {employeeId:string;name:string;robotId:string}[]
  }
  retiredRobot(company:string,robot:string) {
    return !!this.db.prepare('SELECT 1 FROM former_employees WHERE company=? AND robot=?').get(company,robot)
  }
  awaitingReply(company:string,id:string) {
    return !!this.db.prepare(`SELECT 1 FROM tasks WHERE company=? AND json_extract(body,'$.employeeId')=?
      AND json_extract(body,'$.status')='needs-information' AND json_extract(body,'$.clarification.question') IS NOT NULL
      AND json_extract(body,'$.clarification.answer') IS NULL AND json_extract(body,'$.parentTaskId') IS NULL`).get(company,id)
  }
  retireEmployee(company:string,id:string) {
    // Keep only the audit identity. Credentials, grants and budgets leave the live roster.
    this.db.prepare(`INSERT INTO former_employees SELECT company,id,robot,json_extract(body,'$.name')
      FROM employees WHERE company=? AND id=?`).run(company,id)
    this.db.prepare('DELETE FROM employees WHERE company=? AND id=?').run(company,id)
  }
  task(company:string,id:string) {
    return this.parse<Task>(this.db.prepare('SELECT body FROM tasks WHERE company=? AND id=?').get(company,id))
  }
  tasks(company:string) {
    return this.db.prepare('SELECT body FROM tasks WHERE company=? ORDER BY updated DESC,id LIMIT 20').all(company).map(row=>this.parse<Task>(row)!)
  }
  interrupted() {
    return this.db.prepare("SELECT body FROM tasks WHERE json_extract(body,'$.status') IN ('queued','running','waiting','approval')")
      .all().map(row=>this.parse<Task>(row)!)
  }
  hasActiveTask(company:string,employee?:string) {
    return !!this.db.prepare(`SELECT 1 FROM tasks WHERE company=?
      AND (? IS NULL OR json_extract(body,'$.employeeId')=?)
      AND json_extract(body,'$.status') IN ('queued','running','waiting','approval') LIMIT 1`)
      .get(company,employee??null,employee??null)
  }
  googleRevoked(company:string,id:string) {
    return !!this.db.prepare('SELECT 1 FROM revoked_google WHERE company=? AND id=?').get(company,id)
  }
  revokeGoogle(company:string,id:string) {
    this.db.prepare('INSERT OR IGNORE INTO revoked_google VALUES (?,?)').run(company,id)
  }
  driveWrite(company:string,action:string) {
    return this.db.prepare('SELECT fileId FROM drive_writes WHERE company=? AND action=?').get(company,action)?.fileId as string|undefined
  }
  recordDriveWrite(company:string,action:string,fileId:string) {
    this.db.prepare('INSERT OR IGNORE INTO drive_writes VALUES (?,?,?)').run(company,action,fileId)
    return this.driveWrite(company,action)!
  }
  byRequest(company:string,request:string) {
    const row=this.db.prepare('SELECT body,fingerprint FROM tasks WHERE company=? AND request=?').get(company,request)
    return row?{task:this.parse<Task>(row)!,fingerprint:String(row.fingerprint)}:null
  }
  createTask(task:Task,request:string,fingerprint:string) {
    this.db.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?)').run(task.companyId,task.taskId,request,fingerprint,task.updatedAt,JSON.stringify(task))
  }
  updateTask(task:Task) {
    this.db.prepare('UPDATE tasks SET updated=?,body=? WHERE company=? AND id=?').run(task.updatedAt,JSON.stringify(task),task.companyId,task.taskId)
  }
  cursor(company:string) {
    const row=this.db.prepare('INSERT INTO cursors VALUES (?,1) ON CONFLICT(company) DO UPDATE SET value=value+1 RETURNING value').get(company)
    return Number(row!.value)
  }
  artifact(company:string,id:string) {
    const row=this.db.prepare('SELECT data,body FROM artifacts WHERE company=? AND id=?').get(company,id)
    return row?{record:this.parse<Artifact>(row)!,bytes:row.data as Uint8Array}:null
  }
  storeArtifact(record:Artifact,bytes:Uint8Array) {
    this.db.prepare('INSERT INTO artifacts VALUES (?,?,?,?)').run(record.companyId,record.artifactId,bytes,JSON.stringify(record))
  }
  reserve(cost:number,limit:number) {
    return this.db.prepare('UPDATE spend SET reserved=reserved+? WHERE id=1 AND reserved+?<=?').run(cost,cost,limit).changes===1
  }
  lockSpend(limit:number) {
    this.db.prepare('UPDATE spend SET reserved=max(reserved,?) WHERE id=1').run(limit)
  }
  release(value:number) {
    this.db.prepare('UPDATE spend SET reserved=reserved-? WHERE id=1').run(value)
  }
  private parse<T>(row:{body?:unknown}|undefined):T|null {return row?JSON.parse(String(row.body)) as T:null}
}
