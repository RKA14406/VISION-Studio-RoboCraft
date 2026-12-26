export const company={name:'مدار الرقمية',industry:'Digital services',description:'استوديو رقمي في عمّان لإنشاء المتاجر وحملات الإطلاق.',
  knowledge:'العميل طِين، استوديو مزهريات خزفية يدوية في عمّان. صور القطع وبياناتها متاحة. نستخدم قالباً عربياً جاهزاً مع الدفع عند الاستلام. الرسوم الخارجية وشراء الإعلانات خارج عرض الخدمات.'}
const people=[
 ['strategy','west','إدارة المشاريع','مدير العمليات','#b391f4','حلّل الطلب وفوّض الأقسام. اقترح التصوير للمنتجات الحرفية. عند رفض الإضافات استخدم الصور المتاحة.',['company.delegate-task','company.discover-employees','knowledge-management.retrieve-knowledge']],
 ['engineering','east','تطوير المتاجر','مهندس المتجر','#78acff','تحقّق من إمكانية الإطلاق. اعتمد قالباً جاهزاً ودفعاً عند الاستلام.',['documents-productivity.draft-document']],
 ['finance','north-west','التسعير','المحلّل المالي','#e8b86b','راجع الأسعار من ملف الشركة ولا تتجاوز ميزانية العميل.',['data-bi.calculate-metric','knowledge-management.retrieve-knowledge']],
 ['marketing','north-east','حملات الإطلاق','مسؤول التسويق','#ed829a','اكتب إعلاناً عربياً دافئاً ودقيقاً لمزهريات طِين، دون مبالغة.',['media-production.render-design','documents-productivity.draft-document']],
 ['support','south-east','علاقات العملاء','منسّق العملاء','#78ca9b','اكتب للعميل بلغة مهنية واطلب منه مراجعة عرض السعر.',['documents-productivity.draft-document']]
]
export const layout={version:2,companyName:company.name,departments:people.map(([key,slot,name,role,accent])=>({
 id:'madar-'+key,slot,templateId:key,name,accent,robot:{id:'robot-madar-'+key,name:role,role:name,activity:'auto'}
}))}
export function profiles(model){
 return people.map(([key,,role,name,,instructions,grantedCapabilities])=>({name,role,instructions,departmentId:'madar-'+key,robotId:'robot-madar-'+key,runtimeAdapter:'ollama-local',model,
  skillRefs:[],knowledgeScope:[],approvalPolicies:[],connectedAccountRefs:[],executionBudget:{maxCostMicrousd:0},acceptsDelegation:key!=='strategy',grantedCapabilities}))
}

