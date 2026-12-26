import type { ExecutionMode } from '../contracts/execution'
import type { CompanyLayout, Department, Point3, TemplateId } from '../contracts/studio'
import { advanceSeed } from './provider'
import { animations, canTransition } from './transitions'
import type { ActivityIntent, AgentActivity, AgentMotion, AgentSnapshot, DemoSnapshot, DemoTask, SimulationEvent, SimulationSnapshot, SimulationSpeed } from '../contracts/simulation'
import { buildNavigation, findRoute, type NavNode } from '../studio/navigation'
import { departments } from '../studio/templates'

const work:Record<TemplateId,string[]> = {
  engineering:['Reviewing code','Checking a build','Investigating technical requirements'],
  marketing:['Preparing a campaign draft','Reviewing research','Planning outreach'],
  strategy:['Planning tasks','Reviewing proposals','Coordinating departments'],
  support:['Reviewing inquiries','Preparing a response','Checking customer records'],
  finance:['Preparing quotations','Reviewing budgets','Checking calculations'],
  custom:['Organizing work','Reviewing notes','Planning next steps'],
}
const activityNames:Record<AgentActivity,string> = {
  idle:'Idle', working:'Working', thinking:'Thinking', walking:'Walking', collaborating:'Collaborating',
  waiting:'Waiting', resting:'Resting', completed:'Completed', blocked:'Blocked',
}
const required=['support','strategy','engineering','finance'] as const
type DemoRole = typeof required[number]
const stageDefs: {id:string;label:string;role:DemoRole;duration:number}[] = [
  {id:'inquiry',label:'Log customer inquiry',role:'support',duration:2.8},
  {id:'plan',label:'Plan scope and handoff',role:'strategy',duration:3.4},
  {id:'feasibility',label:'Review engineering feasibility',role:'engineering',duration:4.8},
  {id:'quote',label:'Prepare a mock quotation',role:'finance',duration:4},
  {id:'review',label:'Prepare owner review',role:'strategy',duration:3.6},
]
const emptyDemo = ():DemoSnapshot => ({phase:'idle',message:'Run the mock inquiry through Support, Strategy, Engineering and Finance.',missing:[],tasks:[]})
const distance = (a:Point3,b:Point3)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const STEP=.025
const WALK=1.5

interface Actor {
  config:Department
  state:AgentActivity
  activitySince:number
  node:NavNode
  route:NavNode[]
  index:number
  progress:number
  stride:number
  deadline:number
  seated:boolean
  yaw:number
  arrival:AgentActivity
  job:string|null
  dependencies:string[]
  partner:string|null
  random:number
  cycles:number
  blockedFor:number
  moveSpeed:number
}
interface Run {
  stage:number
  roles:Record<DemoRole,string>
  mode:'return'|'work'|'meet'|'talk'
  meeting: {manager:string;engineer:string}
  until:number
  expires:number
}
function hash(value:string,seed:number) {
  for(const char of value)seed=Math.imul(seed^char.charCodeAt(0),16777619)
  return seed>>>0
}
function next(actor:Actor) {
  actor.random=advanceSeed(actor.random)
  return actor.random/4294967296
}
const topology = (layout:CompanyLayout)=>layout.departments.map(r=>[r.id,r.slot,r.templateId,r.robot.id].join(':')).sort().join('|')

/** Clock and storage are supplied by the app. Tests can advance the clock without a browser. */
export function createCompanySimulation(initial:CompanyLayout,seed=2048) {
  let layout=initial
  let fingerprint=topology(layout)
  let graph=buildNavigation(layout)
  let actors=new Map<string,Actor>()
  const listeners=new Set<()=>void>()
  const reservations=new Map<string,string>()
  let running=true,speed:SimulationSpeed=1,now=0,remainder=0,sequence=0
  let events:SimulationEvent[]=[]
  let demo=emptyDemo()
  let run:Run|null=null
  let dirty=true
  let snapshot:SimulationSnapshot
  type Occupant={robotId:string;name:string;departmentId:string;position:Point3;location:string}
  let seats=new Map<string,Occupant>()

  const desk=(a:Actor)=>a.config.id+':desk'
  const add=(config:Department)=>{
    const node=graph.nodes.get(config.id+':desk')!
    const actor:Actor = {config,state:'working',activitySince:now,node,route:[],index:0,progress:0,stride:0,deadline:0,seated:true,yaw:0,
      arrival:'idle',job:work[config.templateId][0],dependencies:[],partner:null,random:hash(config.robot.id,seed),cycles:0,blockedFor:0,moveSpeed:0}
    actor.deadline=now+6+next(actor)*7
    actors.set(config.robot.id,actor)
  }
  layout.departments.forEach(add)

  function say(type:SimulationEvent['type'],text:string,participants?:SimulationEvent['participants']) {
    events=[...events.slice(-23),{id:++sequence,time:now,type,text,participants}]
    dirty=true
  }
  function label(id:string) {
    return id==='hub'?'Central hub':layout.departments.find(r=>r.id===id)?.name??'Connector'
  }
  function destination(a:Actor) {
    return a.route.at(-1)??null
  }
  function place(node:NavNode) {
    if(node.kind==='lounge')return 'Hub lounge'
    if(node.kind==='meeting')return 'Hub meeting area'
    if(node.kind==='desk')return label(node.roomId)+' workstation'
    return label(node.roomId)
  }
  type ExecutionOverlay={activity:AgentActivity;task:string;since:number;mode:ExecutionMode}
  let execution=new Map<string,ExecutionOverlay>()
  function projection(a:Actor) {
    return execution.get(a.config.robot.id)
  }
  function renderState(a:Actor) {
    const overlay=projection(a)
    if(overlay&&(!a.route.length||!running))return animations[overlay.activity]
    if(a.seated && a.state==='working' && !run && a.config.robot.activity==='thinking')return 'think'
    if(a.seated && a.state==='working' && !run && a.config.robot.activity==='reviewing')return 'think'
    return animations[a.state]
  }
  function publish() {
    if(!dirty && snapshot)return
    dirty=false
    const agents:AgentSnapshot[]=[...actors.values()].map(a=>{
      const overlay=projection(a)
      return {
        id:a.config.robot.id,departmentId:a.config.id,name:a.config.robot.name,role:a.config.robot.role,
        activity:overlay?.activity??a.state,activitySince:a.activitySince,animation:renderState(a),
        task:overlay?.task??a.job,executionMode:overlay?.mode,executionSince:overlay?.since,
        dependencies:overlay?[]:[...a.dependencies],
        location:place(a.node),destination:destination(a)?place(destination(a)!):null,
        partnerId:a.partner,partner:a.partner?actors.get(a.partner)?.config.robot.name??null:null,
        label:overlay?activityNames[overlay.activity]:
          a.state==='working'&&a.config.robot.activity==='reviewing'&&!run?'Reviewing':activityNames[a.state],
        running,
      }
    })
    for(const person of seats.values()){
      const overlay=execution.get(person.robotId)
      const activity=overlay?.activity??'idle'
      agents.push({id:person.robotId,departmentId:person.departmentId,name:person.name,role:'',activity,activitySince:0,
        animation:animations[activity],task:overlay?.task??null,executionMode:overlay?.mode,executionSince:overlay?.since,
        dependencies:[],location:person.location,destination:null,partner:null,partnerId:null,label:activityNames[activity],running})
    }
    snapshot={agents,events,demo,running,speed}
    listeners.forEach(listener=>listener())
  }
  function state(a:Actor,value:AgentActivity,duration=0) {
    if(!canTransition(a.state,value)) throw Error('Invalid activity transition: '+a.state+' → '+value)
    if(a.state!==value)a.activitySince=now
    a.state=value;a.deadline=now+duration;dirty=true
  }
  function release(a:Actor) {
    for(const [node,owner] of reservations)if(owner===a.config.robot.id)reservations.delete(node)
  }
  function finish(a:Actor) {
    const node=a.node
    a.route=[];a.index=0;a.progress=0;a.moveSpeed=0
    a.seated=node.kind==='desk'||node.kind==='lounge'
    a.yaw=node.yaw??a.yaw
    state(a,a.arrival,a.arrival==='resting'?5:a.arrival==='working'?5+next(a)*6:0)
    say('arrival',a.config.robot.name+' arrived at '+place(node)+'.')
  }
  function route(a:Actor,target:string,arrival:AgentActivity) {
    const owner=reservations.get(target)
    if(owner&&owner!==a.config.robot.id)return false
    if(a.route.length) return destination(a)?.id===target
    if(a.state==='blocked' && now<a.deadline)return false
    const stationed=[...actors.values()].filter(other=>other!==a&&!other.route.length&&other.node.roomId==='hub').map(other=>other.node.position)
    const path=findRoute(graph,a.node.id,target,node=>stationed.every(other=>distance(node.position,other)>=.76))
    if(!path)return false
    if(path.length===1)return true
    release(a)
    reservations.set(target,a.config.robot.id)
    a.route=path;a.index=0;a.progress=0;a.blockedFor=0;a.arrival=arrival
    a.moveSpeed=0
    const prepare=a.seated?.42:.10
    a.seated=false
    state(a,'walking',prepare)
    return true
  }
  function mountAtDesk(a:Actor) {
    release(a)
    a.node=graph.nodes.get(desk(a))!
    a.route=[];a.index=0;a.progress=0;a.moveSpeed=0;a.yaw=0;a.seated=true
    a.state='working';a.activitySince=now;a.deadline=now+5;a.job=work[a.config.templateId][0];a.partner=null;a.dependencies=[]
    dirty=true
  }
  function point(a:Actor):Point3 {
    const end=a.route[a.index+1]
    if(!end)return a.node.position
    const start=a.node.position
    const ratio=Math.min(1,a.progress/Math.max(.0001,distance(start,end.position)))
    return [start[0]+(end.position[0]-start[0])*ratio,0,start[2]+(end.position[2]-start[2])*ratio]
  }
  function walk(a:Actor,dt:number) {
    if(a.deadline>now)return
    const end=a.route[a.index+1]
    if(!end){finish(a);return}
    a.seated=false
    const span=distance(a.node.position,end.position)
    const last=a.index===a.route.length-2
    const first=a.index===0
    const easing=Math.min(1,first?.44+a.progress/.24:1,last?.44+(span-a.progress)/.24:1)
    if(a.blockedFor>2.5){
      const back=Math.min(a.progress,WALK*.55*dt)
      a.progress-=back;a.stride+=back;a.moveSpeed=back/dt
      if(a.progress<.00001){
        release(a);a.route=[];a.index=0;a.progress=0;a.moveSpeed=0
        state(a,'blocked',1.15)
        say('blocked',a.config.robot.name+' yielded to another robot in the aisle.')
      }
      return
    }
    const old=a.progress
    a.progress=Math.min(span,a.progress+WALK*easing*dt)
    const current=point(a)
    const prevRatio=old/Math.max(.0001,span)
    const prior:Point3=[a.node.position[0]+(end.position[0]-a.node.position[0])*prevRatio,0,a.node.position[2]+(end.position[2]-a.node.position[2])*prevRatio]
    const occupied=[...actors.values()].some(b=>{
      if(a===b)return false
      const other=point(b)
      const gap=distance(current,other)
      return gap<.74 && gap<distance(prior,other)-.0001
    })
    if(occupied){
      a.progress=old;a.moveSpeed=0;a.blockedFor+=dt
      return
    }
    a.blockedFor=0
    a.moveSpeed=(a.progress-old)/dt
    a.stride+=a.progress-old
    a.yaw=Math.atan2(end.position[0]-a.node.position[0],end.position[2]-a.node.position[2])
    if(a.progress>=span-.00001){
      if(a.node.roomId!==end.roomId||a.node.kind!==end.kind)dirty=true
      a.node=end;a.index++;a.progress=0
      if(last)finish(a)
    }
  }
  function ambient(a:Actor) {
    if(now<a.deadline||a.route.length)return
    if(a.node.id!==desk(a)) {
      if(!route(a,desk(a),'working'))state(a,'blocked',2.8)
      return
    }
    if(a.config.robot.activity!=='auto'){
      const forced=a.config.robot.activity==='thinking'?'thinking':'working'
      const index=a.config.robot.activity==='reviewing'?1:a.config.robot.activity==='thinking'?2:0
      const task=work[a.config.templateId][index]
      if(a.state!==forced||a.job!==task){
        if(!canTransition(a.state,forced))state(a,'idle')
        state(a,forced);a.job=task
      }
      return
    }
    if(a.state==='working'){
      state(a,'thinking',2.3+next(a)*2)
      a.job=work[a.config.templateId][(a.cycles+2)%3]
    }else if(a.state==='thinking'){
      a.cycles++
      const lounge=[...graph.nodes.values()].filter(node=>node.kind==='lounge')
      if(a.config.robot.activity==='auto' && a.cycles%2===1 && lounge.some(node=>route(a,node.id,'resting'))){
        a.job='Taking a short break'
        say('info',a.config.robot.name+' is heading to the lounge.')
      }else{
        state(a,'completed',1.3)
        say('completed',a.config.robot.name+' completed simulated work in '+a.config.name+'.')
      }
    }else if(a.state==='completed'){
      state(a,'idle',1+next(a)*2);a.job=null
    }else{
      state(a,'working',6+next(a)*6)
      a.job=work[a.config.templateId][a.cycles%3]
      say('started',a.config.robot.name+' started '+a.job.toLowerCase()+'.')
    }
  }
  function part(role:DemoRole) {return run?actors.get(run.roles[role]):undefined}
  function replaceTask(i:number,status:DemoTask['status']) {
    demo={...demo,tasks:demo.tasks.map((task,index)=>index===i?{...task,status}:task)}
    dirty=true
  }
  function assignStage() {
    if(!run)return
    if(run.stage===stageDefs.length){
      const manager=part('strategy')!
      manager.job='Awaiting owner decision'
      state(manager,'waiting')
      demo={...demo,phase:'approval',message:'Approval required for the simulated quotation.'}
      say('approval','Owner approval requested for the 280 JOD mock quotation.')
      return
    }
    const target=stageDefs[run.stage],actor=part(target.role)!
    actor.job=target.label;actor.dependencies=run.stage?[stageDefs[run.stage-1].label]:[]
    replaceTask(run.stage,'active')
    const previous=stageDefs[run.stage-1]
    const sender=previous?part(previous.role):undefined
    if(sender && sender!==actor){
      say('handoff',sender.config.name+' handed off to '+actor.config.name+'.',[sender.config.robot.id,actor.config.robot.id])
    }
    say('assigned',actor.config.robot.name+' received “'+target.label+'”.')
    run.mode='work';run.until=0;run.expires=now+65
    if(target.id==='feasibility'){
      const manager=part('strategy')!
      manager.partner=actor.config.robot.id;actor.partner=manager.config.robot.id
      manager.job='Coordinate the feasibility review'
      say('request',manager.config.robot.name+' requested an Engineering review in the hub.',[manager.config.robot.id,actor.config.robot.id])
      const duration=(employee:Actor,destination:string)=>(findRoute(graph,employee.node.id,destination)?.length??10000)
      const left='hub:meeting:1',right='hub:meeting:2'
      run.meeting=duration(manager,left)+duration(actor,right)<=duration(manager,right)+duration(actor,left)
        ? {manager:left,engineer:right} : {manager:right,engineer:left}
      run.mode='meet'
    }
  }
  function advanceStage() {
    if(!run)return
    const item=stageDefs[run.stage], actor=part(item.role)!
    replaceTask(run.stage,'done')
    state(actor,'completed',1.1)
    say('completed',actor.config.robot.name+' completed “'+item.label+'”.')
    run.stage++
    assignStage()
  }
  function cancel(reason='Demonstration cancelled.') {
    if(!run && demo.phase!=='approval')return
    run=null
    demo={...demo,phase:'cancelled',message:reason,tasks:demo.tasks.map(t=>t.status==='active'?{...t,status:'blocked'}:t)}
    for(const a of actors.values()){
      a.partner=null;a.dependencies=[];a.job=null
      if(a.route.length){ a.arrival='idle';continue }
      release(a);state(a,'idle',0)
    }
    say('blocked',reason)
  }
  function demoStep() {
    if(!run || demo.phase!=='running')return
    if(now>run.expires){cancel('Simulation blocked. Agents could not reach their destinations in time.');return}
    if(run.mode==='return'){
      const people=[...actors.values()]
      for(const a of people)if(!a.route.length&&a.node.id!==desk(a))route(a,desk(a),'waiting')
      if(people.every(a=>a.node.id===desk(a)&&!a.route.length)) assignStage()
      return
    }
    const item=stageDefs[run.stage],actor=part(item.role)!
    if(run.mode==='meet'){
      const manager=part('strategy')!,engineer=part('engineering')!
      // Stagger departure slightly while both can travel on separate approaches.
      if(!manager.route.length&&manager.node.id!==run.meeting.manager)route(manager,run.meeting.manager,'waiting')
      if(!engineer.route.length&&engineer.node.id!==run.meeting.engineer)route(engineer,run.meeting.engineer,'waiting')
      if(manager.node.id===run.meeting.manager&&engineer.node.id===run.meeting.engineer&&!manager.route.length&&!engineer.route.length){
        state(manager,'collaborating');state(engineer,'collaborating')
        run.mode='talk';run.until=now+4.2
        say('started',manager.config.robot.name+' and '+engineer.config.robot.name+' started the hub feasibility review.')
      }
      return
    }
    if(run.mode==='talk'){
      if(now<run.until)return
      const manager=part('strategy')!
      manager.partner=null;actor.partner=null
      say('completed','The hub review agreed a one-page scope.')
      state(manager,'waiting');state(actor,'waiting')
      // Let the first agent leave the shared aisle before routing the second.
      route(actor,desk(actor),'waiting')
      run.mode='work';run.until=0
      return
    }
    if(item.id==='feasibility' && actor.node.roomId===actor.config.id){
      const manager=part('strategy')!
      if(!manager.route.length&&manager.node.id!==desk(manager))route(manager,desk(manager),'waiting')
    }
    if(actor.route.length)return
    if(actor.node.id!==desk(actor)){route(actor,desk(actor),'waiting');return}
    if(!run.until){
      state(actor,item.id==='plan'||item.id==='feasibility'?'thinking':'working',item.duration)
      run.until=now+item.duration
      say('started',actor.config.robot.name+' started '+item.label.toLowerCase()+'.')
    }else if(now>=run.until) advanceStage()
  }
  function advance(seconds:number) {
    if(!running || !Number.isFinite(seconds)||seconds<=0)return
    remainder+=seconds*speed
    while(remainder+1e-9>=STEP){
      now+=STEP;remainder-=STEP
      for(const a of actors.values())if(a.route.length)walk(a,STEP)
      if(run) {
        demoStep()
        for(const a of actors.values())if(!Object.values(run?.roles??{}).includes(a.config.robot.id) && !a.route.length && a.state!=='working'&&a.node.id===desk(a))state(a,'working',999)
      }else for(const a of actors.values())ambient(a)
    }
    publish()
  }
  function setLayout(nextLayout:CompanyLayout) {
    const key=topology(nextLayout)
    layout=nextLayout
    if(key!==fingerprint){
      fingerprint=key
      const old=graph
      graph=buildNavigation(layout)
      if(run)cancel('Demonstration cancelled because the company layout changed.')
      const identities=new Set(layout.departments.map(d=>d.robot.id))
      for(const [id,a] of actors)if(!identities.has(id)){release(a);actors.delete(id)}
      for(const d of layout.departments){
        const a=actors.get(d.robot.id)
        if(!a){add(d);continue}
        const previousDesk=old.nodes.get(desk(a))
        a.config=d
        const currentDesk=graph.nodes.get(desk(a))
        if(!previousDesk||!currentDesk||distance(previousDesk.position,currentDesk.position)>.01){mountAtDesk(a);continue}
        const remaining=a.route.slice(a.index)
        if(remaining.some((node,index)=>{
          const current=graph.nodes.get(node.id)
          return !current||distance(node.position,current.position)>.005||
            (index>0&&!graph.edges.get(remaining[index-1].id)?.includes(node.id))
        }) || !graph.nodes.has(a.node.id)){
          const nearby=graph.nodes.get(a.node.id)
          if(nearby&&nearby.kind!=='portal'){
            release(a);a.node=nearby;a.route=[];a.index=0;a.progress=0;a.moveSpeed=0
            state(a,'blocked',.8)
          }else mountAtDesk(a)
          say('blocked',d.robot.name+' recovered after a connection changed.')
        }
      }
    }
    for(const d of layout.departments){
      const a=actors.get(d.robot.id)
      if(a)a.config=d
    }
    dirty=true;publish()
  }
  function startDemo() {
    if(run)return false
    const roles=Object.fromEntries(required.map(role=>[role,layout.departments.find(d=>d.templateId===role)?.robot.id])) as Record<DemoRole,string>
    const missing=required.filter(role=>!roles[role]).map(role=>departments.find(d=>d.id===role)!.name)
    if(missing.length){
      demo={...emptyDemo(),missing,message:'Build the required departments to start.'}
      say('blocked','Missing departments: '+missing.join(', ')+'.')
      publish();return false
    }
    demo={phase:'running',message:'Customer inquiry to quotation · Simulation',missing:[],
      tasks:stageDefs.map((item,i)=>({id:item.id,label:item.label,department:departments.find(d=>d.id===item.role)!.name,
        agentId:roles[item.role],status:'pending',dependencies:i?[stageDefs[i-1].label]:[]}))}
    run={stage:0,roles,mode:'return',until:0,expires:now+55,meeting:{manager:'hub:meeting:1',engineer:'hub:meeting:2'}}
    for(const id of Object.values(roles)){
      const a=actors.get(id)!
      a.job='Preparing for the demonstration';a.dependencies=[]
      if(!a.route.length && a.node.id===desk(a))state(a,'waiting')
    }
    say('info','Simulated customer inquiry received. Budget limit 300 JOD.')
    publish();return true
  }
  publish()
  return {
    advance,setLayout,startDemo,
    setStations(people:Occupant[]){
      seats=new Map(people.map(person=>[person.robotId,person]))
      dirty=true;publish()
    },
    executionActivity:(id:string)=>execution.get(id),
    setExecutionActivity(value:Map<string,ExecutionOverlay>){
      if(value.size===execution.size&&[...value].every(([id,item])=>{
        const previous=execution.get(id)
        return previous?.since===item.since&&previous.activity===item.activity&&previous.task===item.task&&previous.mode===item.mode
      }))return
      execution=value;dirty=true;publish()
    },
    applyActivity(intent:ActivityIntent){
      const a=actors.get(intent.robotId)
      if(run||!a||a.route.length||!canTransition(a.state,intent.activity)||
        !Number.isFinite(intent.durationSeconds)||intent.durationSeconds<0||intent.durationSeconds>30)return false
      a.job=intent.task.trim().slice(0,100)||null
      state(a,intent.activity,intent.durationSeconds)
      say(intent.activity==='blocked'?'blocked':intent.activity==='completed'?'completed':'assigned',
        a.config.robot.name+' · '+(a.job??activityNames[intent.activity]))
      publish()
      return true
    },
    subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener)}},
    getSnapshot:()=>snapshot,
    time:()=>now+Math.max(0,remainder),
    setRunning(value:boolean){if(value!==running){running=value;dirty=true;publish()}},
    setSpeed(value:SimulationSpeed){if([.5,1,2].includes(value)){speed=value;dirty=true;publish()}},
    reset(){run=null;now=0;remainder=0;sequence=0;events=[];demo=emptyDemo();reservations.clear();actors=new Map();layout.departments.forEach(add);dirty=true;publish()},
    cancelDemo(){cancel();publish()},
    decide(approved:boolean){
      if(demo.phase!=='approval')return
      const manager=part('strategy')
      if(manager){state(manager,approved?'completed':'blocked',1.2);manager.job=null}
      demo={...demo,phase:approved?'approved':'rejected',message:approved?'Mock quotation approved.':'Mock quotation rejected.'}
      run=null;say(approved?'completed':'blocked',demo.message);publish()
    },
    motion(id:string):AgentMotion|undefined {
      const person=seats.get(id)
      if(person)return {position:person.position,yaw:0,seated:true,seatOffset:0,stride:0,exchange:0,speed:0,
        animation:animations[execution.get(id)?.activity??'idle']}
      const a=actors.get(id)
      if(!a)return
      const position=point(a)
      const upcoming=a.route[a.index+1]
      if(upcoming && a.moveSpeed>0 && a.blockedFor<=2.5){
        const add=Math.min(distance(position,upcoming.position),a.moveSpeed*Math.max(0,remainder))
        const span=distance(position,upcoming.position)
        if(span>.0001){
          position[0]+=add*(upcoming.position[0]-position[0])/span
          position[2]+=add*(upcoming.position[2]-position[2])/span
        }
      }
      const phase=a.state==='collaborating'?(now-a.activitySince-(a.config.templateId==='strategy'?.18:.86))/.84:-1
      const exchange=phase>0&&phase<1?Math.sin(phase*Math.PI):0
      return {position,exchange,yaw:a.yaw+(a.blockedFor>2.5&&a.route.length?Math.PI:0),seated:a.seated,seatOffset:a.node.kind==='lounge'?-.09:0,
        stride:a.stride+a.moveSpeed*Math.max(0,remainder),speed:a.moveSpeed,animation:renderState(a)}
    },
  }
}
