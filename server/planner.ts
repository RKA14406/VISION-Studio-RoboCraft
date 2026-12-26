import {capabilityCatalog,type CapabilityId,type CompanyProfile,type Employee,type MissionPlan,type PlanInput,type ToolArgs} from '../src/contracts/execution.ts'
import {github} from '../src/contracts/business.ts'
import {authorizedOperations} from './capabilities.ts'
import {hash} from './storage.ts'
import {object,RequestError,toolArgs} from './validation.ts'

export function brief(value:unknown):PlanInput{
  const extended=value&&typeof value==='object'&&Object.hasOwn(value,'strategy')
  const {objective,source,strategy}=object(value,extended?['objective','source','strategy']:['objective','source'])
  if(extended&&(strategy!=='model'||source!==''))throw new RequestError('Unknown route or unexpected model input.')
  if(typeof objective!=='string'||!objective.trim()||objective.length>1000||typeof source!=='string'||source.length>6000||
    (source+objective).includes('\0'))throw new RequestError('Provide an objective and optional supporting data.')
  return {objective:objective.trim(),source:source.trim(),...(extended?{strategy:'model' as const}:{})}
}
const research='knowledge-management.retrieve-knowledge'
const cost='data-bi.calculate-metric'
const poster='media-production.render-design'
const reel='media-production.compose-reel'
const calendar='marketing.calendar'
const report='documents-productivity.draft-document'
const rules:[CapabilityId,RegExp][]=[
  [github,/github|غيت هب/i],
  [research,/research|company (knowledge|facts|profile)|look up|بحث|ابحث|معرفة الشركة|بيانات الشركة/i],
  [cost,/calculat|cost|price of|احسب|تكلفة|تكاليف|\d\s*[x×]\s*\d/i],
  ['data.analyze',/analy[sz]e (?:the )?(?:spreadsheet|csv|table)|تحليل الجدول/i],
  ['data.chart',/\bchart\b|bar graph|مخطط بياني/i],
  ['finance.variance',/compare.{0,18}budget|budget variance|مقارنة الميزانية/i],
  ['finance.margin',/margin|هامش الربح/i],
  ['documents.invoice',/invoice|فاتورة/i],
  ['operations.schedule',/task schedule|schedule tasks|جدول المهام/i],
  ['customer.triage',/triage|classify inquiries|صنف|تصنيف/i],
  ['engineering.types',/typescript|تايب سكريبت/i],
  ['data.import-csv',/import csv|csv to json|استيراد CSV/i],
  ['data.export-csv',/export csv|json to csv|تصدير CSV/i],
  [calendar,/content calendar|campaign calendar|خطة محتوى|تقويم المحتوى/i],
  [poster,/poster|ملصق|بوستر/i],[reel,/\breel\b|video|فيديو/i],
  ['documents.pdf',/\bpdf\b/i],[report,/report|briefing|تقرير/i],
]
function amounts(text:string){
  const normalized=text.toLowerCase().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/٫/g,'.')
  const units=normalized.match(/(?:^|\s)(\d{1,3})\s*(?:[a-z\u0600-\u06ff ]{0,32}?\s+)?(?:at|each at|[×x@]|بسعر|بـ?)\s*(\d+(?:\.\d{1,3})?)(?![.\d])/u)
  const fixed=normalized.match(/(?:plus|\+|زائد|إضافة)\s*(\d+(?:\.\d{1,3})?)(?![.\d])/)
  if(!units||/(?:plus|\+|زائد|إضافة)/.test(normalized)&&!fixed||/[$€£]|usd|eur|gbp|دولار|دينار كويتي/.test(normalized))
    throw new RequestError('Use JOD, for example “Calculate 6 units at 2.50 JOD plus 3 JOD”.')
  return {quantity:Number(units[1]),unitCostMinor:Math.round(Number(units[2])*1000),fixedCostMinor:Math.round(Number(fixed?.[1]??0)*1000)}
}
export function planMission(input:PlanInput,companyId:string,company:CompanyProfile|null|undefined,staff:Employee[],media:boolean):MissionPlan{
  const text=input.objective
  if(/whatsapp|gmail|google|drive|sheets|واتساب|جوجل|درايف/i.test(text))
    throw new RequestError('This planner cannot access that service. Check Connections and authorized employee tools, or supply local data.',409)
  if(/\b(send|publish|buy|order|sell|post|transfer|delete|web|online|competitor|email|pay|deploy|scrape|upload|download|book|cancel|trade)\b|انشر|أرسل|ارسل|احذف|الإنترنت|ادفع|حوّل|منافس/i.test(text))
    throw new RequestError('Unsupported action. Request a local draft or research your company records only.',409)
  const operations=rules.filter(([id,re])=>re.test(text)&&!(id===report&&/pdf/i.test(text))).map(([id])=>id)
  if(!operations.length)throw new RequestError('No supported operation identified. Try company research, a cost calculation, a PDF report or a chart.',409)
  if(operations.length>6)throw new RequestError('Split the objective into missions of up to six steps.',409)
  if(operations.includes(github)&&operations.length>1)throw new RequestError('Review GitHub as a separate, single approved request.',409)
  if(operations.includes(research)&&(!company||!company.knowledge&&!company.description))throw new RequestError('Add approved company facts in Company details first.',409)
  if(!media&&operations.some(id=>id===poster||id===reel))throw new RequestError('Local rendering is unavailable.',409)
  const people=staff.map(e=>({...e,grantedCapabilities:authorizedOperations(e,{media})})).sort((a,b)=>a.grantedCapabilities.length-b.grantedCapabilities.length||a.employeeId.localeCompare(b.employeeId))
  const multi=operations.length>1
  const leads=people.filter(p=>multi?p.grantedCapabilities.includes('company.discover-employees')&&p.grantedCapabilities.includes('company.delegate-task'):
    p.grantedCapabilities.includes(operations[0]))
  const canTake=(p:Employee,id:CapabilityId,lead:Employee)=>authorizedOperations(p,{media,delegator:multi?lead:undefined}).includes(id)
  const lead=leads.find(l=>operations.every(id=>people.some(p=>canTake(p,id,l))))??leads[0]
  if(!lead&&multi)throw new RequestError('Give a coordinator both Find coworkers and Delegate work, and enable collaboration on specialists.',409)
  const selected=new Set<string>()
  const steps=operations.map(operationId=>{
    const eligible=people.filter(p=>canTake(p,operationId,lead))
    const employee=eligible.find(p=>!selected.has(p.employeeId))??eligible[0]
    if(!employee)throw new RequestError('Missing '+(multi?'collaborating ':'')+'employee with access to '+capabilityCatalog[operationId].label+'. Review employee abilities.',409)
    selected.add(employee.employeeId)
    return {employeeId:employee.employeeId,operationId,approval:employee.approvalPolicies.includes(operationId)||lead.approvalPolicies.includes(operationId)||operationId===github}
  })
  const plan={...input,leadId:lead.employeeId,steps,digest:hash(JSON.stringify([companyId,company,staff,input,steps]))}
  // Check input completeness and primitive bounds before allowing owner review.
  for(const step of steps)stepArgs(plan,step.operationId,[],company?.name??'')
  return plan
}

export type ReturnValue={id:CapabilityId;result:string;name:string;file?:string;digest?:string;draft?:string}
export function stepArgs(plan:MissionPlan,id:CapabilityId,results:ReturnValue[],company:string):ToolArgs{
  const {objective,source}=plan
  const title=(objective.match(/["“«]([^"”»\n]{1,65})["”»]/)?.[1]??company) || objective.slice(0,65)
  const date=objective.match(/\b20\d\d-\d\d-\d\d\b/)?.[0]
  const clean=(s:string)=>s.replace(/[{}\\\p{Cc}\p{Cf}|]/gu,' ').trim().slice(0,65)
  const finding=results.find(r=>r.id===research)?.result.split('\n').at(-1)
  const amount=results.find(r=>r.id===cost)?.result.match(/\(([^)]*JOD)\)/)?.[1]
  const message=clean(finding||source||objective)
  const feed=results.map(item=>item.name+' · '+capabilityCatalog[item.id].label+'\n'+item.result+(item.file?'\n'+item.file+' · SHA-256 '+item.digest:'')).join('\n\n')
  let args:ToolArgs
  if(id===research)args={query:objective.slice(0,140)}
  else if(id===cost)args=amounts(objective)
  else if(id===calendar){
    if(!date)throw new RequestError('Include a start date for your content calendar (YYYY-MM-DD).')
    args={title,source:date+'\nPreview | '+clean(title)+'\nFeature | '+message+'\nRecap | '+(amount?'Budget review · '+amount:clean(company||title))}
  }else if(id===poster||id===reel){
    const draft=results.find(r=>r.id===calendar)?.draft?.split('Feature | ')[1]?.split('\n')[0]
    args={title:clean(title),caption:draft||message,endCaption:clean(company||title)}
  }else if(id===report||id==='documents.pdf'){
    if(!source&&plan.steps.length===1)throw new RequestError('Add report content under Supporting data, or request company research first.')
    const body=[objective,source,feed].filter(Boolean).join('\n\n')
    args=id===report?{title,body}:{title,source:body}
  }else if(id===github)args={title,source:source||objective.match(/(?:^|\s)([\w-]+\/[\w.-]+)/)?.[1]||''}
  else {
    if(!source)throw new RequestError('Add the input for '+capabilityCatalog[id].label+' under Supporting data.')
    args={title,source}
  }
  return toolArgs(id,args)
}
