import { inquiry, quotation, type SimulationSpeed } from '../contracts/simulation'
import { useSimulation } from '../app/Simulation'
import { useStudio } from '../studio/store'
import { Icon } from './Icons'

export function SimulationPanel() {
  const {snapshot,setSpeed,reset,startDemo,cancelDemo,decide}=useSimulation()
  const {demo,events,speed}=snapshot
  const showcase=useStudio(s=>s.showcase)
  const enter=useStudio(s=>s.enterShowcase)
  const busy=demo.phase==='running'||demo.phase==='approval'
  const quoteVisible=demo.phase==='approval'||demo.phase==='approved'||demo.phase==='rejected'
  const current=demo.tasks.find(task=>task.status==='active')
  return <section className="living-content" aria-label="Company simulation">
    <div className="operations-title">
      <span className="instrument-label">Simulated workflow</span>
      <h2>Customer inquiry to quotation</h2>
      <p className="simulation-message" role="status">{demo.message}</p>
    </div>
    {quoteVisible && <section className="mock-quotation" aria-label="Mock quotation">
      <div className="quote-heading">
        <h3>Mock quotation</h3>
        <span data-state={demo.phase}>{demo.phase==='approval'?'Approval required':demo.phase==='approved'?'Approved':'Rejected'}</span>
      </div>
      <dl>{quotation.items.map(item=><div key={item.label}><dt>{item.label}</dt><dd>{item.amount} {quotation.currency}</dd></div>)}
        <div className="mock-total"><dt>Total</dt><dd>{quotation.total} {quotation.currency}</dd></div>
        <div><dt>Customer budget</dt><dd>{quotation.budget} {quotation.currency}</dd></div>
      </dl>
      {demo.phase==='approval' && <div className="dialog-choices">
        <button type="button" className="primary-action" onClick={()=>decide(true)}>Approve mock quotation</button>
        <button type="button" className="secondary-action" onClick={()=>decide(false)}>Reject</button>
      </div>}
    </section>}
    {current && <div className="current-handoff">
      <span className="signal-dot" aria-hidden="true"/>
      <div><strong>{current.department}</strong><span>{current.label}</span></div>
      <button type="button" className="icon-button" aria-label="Focus responsible agent" title="Focus responsible agent" onClick={()=>focus(current.agentId)}>
        <Icon name="focus" size={16}/>
      </button>
    </div>}
    {demo.missing.length>0 && <ul className="missing-departments">{demo.missing.map(label=><li key={label}>{label}</li>)}</ul>}
    <div className="dialog-choices operation-choices">
      {busy ? <button type="button" className="secondary-action" onClick={cancelDemo}>Cancel demonstration</button>
        : <button type="button" className="primary-action" onClick={startDemo}>Start demonstration</button>}
      {!showcase && !busy && <button type="button" className="secondary-action" onClick={enter}>Load showcase company</button>}
    </div>
    {!showcase && !busy && <p className="room-subtitle">The showcase includes every required department. Your company stays saved separately.</p>}
    {demo.tasks.length>0 && <ol className="simulation-tasks" aria-label="Task handoffs">
      {demo.tasks.map(task=><li className={'task-'+task.status} key={task.id}>
        <button type="button" onClick={()=>focus(task.agentId)} aria-label={task.label} aria-current={task.status==='active'?'step':undefined}
          title={'Focus '+task.department}>
          <Icon name={task.status==='done'?'check':task.status==='blocked'?'alert':task.status==='active'?'play':'clock'} size={14}/>
          <span><strong>{task.label}</strong><small>{task.department} · {task.status==='done'?'Complete':task.status==='active'?'In progress':task.status}</small>
            {task.dependencies.length>0 && <small className="task-dependencies">After {task.dependencies.join(', ')}</small>}</span>
          <Icon name="focus" size={13}/>
        </button>
      </li>)}
    </ol>}
    <details className="operations-disclosure" open={!demo.tasks.length || undefined}>
      <summary>Customer inquiry</summary>
      <p dir="rtl" lang="ar" className="mock-inquiry">{inquiry}</p>
    </details>
    <details className="operations-disclosure" open={demo.phase==='running' || undefined}>
      <summary>Activity feed</summary>
      {events.length===0 ? <p className="room-subtitle">Activity appears as robots begin work.</p> :
        <ol className="simulation-feed" aria-label="Activity feed">{events.slice(-12).reverse().map(event=>
          <li key={event.id} data-kind={event.type}><time>{Math.floor(event.time)}s</time><span>{event.text}</span></li>)}</ol>}
    </details>
    <div className="simulation-actions">
      <label className="field-label">Simulation speed
        <select value={speed} onChange={event=>setSpeed(Number(event.target.value) as SimulationSpeed)}>
          <option value={.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option>
        </select>
      </label>
      <button type="button" className="secondary-action" onClick={reset}>Reset simulation</button>
    </div>
  </section>
}

function focus(agentId:string) {
  const studio=useStudio.getState()
  studio.selectRobot(agentId,false)
  studio.followRobot(null)
  studio.camera('focusRobot')
}
