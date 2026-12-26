import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useStudio } from '../studio/store'
import type { Department, RobotIdentity } from '../contracts/studio'
import { Icon } from './Icons'

function Modal({ title, close, children }: { title:string; close:()=>void; children:ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current
    node?.showModal()
    return () => node?.close()
  }, [])
  return <dialog ref={ref} className="display-dialog editor-dialog" aria-label={title}
    onCancel={event => {event.preventDefault(); close()}}
    onClick={event => {if (event.target === event.currentTarget) close()}}>
    <div className="dialog-body">
      <div className="heading-row"><h2>{title}</h2><button type="button" className="icon-button" aria-label={'Close '+title.toLowerCase()} onClick={close}><Icon name="close"/></button></div>
      {children}
    </div>
  </dialog>
}

export function DepartmentEditor({ department }: { department:Department }) {
  const [editor,setEditor] = useState<'edit'|'remove'|null>(null)
  const people=useStudio(s=>s.workforce)
  const update = useStudio(s => s.updateDepartment)
  const remove = useStudio(s => s.removeRoom)
  const notice = useStudio(s => s.notice)
  const [error,setError] = useState(false)
  const close = () => {setError(false);setEditor(null)}
  return <>
    <button type="button" className="edit-room" onClick={() => setEditor('edit')}><Icon name="edit" size={14}/>Edit department</button>
    {editor === 'edit' && <Modal title="Edit department" close={close}><form className="studio-form" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const value = (key:string) => String(fields.get(key) ?? '').trim()
      const accepted = update(department.id,{name:value('name'),accent:value('accent'),robot:people?undefined:{name:value('robot'),role:value('role'),activity:value('activity') as RobotIdentity['activity']}})
      if (accepted) close()
      else setError(true)
    }}>
      <label className="field-label">Room name<input name="name" defaultValue={department.name} required/></label>
      <label className="field-label">Accent color<input type="color" name="accent" defaultValue={department.accent}/></label>
      {!people&&<fieldset className="robot-fields"><legend className="instrument-label">Assigned robot</legend>
        <label className="field-label">Robot name<input name="robot" defaultValue={department.robot.name} required/></label>
        <label className="field-label">Robot role<input name="role" defaultValue={department.robot.role} required/></label>
        <label className="field-label">Simulated activity<select name="activity" defaultValue={department.robot.activity}>
          <option value="auto">Automatic</option><option value="typing">Typing</option><option value="reviewing">Reviewing</option><option value="thinking">Thinking</option>
        </select></label>
      </fieldset>}
      {error && notice && <p className="form-feedback" role="alert">{notice}</p>}
      <button className="primary-action" type="submit">Save changes</button>
      <button type="button" className="text-action destructive" disabled={people?.some(p=>p.departmentId===department.id)} onClick={() => setEditor('remove')}>Remove room</button>
    </form></Modal>}
    {editor === 'remove' && <Modal title="Remove room?" close={close}>
      <p className="dialog-copy">Remove {department.name} {!people&&'and its robot, '+department.robot.name+','} from the floor plan?</p>
      <div className="dialog-choices"><button className="secondary-action" onClick={() => setEditor('edit')}>Keep room</button><button className="danger-action" onClick={() => {if (remove(department.id)) close()}}>Confirm removal</button></div>
    </Modal>}
  </>
}

export function CompanyTools() {
  const [open,setOpen] = useState(false)
  const [reset,setReset] = useState(false)
  const [feedback,setFeedback] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const companyName = useStudio(s => s.layout.companyName)
  const rename = useStudio(s => s.setCompanyName)
  const exportLayout = useStudio(s => s.exportLayout)
  const importLayout = useStudio(s => s.importLayout)
  const resetCompany = useStudio(s => s.resetCompany)
  const close = () => { setOpen(false); setReset(false); setFeedback('') }
  function download() {
    const url = URL.createObjectURL(new Blob([exportLayout()],{type:'application/json'}))
    const link = document.createElement('a')
    link.href = url
    link.download = (companyName.replace(/[^\w -]/g,'').trim() || 'Company') + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <>
    <button type="button" className="icon-button" aria-label="Company settings" title="Company settings" onClick={()=>setOpen(true)}><Icon name="folder" size={17}/></button>
    {open && <Modal title="Company settings" close={close}>
      {reset ? <><h3>Reset company?</h3><p className="dialog-copy">Restore the starter floor plan, company name and robot assignments.</p>
        <div className="dialog-choices"><button className="secondary-action" onClick={()=>setReset(false)}>Keep company</button><button className="danger-action" onClick={()=>{resetCompany();close()}}>Confirm reset</button></div>
      </> : <>
        <form className="company-name-form" onSubmit={event=>{
          event.preventDefault()
          const name=String(new FormData(event.currentTarget).get('company') ?? '').trim()
          if(rename(name)) setFeedback('Company name saved.')
          else setFeedback(useStudio.getState().notice ?? 'Enter a company name.')
        }}>
          <label className="field-label">Company name<input name="company" required defaultValue={companyName}/></label><button type="submit" className="secondary-action">Save name</button>
        </form>
        <div className="layout-files"><h3 className="instrument-label">Layout file</h3><div className="dialog-choices">
          <button className="secondary-action" onClick={download}>Export JSON</button><button className="secondary-action" onClick={()=>file.current?.click()}>Import JSON</button>
        </div></div>
        <input hidden ref={file} type="file" accept=".json,application/json" aria-label="Import layout file" onChange={async event => {
          const source=event.currentTarget.files?.[0]
          event.currentTarget.value=''
          if(!source) return
          if(source.size>64*1024){setFeedback('Choose a company layout file under 64 KB.');return}
          try {
            if(importLayout(await source.text())) close()
            else setFeedback(useStudio.getState().notice ?? 'Layout could not be imported.')
          } catch {setFeedback('Could not read the selected file.')}
        }}/>
        {feedback && <p className="form-feedback" role="status">{feedback}</p>}
        <button type="button" className="text-action destructive" onClick={()=>setReset(true)}>Reset company</button>
      </>}
    </Modal>}
  </>
}
