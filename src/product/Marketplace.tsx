import {useEffect,useState} from 'react'
import {capabilityIds,type ExecutionSnapshot} from '../contracts/execution'
import {Icon} from '../ui/Icons'
import {tr} from '../ui/locale'
import {catalog,departments,officeFor,readiness,type Role} from './catalog'
import {arabic,t} from './language'
import {abilityInfo,Button,PageTitle} from './shared'

const colors=['#bb9bf9','#f694aa','#e991d9','#ffb980','#7bdcb9','#f3c76c','#8ebcff','#86dfcf','#f7b693','#8fbcff','#c9b7ff','#9ddef7']
const icon=(d:string)=>({engineering:'code',custom:'bot'} as Record<string,string>)[officeFor(d)]??officeFor(d)
export function Marketplace({snapshot,go,initial}:{snapshot:ExecutionSnapshot;go:(route:string)=>void;initial?:string}){
  const [query,search]=useState('')
  const [dept,filter]=useState('')
  const [ability,skill]=useState('')
  const [state,status]=useState('')
  const [connection,setConnection]=useState('')
  const [id,select]=useState(initial)
  useEffect(()=>{
    if(initial)document.querySelector('.market-list [aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  },[initial])
  const lang=arabic()?'ar':'en'
  const states={configure:t('Ready to configure','جاهز للإعداد'),partial:t('Partial support','دعم جزئي'),template:t('Template only','قالب فقط')}
  const rows=catalog.filter(r=>(!dept||r.department_id===dept)&&(!ability||r.abilities.some(a=>a===ability))&&
    (!state||readiness(r,snapshot).status===state)&&(!connection||(connection==='google'?r.abilities.some(a=>abilityInfo[a].google):r.abilities.every(a=>!abilityInfo[a].google)))&&
    [r.name.en,r.name.ar,r.responsibility[lang],...r.integration_candidates,...r.abilities.map(a=>tr(abilityInfo[a].label))].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const selected=rows.find(r=>r.template_id===id)??rows[0]
  const color=(role:Role)=>colors[departments.indexOf(role.department)]
  const result=selected&&readiness(selected,snapshot)
  return <>
    <PageTitle title={t('Workforce marketplace','سوق الموظفين')} subtitle={catalog.length+t(' templates · ',' قالباً · ')+departments.length+t(' departments · ',' قسماً · ')+snapshot.employees.length+t(' hired',' موظفين')}
      actions={<Button icon="plus" onClick={()=>go('employees/hire')}>{t('Custom hire','توظيف مخصص')}</Button>}/>
    <div className="market-filters">
      <input className="os-search" type="search" aria-label={t('Search templates','البحث في القوالب')} placeholder={t('Search roles, skills or integrations','ابحث عن دور أو مهارة أو تكامل')} value={query} onChange={e=>search(e.target.value)}/>
      <select className="os-search" aria-label={t('Department','القسم')} value={dept} onChange={e=>filter(e.target.value)}><option value="">{t('All departments','جميع الأقسام')}</option>
        {departments.map(d=><option key={d.id} value={d.id}>{d.name[lang]}</option>)}</select>
      <select className="os-search" aria-label={t('Ability','المهارة')} value={ability} onChange={e=>skill(e.target.value)}><option value="">{t('All abilities','جميع المهارات')}</option>
        {capabilityIds.map(a=><option key={a} value={a}>{tr(abilityInfo[a].label)}</option>)}</select>
      <select className="os-search" aria-label={t('Readiness','الجاهزية')} value={state} onChange={e=>status(e.target.value)}><option value="">{t('All readiness levels','كل مستويات الجاهزية')}</option>
        {Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
      <select className="os-search" aria-label={t('Integration','التكامل')} value={connection} onChange={e=>setConnection(e.target.value)}><option value="">{t('All connections','كل الاتصالات')}</option>
        <option value="google">Google · {snapshot.google&&!snapshot.google.revoked?t('Bound','مرتبط'):t('Missing','غير مرتبط')}</option>
        <option value="local">{t('No Google required','دون حساب جوجل')}</option></select>
    </div>
    <div className="market">
      <div className="market-list">
        {rows.map(r=><button key={r.template_id} className="os-person" aria-pressed={selected===r} onClick={()=>select(r.template_id)}>
          <span style={{color:color(r)}}><Icon name={icon(r.department_id)} size={25}/></span>
          <span><strong>{r.name[lang]}</strong><small>{r.department.name[lang]}</small></span>
          <small>{states[readiness(r,snapshot).status as keyof typeof states]}</small>
        </button>)}
        {!rows.length&&<p>{t('No matching roles. Change a filter or search term.','لا توجد نتائج. غيّر خيارات التصفية أو البحث.')}</p>}
      </div>
      {selected&&<aside className="wf-card market-detail" key={selected.template_id}>
        <div style={{color:color(selected)}}>{selected.department.name[lang]}</div>
        <h2>{selected.name[lang]}</h2><p>{selected.responsibility[lang]}</p>
        <Button kind="primary" icon="plus" onClick={()=>go('employees/hire/'+selected.template_id)}>{t('Configure hire','إعداد التوظيف')}</Button>
        <h3>{t('Recommended abilities · none granted','المهارات المقترحة · لا صلاحيات تلقائية')}</h3>
        {selected.abilities.map(a=><div className="market-skill" key={a}><Icon name={result.usable.includes(a)?'check':'alert'} size={18}/>
          <div><strong>{tr(abilityInfo[a].label)}</strong><small>{tr(abilityInfo[a].detail)}</small>
          {a.startsWith('company.')&&<small>{t('Local team plan requires a coordinator and coworkers who accept delegation.','تتطلب الخطة المحلية منسقاً وزملاء يقبلون التفويض.')}</small>}
          {!result.usable.includes(a)&&!a.startsWith('company.')&&<small className="wf-hint">{t('Setup required','الإعداد مطلوب')}</small>}</div></div>)}
        {snapshot.availability.model.status!=='available'&&<p>{t('AI unavailable. Granted local tools can run manually.','النموذج غير متاح. يمكن تشغيل الأدوات المحلية المصرح بها يدوياً.')}</p>}
        <h3>{t('Outside current scope','خارج النطاق الحالي')}</h3>
        <p>{t('Future connectors and operations are unavailable.','التكاملات والعمليات المستقبلية غير متاحة.')}</p>
        <div className="wf-tags">{[...selected.integration_candidates.filter(c=>!['Google Drive','Google Sheets','GitHub'].includes(c)),...selected.future_capability_candidates].map(k=><span dir="ltr" key={k}>{k}</span>)}</div>
      </aside>}
    </div>
  </>
}
