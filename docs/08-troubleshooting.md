# ٨. الأسئلة الشائعة وحل المشاكل

---

## مشاكل الدخول والإعداد

### الصفحة بتقول «النظام محتاج إعداد»

متغيّرات البيئة ناقصة أو غلط.

**محليًا:** تأكد إن `.env.local` موجود في جذر المشروع وفيه المتغيّرين، وأعد تشغيل
`npm run dev`.

**على Vercel:**
1. **Settings** → **Environment Variables** — الاتنين موجودين؟
2. الثلاث بيئات معلّمة (Production + Preview + Development)؟
3. **عملت Redeploy بعد الإضافة؟** ← ده أشهر سبب. المتغيّرات بتتحقن وقت البناء.

### البناء فشل: `Invalid supabaseUrl`

الرابط مش URL صحيح. لازم يبدأ بـ `https://` وينتهي بـ `.supabase.co` بدون مسافات
ولا شرطة مائلة زيادة.

```
✅ https://abcdefgh.supabase.co
❌ abcdefgh.supabase.co
❌ https://abcdefgh.supabase.co/
```

### «بيانات الدخول غير صحيحة»

- المستخدم موجود في **Authentication** → **Users**؟
- **Auto Confirm** كان معلّمًا؟ لو لأ، المستخدم مش مؤكّد ومش هيقدر يدخل
- جرّب **Reset password** من لوحة Supabase

### دخلت لكن مفيش حاجة في القائمة الجانبية

مفيش دور. نفّذ:

```sql
select id, full_name, role from profiles
where id = (select id from auth.users where email = 'your@email.com');
```

لو `role` فاضي أو `viewer`:

```sql
update profiles set role = 'admin'
where id = (select id from auth.users where email = 'your@email.com');
```

ثم اعمل تسجيل خروج ودخول.

---

## مشاكل الحسابات

### نسبة الدكتور طلعت غلط

راجع المستويات الثلاثة بالترتيب:

```sql
-- المستوى ١: اتفاق خاص
select * from doctor_service_rates
where doctor_id = 'DOCTOR_UUID' and service_id = 'SERVICE_UUID';

-- المستوى ٢: الخدمة
select name, doctor_share_type, doctor_share_percent, doctor_share_fixed
from services where id = 'SERVICE_UUID';

-- المستوى ٣: الدكتور
select full_name, share_type, share_percent, share_fixed
from doctors where id = 'DOCTOR_UUID';
```

**أشهر سبب:** الخدمة عليها `doctor_share_type = 'none'` (مفيش نسبة) والمفروض
`'inherit'` (استخدم اتفاق الدكتور) — أو العكس.

### خدمة ما تقدر دكتورها نسبة والمفروض تقدر

```sql
update services set doctor_share_type = 'inherit' where id = 'SERVICE_UUID';
```

ثم أعد الحساب للبنود المتأثرة:

```sql
update visit_items set qty = qty where service_id = 'SERVICE_UUID';
```

### إيراد دكتور فيه شغل دكتور تاني

ما يُفترضش يحصل بعد الإصلاح. الإيراد منسوب لـ `visit_items.doctor_id` — الطبيب
المنفّذ. لو حصل، معناه إن البند مسجّل بالدكتور الغلط:

```sql
select vi.id, vi.description, vi.amount, d.full_name
from visit_items vi left join doctors d on d.id = vi.doctor_id
where vi.visit_id = 'VISIT_UUID';
```

عدّل `doctor_id` للبند، والنسب تتحسب من جديد تلقائيًا.

### إجمالي الزيارة مش مطابق لمجموع البنود

أعد الحساب:

```sql
update visit_items set qty = qty where visit_id = 'VISIT_UUID';
```

ده بيشغّل المحرّكات من جديد.

### صافي الربح مش منطقي

**تأكد إنك ما سجّلتش المرتبات أو نسب الأطباء يدويًا.** بتتسجّل تلقائيًا بالاعتماد.
فحص الازدواج:

```sql
select expense_date, category, description, amount, payroll_run_id
from expenses
where category in ('salaries','doctor_shares')
  and expense_date >= '2026-12-01'
order by expense_date;
```

لو لقيت سطرين لنفس الشهر وواحد منهم `payroll_run_id` فاضي — ده اللي مكتوب يدويًا،
احذفه.

### الإيراد المحصّل أعلى من المستحق

كان ممكن يحصل بسبب مدفوعات معلّقة (زيارة اتحذفت ومدفوعاتها فضلت). اتصلّح بتغيير
الربط لـ `cascade`. للتأكد:

```sql
select count(*) from payments p
left join visits v on v.id = p.visit_id
where p.visit_id is not null and v.id is null;
```

لازم ترجع `0`.

---

## مشاكل التشغيل اليومي

### المريض مسجّل مرتين

`phone` فريد فالمفروض يمنع ده. لو حصل بتليفونين مختلفين:

```sql
select id, mrn, full_name, phone, created_at from patients
where full_name like '%اسم المريض%';
```

النظام **ما فيهوش دمج ملفات تلقائي**. انقل الزيارات يدويًا:

```sql
update visits set patient_id = 'KEEP_UUID' where patient_id = 'REMOVE_UUID';
update payments set patient_id = 'KEEP_UUID' where patient_id = 'REMOVE_UUID';
update prescriptions set patient_id = 'KEEP_UUID' where patient_id = 'REMOVE_UUID';
update diagnostic_orders set patient_id = 'KEEP_UUID' where patient_id = 'REMOVE_UUID';
update appointments set patient_id = 'KEEP_UUID' where patient_id = 'REMOVE_UUID';
```

ثم احذف الملف الزيادة. **خد نسخة احتياطية قبل كده.**

### رقم الدور بيكرّر

رقم الدور بيتولّد في محرّك داخل قاعدة البيانات لكل **قسم + يوم**. فمفروض ما يكرّرش
حتى مع تسجيل متزامن. لو حصل، أرقام الأدوار بتتولّد لكل قسم لوحده — يعني طبيعي إن
عيادة الباطنة وعيادة الأطفال الاتنين فيهم «رقم ١» في نفس اليوم.

### الزيارة طلعت إعادة والمفروض كشف

النظام بيصنّف تلقائيًا حسب `followup_window_days` للدكتور. لو الفترة طويلة أوي:

```sql
update doctors set followup_window_days = 15 where id = 'DOCTOR_UUID';
```

للزيارة الحالية: عدّل `visit_type` من `/visits` والسعر يتصحّح.

### الروشتة مش بتطبع صح

- بيانات المستشفى بتيجي من جدول `settings` — املأها من `/settings`
- في نافذة الطباعة: اختار **A4**، وعلّم **Background graphics**
- الصفحة بتستخدم `@media print` فشكلها على الشاشة مختلف عن الورق

### الطابور مش بيتحدّث

اعمل تحديث للصفحة. وتأكد إن الزيارات حالتها `waiting` فعلًا:

```sql
select visit_no, queue_number, status, visit_date
from visits where visit_date = current_date order by queue_number;
```

---

## أسئلة شائعة

**هل أقدر أحذف دكتور؟**
لأ، وده مقصود. أوقفه بـ `is_active = false` — تاريخه المالي لازم يفضل سليم.

**هل أقدر أعدّل شهر معتمد؟**
لأ. الاعتماد نهائي بالتصميم. سجّل التصحيح كمصروف منفصل بوصف واضح في الشهر الحالي.

**إيه اللي بيحصل لو عدّلت نسبة دكتور؟**
التعديل على البنود الجديدة فقط. القديم محفوظ بنسبته وقت الحساب.

**هل الزيارة الملغاة بتتحسب؟**
لأ — لا في الإيراد ولا في النسب ولا في تقييم الأداء.

**هل اللوحة العامة بتوري أرقام مالية؟**
لأ. أرقام مجمّعة فقط، مفيش مبالغ ولا أسماء. التفصيل في
[الصلاحيات والأمان](05-security.md#اللوحة-العامة--إيه-بالظبط-اللي-ظاهر).

**هل في تطبيق موبايل؟**
لأ، لكن الواجهة متوافقة مع الموبايل وتفتح من أي متصفح.

**هل بيدعم أكتر من فرع؟**
مش حاليًا. التصميم لمستشفى واحد. الأقسام موجودة لكن مش فروع.

**إزاي أضيف نوع زيارة جديد؟**
بإضافة قيمة للنوع `visit_type` في قاعدة البيانات، ثم تحديث القوائم في الواجهة
وخريطة المصطلحات في `lib/format.ts`.

**إزاي أغيّر العملة؟**
العمود `currency` في `settings`، والتنسيق في `lib/format.ts`.

---

## أمور معروفة وغير مُختبرة

| | البند |
|---|---|
| ⚠️ | **`generate_payroll` و `approve_payroll` لم تُنفّذا من البداية للنهاية.** حُسبت حسابيًا بـ SQL مكافئ وطابقت، لكن ما نُفّذتاش فعليًا لأنهما محميّتان بفحص الدور و`auth.uid()` فاضي في سياق التنفيذ الإداري. **راجع أول مسيّر سطرًا سطرًا قبل الاعتماد — الاعتماد لا رجوع فيه.** |
| ⚠️ | **ما تمّش اختبار على مستوى HTTP** للحماية ولا لتسجيل الدخول ولا للوحة العامة، لأن الشبكة في بيئة التطوير كانت محجوبة عن مضيف Supabase. التحقق كان على طبقة قاعدة البيانات (الصلاحيات والسياسات) — وهي نفس الطبقة اللي PostgREST بينفّذها. |
| ℹ️ | **مفيش دمج ملفات مرضى تلقائي.** الخطوات اليدوية فوق. |
| ℹ️ | **مفيش مخزون أدوية ولا مستلزمات.** اقتراح في [قياس الأداء](06-analytics.md#اقتراحات-للتطوير). |
| ℹ️ | **مفيش تسوية تأمين.** جدول `insurers` موجود وبيحسب نسبة التغطية، لكن متابعة المطالبات مش موجودة. |
| ℹ️ | **مفيش دعم لأكتر من فرع.** |

---

## ملاحظات على الأخطاء اللي اتصلّحت

التوثيق ده بيوصف النظام **بعد** الإصلاحات دي. مذكورة لأنها بتوضّح ليه النظام مبني
كده:

| الخطأ | الأثر لو ما اتصلّحش |
|---|---|
| `calc_doctor_share` بتستخدم متغيّر `record` واحد لثلاث جداول بأعمدة مختلفة | **إضافة أي خدمة لأي زيارة كانت هتفشل تمامًا** بخطأ `record "r" has no field "share_type"` |
| `none` كانت معناها «استخدم اتفاق الدكتور» | تحاليل وأشعة كانت بتدي نسبة للدكتور بالغلط — صورة دم كاملة أخدت ٦٠٪ |
| الإيراد منسوب لـ `visits.doctor_id` | **كل أرقام أداء الأطباء كانت غلط.** عملية جرّاح كانت بتتحسب لدكتور العيادة، والجرّاح مش ظاهر خالص |
| الإيراد منسوب لقسم الزيارة | أداء المعمل والأشعة كان بيتحسب على العيادات |
| `payments.visit_id` بـ `on delete set null` | مدفوعات معلّقة بتضخّم الإيراد المحصّل |
| `anon` عنده ٦٣ صلاحية على لوحات خاصة | **أي حد يفتح الموقع كان يقدر يقرا الأرقام المالية وأسماء الأطباء** |
