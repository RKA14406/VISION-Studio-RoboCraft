// Bounded owner-supplied data. A recommendation never confers execution authority.
function define(tool:string,label:string,ar:string,detail:string,detailAr:string,sample:string){
  return {tool,label,ar,detail,detailAr,sample}
}
export const businessCatalog={
  'data.import-csv':define('import_csv','Import CSV as JSON','تحويل CSV إلى JSON','Paste CSV with a header row.','ألصق جدول CSV مع عناوين الأعمدة.','Item,Count\nTea,12\nCoffee,8'),
  'data.export-csv':define('export_csv','Export records as CSV','تصدير السجلات إلى CSV','Paste a JSON array of flat records.','ألصق مصفوفة JSON من سجلات بسيطة.','[{"Item":"Tea","Count":12},{"Item":"Coffee","Count":8}]'),
  'data.analyze':define('analyze_table','Analyze spreadsheet','تحليل جدول البيانات','CSV with numeric columns for totals, averages and ranges.','جدول CSV بأعمدة رقمية للمجاميع والمتوسطات والنطاقات.','Store,Revenue,Orders\nNorth,120,4\nSouth,225,7'),
  'data.chart':define('plot_bars','Chart a series','رسم مخطط بياني','CSV with category and nonnegative value, up to 24 rows.','عمود للفئة وآخر للقيمة الموجبة، حتى ٢٤ صفاً.','Month,Sales\nMay,152\nJune,236'),
  'finance.variance':define('compare_budget','Compare budget to actuals','مقارنة الموازنة بالفعلي','CSV in JOD, columns in order: category, planned, actual.','جدول بالدينار بالترتيب التالي، الفئة والمخطط والفعلي.','Item,Planned,Actual\nDesign,20,18\nPrint,45,50'),
  'finance.margin':define('price_margin','Analyze pricing margins','تحليل هامش الربح','CSV in JOD, columns in order: item, cost, selling price.','جدول بالدينار بالترتيب التالي، المنتج والتكلفة وسعر البيع.','Item,Cost,Price\nKit,3.5,5'),
  'documents.pdf':define('pdf_report','Publish local PDF report','إنشاء تقرير PDF محلي','Supply report paragraphs. The title becomes the heading.','أدخل فقرات التقرير وعنوانه.','Findings\nSales increased in the north.\n\nNext steps\nReview store capacity.'),
  'documents.invoice':define('draft_invoice','Draft itemized invoice','مسودة فاتورة مفصلة','CSV in order: item, quantity, unit price in JOD. No tax or payment.','جدول بالترتيب، المنتج والكمية وسعر الوحدة بالدينار دون ضرائب أو دفع.','Item,Quantity,Unit JOD\nKit,5,3.25\nSetup,1,10'),
  'research.extract':define('extract_evidence','Extract cited evidence','استخراج الأدلة بمصادرها','Title is the search topic. Paste one source and passage per line separated by |.','العنوان هو موضوع البحث. أدخل كل مصدر ومقتطف في سطر وافصل بينهما بعلامة |.','Store survey | Delivery time is two days.\nPolicy | Delivery excludes weekends.'),
  'marketing.calendar':define('content_calendar','Build content calendar','إعداد تقويم المحتوى','Start with YYYY-MM-DD, then one channel | message per day.','ابدأ بتاريخ YYYY-MM-DD ثم قناة | رسالة لكل يوم.','2026-12-28\nEmail | Preview the collection\nSocial | Show the launch event'),
  'operations.schedule':define('task_schedule','Schedule dependent tasks','جدولة المهام المترابطة','Start with YYYY-MM-DD, then one task | duration in days per line.','ابدأ بتاريخ YYYY-MM-DD ثم مهمة | مدة بالأيام لكل سطر.','2026-12-28\nReview | 2\nPublish | 1'),
  'engineering.types':define('generate_types','Infer TypeScript types','استنباط أنواع TypeScript','Paste JSON records to generate a TypeScript interface. No code runs.','ألصق سجلات JSON لإنشاء واجهة TypeScript دون تشغيل أي شيفرة.','[{"id":1,"active":true},{"id":2,"name":"Example"}]'),
  'customer.triage':define('triage_inquiries','Triage customer inquiries','تصنيف استفسارات العملاء','One message per line. Rule-based EN/AR routing for owner review.','رسالة لكل سطر. اقتراحات حسب قواعد عربية وإنجليزية لمراجعة المالك.','Duplicate charge on my invoice\nأين طلبي؟'),
  'github.inspect-public':define('inspect_public_repo','Inspect public GitHub repository','فحص مستودع GitHub عام','Enter owner/repository. Public metadata only, approval on every request.','أدخل المالك/المستودع. بيانات عامة فقط بموافقة لكل طلب.','octocat/Hello-World')
}
export type BusinessId=keyof typeof businessCatalog
export const isBusiness=(id:string):id is BusinessId=>Object.hasOwn(businessCatalog,id)
export const github='github.inspect-public'
export interface BusinessArgs {title:string;source:string}

