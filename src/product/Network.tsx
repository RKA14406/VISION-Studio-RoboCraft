import {useEffect,useRef,useState} from 'react'
import {useStudio} from '../studio/store'
import {taskActive,type ExecutionSnapshot,type Task} from '../contracts/execution'
import {missionGraph} from '../scene/missionGraph'
import {staffName} from './StaffActions'
import {manualTools,modelReady} from './Mission'
import {date,Status,taskTitle} from './shared'
import {t} from './language'
import {Icon} from '../ui/Icons'
import './network.css'

type Point={x:number;y:number}
type Props={snapshot:ExecutionSnapshot;focus?:Task;inspect:(id:string)=>void;select:(id:string,robotId?:string)=>void}

function route(a:Point,b:Point){
  const sign=Math.sign(b.x-a.x)
  const lane=a.x+(sign||1)*128
  if(a.y===b.y&&Math.abs(a.x-b.x)<370)return 'M'+(a.x+sign*114)+' '+a.y+' H'+(b.x-sign*116)
  if(sign&&Math.abs(a.x-b.x)<385)return 'M'+(a.x+sign*114)+' '+a.y+' H'+lane+' V'+b.y+' H'+(b.x-sign*116)
  return 'M'+(a.x+(sign||1)*114)+' '+a.y+' H'+lane+' V'+(b.y-46)+' H'+b.x+' V'+(b.y-33)
}

export function Network({snapshot,focus,inspect,select}:Props){
  const rooms=useStudio(s=>s.layout.departments)
  const selected=useStudio(s=>s.selected)
  const selectedRobot=useStudio(s=>s.selectedRobot)
  const [grants,showGrants]=useState(false)
  const [query,search]=useState('')
  const [department,filterDepartment]=useState('')
  const [participants,participantsOnly]=useState(false)
  const [collapsed,fold]=useState<string[]>([])
  const [pan,move]=useState({x:0,y:0})
  const [zoom,scale]=useState(1)
  const [size,resize]=useState({w:820,h:520})
  const surface=useRef<HTMLDivElement>(null)
  const drag=useRef<Point|null>(null)
  useEffect(()=>{
    const observer=new ResizeObserver(([{contentRect:r}])=>resize({w:r.width,h:r.height}))
    observer.observe(surface.current!)
    return ()=>observer.disconnect()
  },[])
  const {parent,links:delegations,forEmployee}=missionGraph(snapshot.tasks,focus?.taskId)
  const missions=snapshot.tasks.filter(task=>!task.parentTaskId)
  const filter=query.trim().toLowerCase()
  const scope=rooms.some(r=>r.id===department)?department:''
  const onlyTeam=participants&&!!parent&&!grants
  const groups=rooms.flatMap(room=>{
    if(scope&&room.id!==scope)return []
    const members=snapshot.employees.filter(p=>p.departmentId===room.id)
    const visible=members.map(person=>({person,task:forEmployee(person.employeeId)}))
      .filter(({person,task})=>(!onlyTeam||task)&&
        [room.name,staffName(snapshot,person.employeeId),person.role,task&&taskTitle(task)].join(' ').toLowerCase().includes(filter))
    if(!visible.length&&(onlyTeam||!room.name.toLowerCase().includes(filter)))return []
    const closed=collapsed.includes(room.id)
    const columns=closed?1:Math.min(4,Math.ceil(Math.sqrt(Math.max(1,visible.length)*.85)))
    const rows=closed?0:Math.max(1,Math.ceil(visible.length/columns))
    const rowHeight=visible.some(p=>p.task)&&!grants?116:82
    return [{room,members,visible,closed,columns,rowHeight,width:columns*256,height:58+rows*rowHeight}]
  })
  const compact=size.w<650
  const limit=Math.max(compact?580:890,...groups.map(g=>g.width))
  let left=0,top=0,rowHeight=0,w=0
  const clusters=groups.map(group=>{
    if(left&&left+group.width>limit){top+=rowHeight+44;left=0;rowHeight=0}
    const x=left+group.width/2,y=top+group.height/2
    const nodes=group.closed?[]:group.visible.map(({person,task},i)=>({
      person,task,room:group.room,x:left+128+(i%group.columns)*256,y:top+84+Math.floor(i/group.columns)*group.rowHeight,
    }))
    rowHeight=Math.max(rowHeight,group.height)
    w=Math.max(w,left+group.width);left+=group.width+60
    return {...group,x,y,nodes}
  })
  const h=top+rowHeight
  const positioned=clusters.flatMap(g=>g.nodes)
  const lead=positioned.find(n=>grants?n.person.robotId===selectedRobot||
    !selectedRobot&&n.room.id===selected&&snapshot.employees.filter(p=>p.departmentId===n.room.id).length===1:
    n.person.employeeId===parent?.employeeId)
  const edges=positioned.flatMap(node=>{
    if(!lead||node===lead)return []
    if(grants){
      const modelPair=modelReady(lead.person,snapshot)&&modelReady(node.person,snapshot)
      const localPair=lead.person.grantedCapabilities.includes('company.discover-employees')&&manualTools(node.person,snapshot).some(id=>id!=='github.inspect-public')
      if(!lead.person.grantedCapabilities.includes('company.delegate-task')||!node.person.acceptsDelegation||!modelPair&&!localPair)return []
      return [{from:lead,to:node,kind:'configured'}]
    }
    const link=delegations.find(d=>d.child===node.task)
    if(!link)return []
    return [{from:link.receipt?node:lead,to:link.receipt?lead:node,kind:link.receipt?'receipt':'delegation'}]
  })
  const history=delegations.filter(d=>lead&&positioned.some(n=>n.person.employeeId===d.child.employeeId))
  const hasMission=missions.length>0&&!grants
  const reservedTop=hasMission?115:66
  const reservedBottom=compact?130:100
  const ratio=Math.max(.15,Math.min(1.24,(size.w-40)/Math.max(w,1),(size.h-reservedTop-reservedBottom)/Math.max(h,1)))
  const change=(by:number)=>scale(z=>Math.min(Math.max(4,1.5/ratio),Math.max(.45,z*by)))
  const fit=()=>{move({x:0,y:0});scale(1)}
  const names=(a:string,b:string)=><bdi dir="ltr"><bdi>{staffName(snapshot,a)}</bdi> → <bdi>{staffName(snapshot,b)}</bdi></bdi>
  return <div className="os-network" ref={surface} data-compact={compact}
    onWheel={e=>{if(!(e.target as Element).closest('input,select,.os-legend')&&!e.ctrlKey)change(e.deltaY>0?.9:1.1)}}
    onPointerDown={e=>{
      if((e.target as Element).closest('button,input,select,.os-legend'))return
      drag.current={x:e.clientX-pan.x,y:e.clientY-pan.y}
      e.currentTarget.setPointerCapture(e.pointerId)
    }} onPointerMove={e=>{if(drag.current)move({x:e.clientX-drag.current.x,y:e.clientY-drag.current.y})}}
    onLostPointerCapture={()=>{drag.current=null}}>
    <div className="network-field" style={{top:reservedTop,bottom:reservedBottom}}>
      <div className="os-graph" style={{color:grants?'#8dbdff':undefined,width:w,height:h,transform:'translate(-50%,-50%) translate('+pan.x+'px,'+pan.y+'px) scale('+ratio*zoom+')'}}>
        {clusters.map(({room,members,nodes,visible,closed,x,y,width,height,rowHeight,columns})=>
          <section className="os-node" key={room.id} data-selected={selected===room.id} style={{left:x,top:y,width,height,borderTopColor:room.accent}}>
            <div className="os-line"><button title={room.name} onClick={()=>select(room.id)}><i style={{background:room.accent}}/><bdi>{room.name}</bdi> · {visible.length===members.length?members.length:visible.length+'/'+members.length}</button>
              <button aria-expanded={!closed} aria-label={room.name} onClick={()=>{fold(closed?collapsed.filter(id=>id!==room.id):[...collapsed,room.id]);fit()}}><Icon name={closed?'plus':'minus'} size={16}/></button></div>
            {!closed&&!members.length&&<button className="os-node-body" onClick={()=>select(room.id)}>{t('Unassigned','شاغر')}</button>}
            {nodes.map(({person,task},i)=>{
              const name=staffName(snapshot,person.employeeId)
              const ready=modelReady(person,snapshot)
              const local=manualTools(person,snapshot).length
              const role=grants?(ready?t('AI enabled','الذكاء الاصطناعي متاح'):local?t('Local tools','أدوات محلية'):t('Review access','راجع الصلاحيات')):person.role
              return <div key={person.employeeId} className="network-worker" style={{left:14+i%columns*256,top:50+Math.floor(i/columns)*rowHeight}}>
                <button className="os-node-body" aria-pressed={selectedRobot===person.robotId} onClick={()=>select(room.id,person.robotId)}
                  title={name+' · '+person.role+' · '+person.employeeId}>
                  <i style={{color:room.accent}}><Icon name="bot" size={23}/></i>
                  <span><strong dir="auto">{name}</strong><small dir="auto">{role}</small></span>
                </button>
                {!grants&&task&&<button className="os-node-task" onClick={()=>inspect(task.taskId)} title={taskTitle(task)+' · '+date(task.updatedAt)}>
                  <Status status={task.status}/><small>{task===parent?t('Lead','المسؤول'):t('Subtask','فرعية')}</small>
                  {task.artifacts.length>0&&<><Icon name="folder" size={15}/>{task.artifacts.length}</>}
                </button>}
              </div>
            })}
          </section>)}
        <svg width={w} height={h} aria-hidden="true">
          <defs>{['configured','receipt','delegation'].map(kind=><marker key={kind} id={'map-'+kind} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10Z" fill={kind==='receipt'?'#c7f77a':'#8dbdff'}/></marker>)}</defs>
          {edges.map(({from:a,to:b,kind})=><path key={a.person.employeeId+b.person.employeeId} data-handoff={grants?undefined:kind} data-working={!grants&&kind==='delegation'&&taskActive(b.task?.status??'blocked')}
            strokeDasharray={grants?'6 6':undefined} d={route(a,b)} stroke={kind==='receipt'?'#c7f77a':'#8dbdff'}
            strokeWidth="2.5" fill="none" markerEnd={'url(#map-'+kind+')'}/>)}
        </svg>
      </div>
      {!groups.length&&<p>{t('No matching offices','لا توجد مكاتب مطابقة')}</p>}
    </div>
    {hasMission&&<div className="network-mission">
      <select className="os-search" aria-label={t('Mission','المهمة')} value={parent?.taskId??''}
        onChange={e=>{inspect(e.target.value);fit();fold([])}}>
        {!parent&&<option disabled value="">{t('Choose a mission','اختر مهمة')}</option>}
        {missions.map(m=><option value={m.taskId} key={m.taskId}>{taskTitle(m)} · {date(m.createdAt)}</option>)}
      </select>
      <button type="button" className="wf-link" aria-pressed={participants} onClick={()=>{participantsOnly(!participants);fit()}}>
        {t('Participants only','المشاركون فقط')}
      </button>
    </div>}
    <div className="os-legend" role="group" aria-label={t('Relationships','العلاقات')}>
      {grants&&!edges.length&&t('Select a configured delegator to see eligible peers','اختر مفوّضاً لعرض الزملاء المؤهلين')}
      {!grants&&!history.length&&t('No handoff in this view','لا يوجد تفويض في هذا العرض')}
      {grants&&edges.map(({from,to})=><span key={to.person.employeeId}>{t('Eligible','مؤهل')} · {names(from.person.employeeId,to.person.employeeId)}</span>)}
      {!grants&&parent&&history.map(({child,receipt,sent,index})=><button type="button" key={child.taskId}
        className="network-handoff" data-returned={!!receipt} onClick={()=>inspect(child.taskId)} title={taskTitle(child)+' · '+date((receipt??sent).occurredAt)}>
        {index+1}. {receipt?t('Returned','نتيجة معادة'):t('Delegated','تفويض')} · {receipt?names(child.employeeId,parent.employeeId):names(parent.employeeId,child.employeeId)}
      </button>)}
    </div>
    <div className="os-network-foot">
      <input type="search" className="os-search" aria-label={t('Filter network','تصفية الشبكة')} placeholder={t('Filter network','تصفية الشبكة')} value={query} onChange={e=>{search(e.target.value);fit()}}/>
      <select className="os-search" aria-label={t('Filter departments','تصفية الأقسام')} value={scope} onChange={e=>{filterDepartment(e.target.value);fit()}}>
        <option value="">{t('All departments','كل الأقسام')}</option>
        {rooms.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}
      </select>
      <button className="wf-link" aria-pressed={grants} onClick={()=>{showGrants(!grants);fit()}}>
        {grants?t('Show mission','عرض المهمة'):t('Show grants','عرض الصلاحيات')}
      </button>
      <div className="os-toggle"><button aria-label={t('Zoom out','تصغير')} onClick={()=>change(.8)}>−</button>
        <button onClick={fit}>{t('Fit','احتواء')}</button>
        <button aria-label={t('Zoom in','تكبير')} onClick={()=>change(1.25)}>+</button></div>
    </div>
  </div>
}
