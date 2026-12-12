import {outputKinds,type OutputKind,type Task} from '../src/contracts/execution.ts'

type Verdict='completed'|'needs-information'|'needs-permission'|'unsupported'|'partial'
export const outcomePolicy=`For the final response after using any tools, return only a JSON object with status, summary, and requiredOutputs. Status must be completed, needs-information, needs-permission, unsupported, or partial. If essential information is missing, use needs-information and ask one concise question in summary. If a granted account or ability is missing, say which in needs-permission. If an output format or action is unavailable, explain and offer a genuinely supported alternative in unsupported. Use partial when only some of the goal was met. requiredOutputs is an array, in English, listing all requested verifiable outputs (only report, poster, reel, drive-upload, sheets-read, calculation). Include requested outputs even if their tools failed or were unavailable. Report means a plain-text file and uploads require exact human approval. Do not count conversation text as an artifact. Only report completed when the requested results have been delivered.`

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
const negative=/\b(?:do not|don['’]t|without|no files|avoid)\b|(?:لا تعمل|لا تنشئ|لا ترفع|بدون)/iu
const conditional=/\b(?:only if|provided that|if it fits)\b|(?:فقط إذا|بس إذا|إذا .*ضمن)/iu
const artifacts:readonly [OutputKind,RegExp][]=[
  ['report',/\b(?:report|text file|txt file)\b|تقرير/iu],
  ['poster',/\b(?:posters?|png)\b|بوستر|ملصق|اعمل بوست/iu],
  ['reel',/\b(?:reel|video|mp4)\b|ريل|فيديو/iu],
  ['drive-upload',/\bupload\b|ارفع/iu],
  ['calculation',/\b(?:calculator|verified calculation)\b|استخدم الحاسبة/iu],
]

export function explicitOutputs(prompt:string):OutputKind[] {
  // The owner can also specify deliverables directly. Conditional outputs are
  // interpreted by the model because fulfillment depends on the tool results.
  if(negative.test(prompt)||conditional.test(prompt))return []
  return [...new Set(prompt.split(/[.!?;\n]+/u).flatMap(clause=>directive.test(clause)
    ?artifacts.filter(([,pattern])=>pattern.test(clause)).map(([kind])=>kind):[]))]
}

export function explicitUnsupported(prompt:string) {
  return !negative.test(prompt)&&!conditional.test(prompt)&&directive.test(prompt)&&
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
  report:'documents-productivity.draft-document',poster:'media-production.render-design',reel:'media-production.compose-reel',
  'drive-upload':'google-drive.upload-artifacts','sheets-read':'google-sheets.read-range',calculation:'data-bi.calculate-metric',
}

export function missingOutputs(expected:readonly OutputKind[],tasks:readonly Task[]) {
  const artifacts=tasks.flatMap(task=>task.artifacts)
  const receipts=tasks.flatMap(task=>task.receipts)
  const verified=tasks.flatMap(task=>task.remoteFiles??[])
  return expected.filter(kind=>{
    if(kind==='drive-upload') {
      return !verified.length||!receipts.some(receipt=>receipt.operationId===outputCapability[kind])||
        artifacts.some(item=>expected.includes(item.kind)&&!verified.some(file=>file.digest===item.digest))
    }
    if(kind==='sheets-read'||kind==='calculation')return !receipts.some(receipt=>receipt.operationId===outputCapability[kind])
    return !artifacts.some(item=>item.kind===kind&&receipts.some(receipt=>receipt.operationId===outputCapability[kind]&&
      receipt.artifactRefs.includes(item.artifactId)))
  })
}
