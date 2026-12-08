-- ============================================================
-- بيانات أولية لمستشفى حورية — أقسام وخدمات وأسعار وأطباء وموظفين
-- غيّر الأسماء والأسعار حسب مستشفاك.
-- ============================================================

-- الأقسام
insert into departments (code, name, kind, location) values
  ('CLN-INT', 'عيادة الباطنة',      'clinic',     'الدور الأول'),
  ('CLN-PED', 'عيادة الأطفال',      'clinic',     'الدور الأول'),
  ('CLN-OBG', 'عيادة النساء والتوليد','clinic',    'الدور الثاني'),
  ('CLN-ORT', 'عيادة العظام',       'clinic',     'الدور الثاني'),
  ('CLN-ENT', 'عيادة الأنف والأذن', 'clinic',     'الدور الثاني'),
  ('CLN-DNT', 'عيادة الأسنان',      'clinic',     'الدور الأول'),
  ('ER',      'الطوارئ',            'emergency',  'الدور الأرضي'),
  ('LAB',     'قسم التحاليل',        'lab',        'الدور الأرضي'),
  ('RAD',     'قسم الأشعة',          'radiology',  'الدور الأرضي'),
  ('OR',      'غرف العمليات',        'operations', 'الدور الثالث'),
  ('IPD',     'التنويم',             'inpatient',  'الدور الرابع'),
  ('PHR',     'الصيدلية',            'pharmacy',   'الدور الأرضي')
on conflict (code) do nothing;

-- جهات التأمين
insert into insurers (name, coverage_percent, contact_phone) values
  ('التأمين الصحي الحكومي', 80, '19999'),
  ('ميد نت',               70, '16676'),
  ('أكسا للتأمين',          60, '16363')
on conflict (name) do nothing;

-- الخدمات والأسعار (نسبة الطبيب تُحدَّد هنا أو من بيانات الطبيب)
insert into services (code, name, category, department_id, price, cost, doctor_share_type, doctor_share_percent)
select v.code, v.name, v.category::service_category, d.id, v.price, v.cost,
       v.st::share_type, v.sp
from (values
  ('S-KSF-INT','كشف باطنة',            'consultation', 'CLN-INT', 250,  0, 'percent', 60),
  ('S-REP-INT','إعادة باطنة',          'followup',     'CLN-INT', 100,  0, 'percent', 60),
  ('S-KSF-PED','كشف أطفال',            'consultation', 'CLN-PED', 250,  0, 'percent', 60),
  ('S-REP-PED','إعادة أطفال',          'followup',     'CLN-PED', 100,  0, 'percent', 60),
  ('S-KSF-OBG','كشف نساء وتوليد',      'consultation', 'CLN-OBG', 300,  0, 'percent', 60),
  ('S-KSF-ORT','كشف عظام',             'consultation', 'CLN-ORT', 300,  0, 'percent', 60),
  ('S-KSF-ENT','كشف أنف وأذن',         'consultation', 'CLN-ENT', 250,  0, 'percent', 60),
  ('S-KSF-DNT','كشف أسنان',            'consultation', 'CLN-DNT', 200,  0, 'percent', 50),
  ('S-KSF-ER', 'كشف طوارئ',            'consultation', 'ER',      200,  0, 'percent', 40),
  ('S-LAB-CBC','صورة دم كاملة CBC',     'lab',          'LAB',     150, 40, 'none',     0),
  ('S-LAB-GLU','سكر صائم',             'lab',          'LAB',      60, 15, 'none',     0),
  ('S-LAB-LFT','وظائف كبد',            'lab',          'LAB',     250, 70, 'none',     0),
  ('S-LAB-KFT','وظائف كلى',            'lab',          'LAB',     220, 60, 'none',     0),
  ('S-LAB-LPD','دهون الدم',            'lab',          'LAB',     200, 55, 'none',     0),
  ('S-LAB-TSH','وظائف الغدة TSH',       'lab',          'LAB',     280, 80, 'none',     0),
  ('S-RAD-CXR','أشعة صدر',             'radiology',    'RAD',     250, 60, 'percent', 25),
  ('S-RAD-USG','سونار بطن',            'radiology',    'RAD',     400, 30, 'percent', 40),
  ('S-RAD-ECH','إيكو على القلب',        'radiology',    'RAD',     600, 30, 'percent', 45),
  ('S-RAD-CT', 'أشعة مقطعية CT',        'radiology',    'RAD',    1800,500, 'percent', 20),
  ('S-NRS-INJ','حقنة عضل',             'nursing',      'ER',       50, 10, 'none',     0),
  ('S-NRS-IV', 'محلول وريدي',          'nursing',      'ER',      150, 50, 'none',     0),
  ('S-NRS-DRS','غيار جرح',             'nursing',      'ER',      120, 35, 'none',     0),
  ('S-OPR-APP','استئصال زائدة دودية',   'operation',    'OR',     12000,2500,'percent', 50),
  ('S-OPR-CS', 'ولادة قيصرية',         'operation',    'OR',     15000,3000,'percent', 50),
  ('S-OPR-HRN','إصلاح فتق',            'operation',    'OR',     10000,2000,'percent', 50),
  ('S-OPR-TON','استئصال لوز',          'operation',    'OR',      8000,1500,'percent', 50)
) as v(code, name, category, dep, price, cost, st, sp)
left join departments d on d.code = v.dep
on conflict (code) do nothing;

-- أطباء (غيّر الأسماء والأرقام)
insert into doctors (code, full_name, phone, title, specialty, department_id, employment_type,
                     share_type, share_percent, consultation_price, followup_price, followup_window_days)
select v.code, v.name, v.phone, v.title, v.spec, d.id, v.emp::employment_type,
       'percent'::share_type, v.sp, v.cp, v.fp, 14
from (values
  ('DR-001','د. أحمد سامي',     '01000000001','استشاري','باطنة وجهاز هضمي','CLN-INT','visiting', 60, 250, 100),
  ('DR-002','د. منى عبد الله',  '01000000002','استشاري','أطفال وحديثي ولادة','CLN-PED','visiting', 60, 250, 100),
  ('DR-003','د. هالة فؤاد',     '01000000003','استشاري','نساء وتوليد','CLN-OBG','partner',   65, 300, 120),
  ('DR-004','د. كريم مصطفى',    '01000000004','أخصائي','جراحة عظام','CLN-ORT','visiting',   60, 300, 120),
  ('DR-005','د. يوسف إبراهيم',  '01000000005','أخصائي','أنف وأذن وحنجرة','CLN-ENT','visiting', 55, 250, 100),
  ('DR-006','د. نورهان علي',    '01000000006','أخصائي','طب وجراحة الأسنان','CLN-DNT','visiting',50, 200,  80),
  ('DR-007','د. محمود رأفت',    '01000000007','أخصائي','أشعة تشخيصية','RAD','fulltime',      30,   0,   0),
  ('DR-008','د. شريف حسن',      '01000000008','استشاري','جراحة عامة','OR','visiting',       50,   0,   0)
) as v(code, name, phone, title, spec, dep, emp, sp, cp, fp)
left join departments d on d.code = v.dep
on conflict (code) do nothing;

-- مواعيد العيادات (0 = الأحد)
insert into doctor_schedules (doctor_id, department_id, weekday, start_time, end_time, slot_minutes, room)
select dr.id, dr.department_id, w.wd, '10:00'::time, '14:00'::time, 15, 'غرفة ' || (row_number() over ())
from doctors dr
cross join (values (0),(2),(4)) as w(wd)
where dr.code in ('DR-001','DR-002','DR-003','DR-004');

insert into doctor_schedules (doctor_id, department_id, weekday, start_time, end_time, slot_minutes, room)
select dr.id, dr.department_id, w.wd, '16:00'::time, '20:00'::time, 20, 'غرفة مسائية'
from doctors dr
cross join (values (1),(3),(6)) as w(wd)
where dr.code in ('DR-005','DR-006');

-- الموظفون
insert into staff (code, full_name, phone, role, department_id, base_salary, allowances, insurance_deduction, shift)
select v.code, v.name, v.phone, v.role::staff_role, d.id, v.sal, v.allw, v.ins, v.shift
from (values
  ('ST-001','سارة محمد',    '01100000001','nurse',       'CLN-INT', 7000, 800, 400, 'صباحي'),
  ('ST-002','فاطمة أحمد',   '01100000002','nurse',       'ER',      7500, 1200,450, 'ليلي'),
  ('ST-003','هدى سعيد',     '01100000003','nurse',       'OR',      9000, 1500,500, 'صباحي'),
  ('ST-004','مريم خالد',    '01100000004','nurse',       'IPD',     7000, 900, 400, 'مسائي'),
  ('ST-005','محمد عادل',    '01100000005','technician',  'LAB',     8000, 700, 450, 'صباحي'),
  ('ST-006','أمير طارق',    '01100000006','technician',  'RAD',     8500, 800, 480, 'صباحي'),
  ('ST-007','نهى جمال',     '01100000007','receptionist','CLN-INT', 6000, 500, 350, 'صباحي'),
  ('ST-008','إيمان رضا',    '01100000008','receptionist','ER',      6000, 700, 350, 'مسائي'),
  ('ST-009','طارق منير',    '01100000009','accountant',  null,     10000, 1000,550, 'صباحي'),
  ('ST-010','وليد صبري',    '01100000010','pharmacist',  'PHR',     9000, 800, 500, 'صباحي'),
  ('ST-011','سيد عبد ربه',  '01100000011','worker',      null,      4500, 300, 250, 'صباحي'),
  ('ST-012','جمعة السيد',   '01100000012','security',    null,      5000, 400, 280, 'ليلي'),
  ('ST-013','عبده فتحي',    '01100000013','driver',      null,      5500, 600, 300, 'متغير')
) as v(code, name, phone, role, dep, sal, allw, ins, shift)
left join departments d on d.code = v.dep
on conflict (code) do nothing;

-- مصروفات ثابتة للشهر الحالي (أمثلة)
insert into expenses (expense_date, category, description, amount)
values
  (current_date, 'rent',      'إيجار المبنى — الشهر الحالي', 60000),
  (current_date, 'utilities', 'كهرباء ومياه وإنترنت',        18000),
  (current_date, 'supplies',  'مستهلكات طبية عامة',          25000);

-- مستهدفات الشهر الحالي لكل قسم
insert into monthly_targets (period_month, department_id, revenue_target, visits_target)
select date_trunc('month', current_date)::date, id,
       case kind when 'clinic' then 120000 when 'lab' then 90000 when 'radiology' then 150000
                 when 'operations' then 300000 when 'emergency' then 80000 else 0 end,
       case kind when 'clinic' then 400 when 'lab' then 500 when 'radiology' then 250
                 when 'operations' then 30 when 'emergency' then 300 else 0 end
from departments where is_active
on conflict (period_month, department_id) do nothing;
