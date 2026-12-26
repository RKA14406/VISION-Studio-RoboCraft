export type Stage='planning'|'plan'|'costing'|'scope'|'revising'|'copy'|'creative'|'producing'|'delivery'|'sending'|'done'|'stopped'
export type Department='strategy'|'engineering'|'finance'|'marketing'|'support'
export interface Rate {code:string;name:string;fils:number;detail:string}
export interface Brief {budget:number;days:number;campaign:boolean;goal:string}
export interface WorkPlan {summary:string;steps:{team:Department;objective:string}[];option:string}
export interface Campaign {headline:string;caption:string;action:string;audience:string;channel:string;angle:string}
export interface Scope {platform:string;acceptance:string;constraint:string;stages:{from:number;to:number;title:string;detail:string}[]}
export interface Project {
  stage:Stage;brief?:Brief;plan?:WorkPlan;rates?:Rate[];selected?:string[];total?:number
  technical?:Scope;campaign?:Campaign;message?:string;previous?:{total:number;removed:string;plan:WorkPlan}
  review?:{digest:string;until:number}
  history:{at:string;stage:Stage;action:string;digest:string}[]
  destination:string;model:string;receipt?:{id:string;count:number;verifiedAt:string}
  members:Record<Department,string>;error?:string
}
export const requestExample='بدي أطلق متجر إلكتروني لعلامتي التجارية، مع حملة تسويقية للإطلاق. ميزانيتي 1500 دينار، وبدي عرض سعر واضح وخطة تنفيذ خلال أسبوعين.'
export const stageNames:Record<Stage,string>={
  planning:'تحليل طلب العميل',plan:'مراجعة خطة العمل',costing:'دراسة النطاق والتكلفة',scope:'مراجعة عرض السعر',revising:'تعديل الخطة والتكاليف',
  copy:'إعداد المحتوى',creative:'اعتماد التصميم',producing:'إنتاج الملفات',delivery:'الموافقة على الإرسال',sending:'إرسال وتحقّق',done:'تم التسليم والتحقّق',stopped:'توقّف التنفيذ'
}
export const departments:Record<Department,string>={strategy:'العمليات',engineering:'الهندسة',finance:'المالية',marketing:'التسويق',support:'خدمة العملاء'}
export const dinars=(fils:number)=>new Intl.NumberFormat('en-US',{maximumFractionDigits:3}).format(fils/1000)
export const brand='مدار الرقمية'
export const customer='طِين'
export const mailbox='store@tin.test'
