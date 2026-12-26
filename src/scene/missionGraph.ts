import {type Task,taskActive} from '../contracts/execution'

// Build just the persisted portion of the selected mission. The snapshot is
// bounded, so missing parents, children or receipts must stay unknown.
export function missionGraph(tasks:readonly Task[],taskId?:string) {
  const chosen=tasks.find(t=>t.taskId===taskId)??tasks.find(t=>taskActive(t.status))??tasks[0]
  const parent=chosen?.parentTaskId?tasks.find(t=>t.taskId===chosen.parentTaskId):chosen
  const delegates=parent?.events.filter(event=>event.type==='task.delegated')??[]
  const links=(parent?.childTaskIds??[]).flatMap((id,index)=>{
    const child=tasks.find(item=>item.taskId===id)
    const sent=delegates[index]
    if(!parent||!child||child.parentTaskId!==parent.taskId||child.companyId!==parent.companyId||!sent)return []
    const end=child.events.at(-1)
    const next=delegates[index+1]
    const receipt=child.status==='completed'&&end?.type==='task.completed'?
      parent.events.find(event=>event.type==='task.child-returned'&&event.cursor>end.cursor&&
        event.cursor>sent.cursor&&(!next||event.cursor<next.cursor)):undefined
    return [{child,sent,receipt,index}]
  })
  const family=tasks.filter(item=>item===parent||item===chosen||links.some(link=>link.child===item))
  function forEmployee(id:string) {
    if(chosen?.employeeId===id)return chosen
    return family.find(task=>task.employeeId===id&&taskActive(task.status))??family.find(task=>task.employeeId===id)
  }
  return {parent,links,family,forEmployee}
}
