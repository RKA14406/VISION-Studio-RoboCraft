import {outputKinds,businessOutputs,type OutputKind,type Task} from '../src/contracts/execution.ts'

type Verdict='completed'|'needs-information'|'needs-permission'|'unsupported'|'partial'
export const outcomePolicy=`For the final response after using any tools, return only a JSON object with status, summary, and requiredOutputs. Status must be completed, needs-information, needs-permission, unsupported, or partial. If essential information is missing, use needs-information and ask one concise question in summary. If a granted account or ability is missing, say which in needs-permission. If an output format or action is unavailable, explain and offer a genuinely supported alternative in unsupported. Use partial when only some of the goal was met. requiredOutputs is an array, in English, listing all requested verifiable outputs (only ${outputKinds.join(', ')}). Include requested outputs even if their tools failed or were unavailable. Use pdf for a PDF report and report only for a plain-text file. Use the exact output names above. Drive uploads must reference files from your own tool receipts and require exact human approval. Do not count conversation text as an artifact. Only report completed when the requested results have been delivered.`

export function parseOutcome(value:string) {
  try {
    const row=JSON.parse(value.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi,''))
    const statuses:Verdict[]=['completed','needs-information','needs-permission','unsupported','partial']
    if(!row||!statuses.includes(row.status)||typeof row.summary!=='string'||!row.summary.trim()||
      !Array.isArray(row.requiredOutputs)||row.requiredOutputs.some((item:OutputKind)=>!outputKinds.includes(item)))return null
    return {status:row.status as Verdict,summary:row.summary.trim().slice(0,2000),outputs:row.requiredOutputs as OutputKind[]}
  } catch {return null}
}

const directive=/\b(create|generate|make|draft|prepare|write|produce|render|compose|deliver|download|upload|export|save|attach|need|want)\b|(?:اعمل|أنشئ|انشئ|جهز|حضّر|جهّز|ولّد|اكتب|احفظ|ارفع|أرفق|ملف)/iu
const lookup=/\b(?:inspect|check|calculate|compare|retrieve|read|look up|analyze|classify|triage|extract|import)\b|اقرأ|تحقق|احسب|قارن/iu
const lookupOutputs=new Set<OutputKind>(['github-read','knowledge','sheets-read','variance','margin','calculation','analysis','triage','evidence','csv-import'])
const negative=/\b(?:do not|don['’]t|without|no files|avoid)\b|(?:لا تعمل|لا تنشئ|لا ترفع|بدون)/iu
const conditional=/\b(?:only if|provided that|if it fits)\b|(?:فقط إذا|بس إذا|إذا .*ضمن)/iu
const artifacts:readonly [OutputKind,RegExp][]=[
  ['knowledge',/\b(?:company (?:knowledge|facts|records)|approved facts)\b|معرفة الشركة/iu],
  ['sheets-read',/\bgoogle sheets\b|جداول جوجل/iu],
  ['pdf',/\bpdf\b/iu],['chart',/\bchart\b|مخطط بياني/iu],
  ['invoice',/\binvoice\b|فاتورة/iu],['calendar',/\bcontent calendar\b|تقويم المحتوى/iu],
  ['schedule',/\btask schedule\b|جدول المهام/iu],['types',/\btypescript (types|interface)\b/iu],
  ['github-read',/\bgithub\b|غيت هب/iu],
  ['csv-import',/\bimport csv\b/iu],['csv-export',/\bexport (?:as |to )?csv\b/iu],
  ['analysis',/\b(?:spreadsheet analysis|analyze (?:the )?(?:table|spreadsheet|csv))\b/iu],
  ['evidence',/\bextract (?:cited )?evidence\b/iu],['triage',/\b(?:triage|classify) (?:customer )?(?:inquiries|messages)\b/iu],
  ['variance',/\bbudget variance\b/iu],['margin',/\bpricing margin[s]?\b/iu],
  ['report',/\b(?:report|text file|txt file)\b|تقرير/iu],
  ['poster',/\b(?:posters?|png)\b|بوستر|ملصق|اعمل بوست/iu],
  ['reel',/\b(?:reel|video|mp4)\b|ريل|فيديو/iu],
  ['drive-upload',/\bupload\b|ارفع/iu],
  ['calculation',/\b(?:calculator|verified calculation)\b|استخدم الحاسبة/iu],
]

export function explicitOutputs(prompt:string):OutputKind[] {
  // The owner can also specify deliverables directly. Conditional outputs are
  // interpreted by the model because fulfillment depends on the tool results.
  if(conditional.test(prompt))return []
  return [...new Set(prompt.split(/[.!?;\n]+/u).flatMap(clause=>!negative.test(clause)&&(directive.test(clause)||lookup.test(clause))
    ?artifacts.filter(([kind,pattern])=>(directive.test(clause)||lookupOutputs.has(kind))&&pattern.test(clause)&&!(kind==='report'&&/\bpdf\b/i.test(clause)&&!/\b(?:plain[- ]text|text file|txt)\b/i.test(clause))).map(([kind])=>kind):[]))]
}

// Explicit collaboration is a delivery constraint. The model still selects the workers and tasks.
export function requestedCoworkers(prompt:string){
  const positive=prompt.split(/[.!?;\n]+/u).filter(clause=>!negative.test(clause)).join(' ')
  if(!/\b(?:delegate|collaborate|work with (?:a |your |our )?(?:colleague|team|coworker))\b|فوّض|تعاون مع/iu.test(positive))return 0
  const count=positive.match(/\b(two|three|four|five|six|\d+) (?:different |distinct )?(?:specialists|employees|coworkers|colleagues)\b/i)?.[1]?.toLowerCase()
  return count==='two'?2:count==='three'?3:count==='four'?4:count==='five'||count==='six'?5:count?Number(count):1
}

export function explicitUnsupported(prompt:string,canPDF=false) {
  return (!canPDF||/docx|pptx|xlsx/i.test(prompt))&&!negative.test(prompt)&&!conditional.test(prompt)&&directive.test(prompt)&&
    /\b(?:as\s+(?:an?\s+)?|(?:a|an|the)\s+)(?:pdf|docx|pptx|xlsx)\b|\b(?:pdf|docx|pptx|xlsx)\s+(?:file|report|document)\b|(?:ملف|بصيغة)\s*(?:pdf|docx|pptx|xlsx)/iu.test(prompt)
}

export function missingObjective(prompt:string) {
  const normalized=prompt.trim().replace(/\s+/g,' ').replace(/^(?:please|kindly)\s+/i,'')
  const placeholder=/^(?:do (?:a|the|that|this) thing(?: we discussed)?|do it|handle it|help(?: me)?|do what we discussed)[.!?]*(?:\s*ask if you need anything(?: before taking action)?[.!?]*)?$/i
  if(placeholder.test(normalized))return 'What should I do, and what result would you like to receive?'
  if(/^(?:اعمل(?:لي)? (?:شي|شغلة)|ساعدني|نفّذ اللي حكينا عنه)[.!؟?]*$/u.test(normalized))
    return 'ما المهمة التي تريدني أن أنفّذها، وما النتيجة المطلوبة؟'
  return null
}

export const outputCapability:Record<OutputKind,Task['receipts'][number]['operationId']>={
  ...businessOutputs,knowledge:'knowledge-management.retrieve-knowledge',report:'documents-productivity.draft-document',poster:'media-production.render-design',reel:'media-production.compose-reel',
  'drive-upload':'google-drive.upload-artifacts','sheets-read':'google-sheets.read-range',calculation:'data-bi.calculate-metric',
}

export function missingOutputs(expected:readonly OutputKind[],tasks:readonly Task[]) {
  const expectedOperations=new Set(expected.map(kind=>outputCapability[kind]))
  const artifacts=tasks.flatMap(task=>task.artifacts.filter(a=>task.receipts.some(r=>
    expectedOperations.has(r.operationId)&&r.artifactRefs.includes(a.artifactId))))
  const receipts=tasks.flatMap(task=>task.receipts)
  return expected.filter(kind=>{
    if(kind==='drive-upload') {
      const uploads=tasks.filter(task=>task.remoteFiles?.length&&task.receipts.some(receipt=>receipt.operationId===outputCapability[kind]))
      return !uploads.length||artifacts.some(item=>!uploads.some(task=>task.taskId===item.taskId&&
        task.remoteFiles?.some(file=>file.digest===item.digest&&file.sizeBytes===item.sizeBytes)))
    }
    if(kind==='knowledge'||kind==='sheets-read'||kind==='calculation')return !receipts.some(receipt=>receipt.operationId===outputCapability[kind])
    return !tasks.some(task=>task.receipts.some(receipt=>receipt.operationId===outputCapability[kind]&&
      task.artifacts.some(item=>item.taskId===task.taskId&&item.companyId===task.companyId&&
        item.sizeBytes>0&&receipt.artifactRefs.includes(item.artifactId))))
  })
}
