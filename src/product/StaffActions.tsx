import {useState} from 'react'
import {executionAPI,useExecution} from '../app/executionClient'
import type {Employee,ExecutionSnapshot} from '../contracts/execution'
import {useStudio} from '../studio/store'
import {Button,errorText} from './shared'
import {t} from './language'

export function staffName(snapshot:ExecutionSnapshot,id:string){
  const active=snapshot.employees.find(e=>e.employeeId===id)
  if(!active){
    const former=snapshot.formerEmployees?.find(e=>e.employeeId===id)
    return (former?.name??id.slice(0,8))+t(' · removed',' · سابق')
  }
  return snapshot.employees.some(other=>other!==active&&other.name===active.name)?
    active.name+' · '+id.slice(0,8):active.name
}

export function StaffActions({person,afterRemoval}:{person:Employee;afterRemoval?:()=>void}) {
  const rooms=useStudio(s=>s.layout.departments)
  const [action,choose]=useState<'transfer'|'remove'|null>(null)
  const [destination,setDestination]=useState('')
  const [busy,wait]=useState(false)
  const [error,report]=useState('')
  const others=rooms.filter(r=>r.id!==person.departmentId)
  const target=others.find(r=>r.id===destination)
  async function confirm(){
    if(!action||busy||useExecution.getState().snapshot?.companyId!==person.companyId)return
    wait(true);report('')
    try{
      if(action==='remove')await executionAPI.removeEmployee(person.employeeId)
      else if(target)await executionAPI.transfer(person.employeeId,target.id)
      else return
      const snapshot=useExecution.getState().snapshot
      if(snapshot?.companyId!==person.companyId)return
      useStudio.getState().syncWorkforce(snapshot.employees)
      if(action==='remove')afterRemoval?.()
      else useStudio.getState().selectRobot(person.robotId,false)
      choose(null);setDestination('')
    }catch(err){report(errorText(err))}finally{wait(false)}
  }
  return <div className="os-team">
    {!action?<div className="wf-actions">
      {others.length>0&&<Button kind="quiet" onClick={()=>choose('transfer')}>{t('Transfer employee','نقل الموظف')}</Button>}
      <Button kind="quiet" onClick={()=>choose('remove')}>{t('Remove employee','إزالة الموظف')}</Button>
    </div>:<>
      {action==='transfer'?<label>{t('Transfer','نقل')} {person.name}
        <select className="os-search" value={destination} disabled={busy} onChange={e=>setDestination(e.target.value)}>
          <option value="" disabled>{t('Choose destination','اختر الوجهة')}</option>
          {others.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}
        </select>
      </label>:<p>{t('Remove','إزالة')} <strong>{person.name}</strong> · {person.employeeId.slice(0,8)}?
        {' '}{t('Their access and workstation will be removed. Task history and files will remain.','سيتم حذف الصلاحيات ومحطة العمل مع حفظ سجل المهام والملفات.')}</p>}
      {error&&<p className="wf-error" role="alert">{error}</p>}
      <div className="wf-actions">
        <Button disabled={busy} onClick={()=>{choose(null);report('')}}>{t('Cancel','إلغاء')}</Button>
        <Button kind={action==='remove'?'danger':'primary'} disabled={busy||action==='transfer'&&!target} onClick={()=>void confirm()}>
          {action==='remove'?t('Confirm removal','تأكيد الإزالة'):t('Confirm transfer','تأكيد النقل')}
        </Button>
      </div>
    </>}
  </div>
}
