import {randomUUID} from 'node:crypto'
import type {Employee,Task,ExecutionEventType,CapabilityId,Artifact} from '../src/contracts/execution.ts'
import {brand,customer,dinars,mailbox,stageNames,departments} from '../src/contracts/project.ts'
import type {Project,Department,Stage} from '../src/contracts/project.ts'
import {ExecutionStorage,hash} from './storage.ts'
import {RequestError,identifier,object} from './validation.ts'
import {runTool} from './tools.ts'
import {constraints,generate,plan,price,schedule,rates,projectModel,type Ask} from './projectModel.ts'
import {produce,deliver} from './projectOutput.ts'

const now=()=>new Date().toISOString()
const required:Record<Department,CapabilityId[]>={
  strategy:['company.delegate-task','company.discover-employees','knowledge-management.retrieve-knowledge'],
  engineering:['documents-productivity.draft-document'],finance:['data-bi.calculate-metric','knowledge-management.retrieve-knowledge'],
  marketing:['media-production.render-design','documents-productivity.draft-document'],support:['documents-productivity.draft-document']}
const hasExtra=(p:Project)=>p.selected?.find(k=>k==='photo'||k==='training')
function team(store:ExecutionStorage,company:string,members?:Project['members']){
  const staff=store.employees(company)
  return Object.fromEntries((Object.keys(required) as Department[]).map(key=>{
    const employee=staff.find(row=>row.departmentId==='madar-'+key&&(!members||row.employeeId===members[key])&&
      row.runtimeAdapter==='ollama-local'&&row.model===projectModel&&(key==='strategy'||row.acceptsDelegation)&&
      required[key].every(id=>row.grantedCapabilities.includes(id)&&!row.approvalPolicies.includes(id)))
    if(!employee)
      throw new RequestError('تحقّق من صلاحيات وموافقة الموظف في قسم '+departments[key]+'.',409)
    return [key,employee]
  })) as Record<Department,Employee>
}
function newTask(e:Employee,label:string,parent?:Task):Task{
  return {taskId:randomUUID(),companyId:e.companyId,employeeId:e.employeeId,robotId:e.robotId,label,
    status:'running',createdAt:now(),updatedAt:now(),events:[],usage:{requests:0,inputTokens:0,outputTokens:0,estimatedMicrousd:0,unconfirmedMicrousd:0},
    model:{runtimeAdapter:'ollama-local',id:projectModel},mode:'model',receipts:[],approval:null,decisions:[],artifacts:[],result:null,error:null,
    parentTaskId:parent?.taskId,rootTaskId:parent?.taskId}
}
function digest(t:Task){
  return hash(JSON.stringify([t.companyId,t.taskId,t.label,{...t.project,review:undefined},t.artifacts]))
}
function note(t:Task,operationId:CapabilityId,result:string,args?:Task['receipts'][number]['args']){
  t.receipts.push({operationId,elapsedMs:0,result,artifactRefs:[],args})
}
export class ClientProjects {
  store:ExecutionStorage
  controllers=new Map<string,AbortController>()
  constructor(store:ExecutionStorage){this.store=store}
  event(t:Task,type:ExecutionEventType,summary:string,initial?:{request:string;fingerprint:string}){
    this.store.transaction(()=>{
      const cursor=this.store.cursor(t.companyId)
      t.updatedAt=now()
      t.events.push({schemaVersion:1,eventId:t.companyId+'.'+cursor,companyId:t.companyId,taskId:t.taskId,
        correlationId:t.rootTaskId??t.taskId,cursor,occurredAt:t.updatedAt,employeeId:t.employeeId,robotId:t.robotId,
        executionMode:'model',type,summary,artifactRefs:type==='artifact.created'?t.artifacts.map(a=>a.artifactId):[]})
      if(initial)this.store.createTask(t,initial.request,initial.fingerprint)
      else this.store.updateTask(t)
    })
  }
  start(company:string,value:unknown){
    const data=object(value,['goal','requestId'])
    const request=identifier(data.requestId)
    if(typeof data.goal!=='string'||data.goal.length>480||/https?:|@|sk-|[<>]|\d{7}/i.test(data.goal))throw new RequestError('استخدم بيانات تجريبية فقط.')
    const brief=constraints(data.goal)
    const fingerprint=hash(JSON.stringify(['project',brief]))
    const old=this.store.byRequest(company,request)
    if(old){if(old.fingerprint!==fingerprint)throw new RequestError('تعارض في الطلب.',409);return old.task}
    if(this.store.hasActiveTask(company))throw new RequestError('هناك مهمة قيد العمل.',409)
    const staff=team(this.store,company)
    const root=newTask(staff.strategy,data.goal)
    root.project={stage:'planning',brief,model:projectModel,destination:mailbox,history:[],
      members:Object.fromEntries(Object.entries(staff).map(([k,v])=>[k,v.employeeId])) as Project['members']}
    this.event(root,'task.queued','استلام طلب العميل',{request,fingerprint})
    this.run(root,staff);return root
  }
  decide(company:string,id:string,value:unknown){
    const {reference,action}=object(value,['reference','action'])
    const t=this.store.task(company,id),p=t?.project
    if(!t||!p||!p.review||t.status!=='approval'||p.review.digest!==reference||digest(t)!==reference||this.controllers.has(id))
      throw new RequestError('تغيّر الطلب أو سبق اتخاذ القرار.',409)
    if(typeof action!=='string'||!['accept','decline','remove'].includes(action)||action==='remove'&&(p.stage!=='scope'||!hasExtra(p)))throw new RequestError('قرار غير متاح.')
    if(action!=='decline'&&p.review.until<Date.now())throw new RequestError('انتهت صلاحية القرار، ارفض الطلب وأعد إرساله.',409)
    const staff=action==='decline'?null:team(this.store,company,p.members)
    p.history.push({stage:p.stage,action,digest:p.review.digest,at:now()})
    delete p.review
    if(!staff){
      p.stage='stopped';t.status='cancelled';t.result='أوقف المالك المشروع. لم يُرسل شيء.'
      this.event(t,'task.cancelled',t.result);return
    }
    t.status='running'
    p.stage=p.stage==='plan'?'costing':p.stage==='scope'?(action==='remove'?'revising':'copy'):p.stage==='creative'?'producing':'sending'
    this.event(t,action==='remove'?'approval.rejected':'approval.granted',action==='remove'?'حذف الخدمة الإضافية وإعادة التسعير':'اعتمد المالك الخطوة المحدّدة')
    this.run(t,staff)
  }
  review(t:Task,stage:Stage){
    const p=t.project!;p.stage=stage;t.status='approval'
    p.review={until:Date.now()+30*60_000,digest:digest(t)}
    this.event(t,'approval.required',stageNames[stage])
  }
  run(t:Task,staff:Record<Department,Employee>){
    const controller=new AbortController()
    this.controllers.set(t.taskId,controller)
    void this.advance(t,staff,controller.signal).catch(err=>{
      t.status='failed'
      t.error=err instanceof Error&&/^[ء-ي]/.test(err.message)?err.message:'لم تنجح الخطوة. راجع خدمة النموذج وأدوات الشركة قبل إعادة المحاولة.'
      t.project!.stage='stopped';t.project!.error=t.error;delete t.project!.review
      this.event(t,'task.failed',t.error)
    }).finally(()=>this.controllers.delete(t.taskId))
  }
  async advance(t:Task,staff:Record<Department,Employee>,signal:AbortSignal){
    const p=t.project!,b=p.brief!,company=this.store.company(t.companyId)!
    const job=async (key:Department,work:(task:Task,ask:Ask)=>Promise<string>)=>{
      const employee=staff[key]
      const objective=p.plan?.steps.find(row=>row.team===key)?.objective??stageNames[p.stage]
      const child=key==='strategy'?t:newTask(employee,objective,t)
      if(child!==t){
        t.status='waiting';(t.childTaskIds??=[]).push(child.taskId)
        this.event(child,'task.received',objective,{request:child.taskId,fingerprint:hash(objective)})
        this.event(t,'task.delegated',departments[key]+' · '+objective)
      }
      try{
        const ask:Ask=async (context,fields)=>{
          this.event(child,'model.requested','تحليل المعطيات وصياغة النتيجة')
          const out=await generate(child,employee,objective+'\n'+context,fields,signal)
          this.event(child,'model.completed','اكتملت استجابة النموذج المحلي')
          return out
        }
        const result=await work(child,ask)
        signal.throwIfAborted()
        if(child!==t){
          child.result=result;child.status='completed';this.event(child,'task.completed',result)
          t.status='running';note(t,'company.delegate-task',result,{employeeId:employee.employeeId,objective})
          this.event(t,'task.child-returned',departments[key]+' · '+result)
        }
      }catch(e){
        if(child!==t){child.status='failed';child.error='لم تكتمل المهمة';this.event(child,'task.failed',child.error)}
        throw e
      }
    }
    if(p.stage==='planning'){
      await job('strategy',async (task,ask)=>{
        const facts=await runTool('knowledge-management.retrieve-knowledge',{query:'*'},staff.strategy,signal,company)
        note(task,'knowledge-management.retrieve-knowledge',facts.result)
        note(task,'company.discover-employees',Object.values(staff).map(x=>x.role).join(' · '))
        p.plan=await plan((q,f)=>ask(facts.result.slice(0,480)+'\n'+q,f),b)
        return p.plan.summary
      })
      return this.review(t,'plan')
    }
    if(p.stage==='costing'||p.stage==='revising'){
      const extra=hasExtra(p)
      if(p.stage==='revising'&&extra){
        const removed=p.rates!.find(x=>x.code===extra)!.name
        p.previous={removed,total:p.total!,plan:p.plan!}
        await job('strategy',async (_,ask)=>{
          p.plan=await plan(ask,b,'حذف بند '+removed+' واعتماد صور العميل فقط. حدّث تعليمات التسويق والمالية. لا تعرض البند المحذوف.')
          return p.plan.summary
        })
      }
      for(const {team:key} of p.plan!.steps){
        if(key==='engineering'&&!p.technical)await job(key,async (child,ask)=>{
          const x=await ask('قيّم جدوى متجر خزف صغير على قالب جاهز. الطلب: '+b.goal+' الدفع عند الاستلام حصراً، دون تطوير خاص. استخدم صيغة المصدر العربية المختصرة.',
            {platform:['ووكومرس','شوبيفاي'],acceptance:['وصول طلب اختبار من الهاتف إلى لوحة الإدارة بالقيمة الصحيحة وحالة الدفع عند الاستلام.','تطابق إجمالي السلة على الجوال مع الطلب المسجّل في لوحة الإدارة بعد التأكيد.'],constraint:['توفير صلاحية إدارة المتجر وتأكيد أجور التوصيل ومناطق الخدمة قبل البدء.','تسليم بيانات المنتجات وصلاحية إدارة المنصة واعتماد سياسة الإرجاع والتوصيل.']})
          p.technical=schedule(b.days,x.platform,x.acceptance,x.constraint)
          return x.platform+' · '+x.acceptance
        })
        if(key==='finance')await job(key,async (child,ask)=>{
          this.event(child,'external.requested','قراءة ملف أسعار الخدمات المعتمد')
          p.rates=await rates(signal)
          this.event(child,'external.responded','تمت قراءة الأسعار من المصنف')
          note(child,'knowledge-management.retrieve-knowledge',JSON.stringify(p.rates))
          const quote=price(b,p.rates,p.plan!.option)
          let running=0
          for(const code of quote.selected){
            const row=p.rates.find(x=>x.code===code)!
            const args={unitCostMinor:row.fils,quantity:1,fixedCostMinor:0}
            const receipt=await runTool('data-bi.calculate-metric',args,staff.finance,signal)
            running+=row.fils
            if(!receipt.result.startsWith(row.fils+' fils'))throw Error('فشل تدقيق الحساب.')
            note(child,'data-bi.calculate-metric',receipt.result,args)
          }
          if(quote.total!==running)throw Error('مجموع غير مطابق.')
          Object.assign(p,quote)
          const check=await ask('راجع نطاق العرض. الميزانية بالفلس '+b.budget+' والمجموع '+quote.total+'. التكاليف لا تشمل الاشتراك أو شراء الإعلانات. اذكر قيداً مالياً واحداً.',{advice:'Write a short Arabic note about exclusion of recurring costs, no numbers'})
          return dinars(quote.total)+' دينار · '+check.advice
        })
      }
      return this.review(t,'scope')
    }
    if(p.stage==='copy'&&b.campaign){
      await job('marketing',async (_,ask)=>{
        const x=await ask('حملة إطلاق متجر طِين لمزهريات خزف يدوية من عمّان. '+(p.previous?'استعمل صور الكتالوج فقط. ':'')+
          'صغ عنواناً شاعرياً قصيراً يربط ملمس الطين بالبيت، ونصاً يصف مزهريتين بلون الرمل والطين. لا تكرر العنوان ولا تذكر وعوداً أو حسومات.',
          {headline:'Write an elegant 4-word original Arabic headline about clay and home',caption:'Write one engaging Arabic sentence evoking texture of handmade pottery, up to 12 words',action:['اكتشف المجموعة','تصفّح المزهريات','اختر قطعتك'],audience:['محبّو الديكور الطبيعي','الباحثون عن هدايا حرفية','هواة الخزف اليدوي'],channel:['إنستغرام','فيسبوك'],angle:['ملمس الطين','دفء البيت','هدية من عمّان']})
        p.campaign={headline:x.headline,caption:x.caption,action:x.action,audience:x.audience,channel:x.channel,angle:x.angle}
        return x.headline
      })
      return this.review(t,'creative')
    }
    if(p.stage==='producing'||p.stage==='copy'){
      await job('support',async (child,ask)=>{
        const x=await ask('جهز رسالة عرض سعر إلى فريق طِين لمتجر المزهريات. '+(b.campaign?'تشمل حملة إطلاق. ':'')+'الرسالة ستتضمن الأرقام تلقائياً. اكتب جملة ختامية واحدة لطلب اعتماد النطاق، دون تحية.',{closing:'Ask the client politely in Arabic for written approval of scope and costs. One short sentence.'})
        p.message='أهلًا بفريق طِين،\n\nنرفق عرضنا لإنشاء متجركم الإلكتروني'+(b.campaign?' وإعداد حملة الإطلاق':'')+' بقيمة '+dinars(p.total!)+' د.أ. مدة التنفيذ '+b.days+' يومًا من استلام متطلبات البدء. يوضّح المرفق نطاق العمل والتكاليف ومراحل التسليم.\n\n'+x.closing+'\n\nفريق '+brand
        return x.closing
      })
      await job(b.campaign?'marketing':'engineering',async (child)=>{
        this.event(child,'tool.invoked','تجهيز ملفات العرض للطباعة والمعاينة')
        const outputs=await produce(t)
        signal.throwIfAborted()
        this.store.transaction(()=>{
          for(const o of outputs){
            const file:Artifact={schemaVersion:1,companyId:t.companyId,taskId:t.taskId,artifactId:randomUUID(),kind:o.mime==='image/png'?'poster':'report',name:o.name,mediaType:o.mime,sizeBytes:o.bytes.length,digest:hash(o.bytes)}
            this.store.storeArtifact(file,o.bytes);t.artifacts.push(file)
          }
        })
        this.event(t,'artifact.created','تجهيز عرض السعر وخطة العمل والمرفقات')
        return 'الملفات جاهزة للمراجعة'
      })
      return this.review(t,'delivery')
    }
    if(p.stage==='sending'){
      this.event(t,'external.requested','إرسال النسخة المعتمدة إلى صندوق الاختبار')
      const result=await deliver(t,this.store)
      p.receipt={...result,verifiedAt:now()}
      this.event(t,'external.responded','مطابقة الرسالة وجميع المرفقات في صندوق الاستقبال')
      p.stage='done';t.status='completed';t.result=stageNames.done;this.event(t,'task.completed',t.result)
    }
  }
}
