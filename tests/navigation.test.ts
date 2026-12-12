import { describe,expect,it } from 'vitest'
import { attachments } from '../src/studio/attachments'
import { buildNavigation,findRoute } from '../src/studio/navigation'
import { departments } from '../src/studio/templates'
import { instantiateDepartment,defaultLayout } from '../src/studio/layout'

describe('furniture-aware navigation',()=>{
  it.each(departments.map(t=>[t.id,t] as const))('connects %s at every authored port',(_,template)=>{
    for(const [index,attachment] of attachments.entries()){
      const layout={...defaultLayout(),departments:[instantiateDepartment(template,attachment.id,'actor'+index)]}
      const graph=buildNavigation(layout)
      for(const goal of ['hub:meeting:1','hub:meeting:2','hub:lounge:0','hub:lounge:1']){
        const route=findRoute(graph,'actor'+index+':desk',goal)
        if(!route) console.log(template.id,index,JSON.stringify(goal),graph.edges.get('actor0:desk'),graph.edges.get(goal),findRoute(graph,'actor0:desk','hub:meeting:1')?.length,findRoute(graph,'actor0:desk','hub:lounge:0')?.length)
        expect(route,attachment.id+' → '+goal).not.toBeNull()
        expect(route?.at(-1)?.id).toBe(goal)
        if(route)for(let i=1;i<route.length;i++) expect(graph.edges.get(route[i-1].id)).toContain(route[i].id)
      }
    }
  })
  it('removes the department and both ends of the connection',()=>{
    const graph=buildNavigation({...defaultLayout(),departments:[]})
    expect([...graph.nodes.values()].every(n=>n.roomId==='hub'&&n.kind!=='portal')).toBe(true)
    expect(findRoute(graph,'engineering:desk','hub:lounge:0')).toBeNull()
  })
})
