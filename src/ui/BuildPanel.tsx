import { attachments } from '../studio/attachments'
import { departments } from '../studio/templates'
import { useStudio } from '../studio/store'
import type { CSSProperties } from 'react'
import type { SlotId, TemplateId } from '../contracts/studio'
import { Icon } from './Icons'

export const templateIcon: Record<TemplateId, string> = {
  engineering: 'code', strategy: 'strategy', marketing: 'marketing', support: 'support', finance: 'finance', custom: 'build',
}

export function BuildPanel() {
  const layout = useStudio(s => s.layout)
  const draft = useStudio(s => s.draft)
  const chooseSlot = useStudio(s => s.chooseSlot)
  const chooseTemplate = useStudio(s => s.chooseTemplate)
  const confirm = useStudio(s => s.confirmBuild)
  const cancel = useStudio(s => s.closePreview)
  const openSlots = attachments.filter(slot => !layout.departments.some(room => room.slot === slot.id))
  const chosen = departments.find(template => template.id === draft?.templateId)

  return <section className="inspect-body build-panel">
    <h2>Expansion port</h2>
    {openSlots.length === 0 ? <p className="room-subtitle">All ground-floor connections are occupied.</p> : <>
      <label className="field-label">Hub connection
        <select value={draft?.slot ?? ''} onChange={event => chooseSlot(event.target.value as SlotId)}>
          <option value="" disabled>Choose a connection</option>
          {openSlots.map(slot => <option key={slot.id} value={slot.id}>{slot.label}</option>)}
        </select>
      </label>
      {draft && <fieldset className="template-options"><legend className="instrument-label">Department template</legend>
        {departments.map(template => <button type="button" key={template.id} aria-pressed={chosen?.id === template.id} onClick={() => chooseTemplate(template.id)} style={{'--option-accent': template.accent} as CSSProperties}>
          <span className="template-icon"><Icon name={templateIcon[template.id]} size={17}/></span><span>{template.name}</span>{chosen?.id === template.id && <Icon name="check" size={13}/>}
        </button>)}
      </fieldset>}
      {chosen && <div className="build-summary">
        <small className="instrument-label">Placement preview</small>
        <p>{chosen.description}</p>
        <span><Icon name="bot" size={14}/>{chosen.robotName} · {chosen.role}</span>
      </div>}
      <button type="button" disabled={!chosen} className="primary-action" onClick={confirm}><Icon name="plus" size={15}/>Confirm build</button>
    </>}
    <button type="button" className="text-action" onClick={cancel}>Cancel build</button>
  </section>
}
