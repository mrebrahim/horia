# ٤. مرجع قاعدة البيانات

> جرد مُستخرج من قاعدة البيانات الفعلية: **٢٧ جدولًا · ١١ لوحة · ١٧ دالة · ٦ محرّكات ·
> ١٧ نوعًا · ٥٠ سياسة حماية**.

---

## خريطة العلاقات

```
departments ─┬─► doctors ─┬─► doctor_schedules
             │            ├─► doctor_service_rates ──► services
             │            ├─► doctor_time_off
             │            └─► doctor_commissions
             ├─► services
             └─► staff ───► staff_attendance

insurers ──► patients ─┬─► visits ─┬─► visit_items ──► services
                       │           │                 └─► doctors
                       │           ├─► prescriptions ──► prescription_items
                       │           ├─► diagnostic_orders
                       │           ├─► operations
                       │           ├─► payments
                       │           └─► patient_feedback
                       └─► appointments

payroll_runs ──► payroll_items ──► staff | doctors
expenses ◄── (اعتماد النسب والمسيّر)
auth.users ──► profiles  (الدور والارتباط بالطبيب/الموظف)
```

---

## الجداول

### المرضى والزيارات

#### `patients` — ملفات المرضى
```
id · mrn · full_name · phone · alt_phone · gender · birth_date · age_years
national_id · address · city · blood_type · allergies · chronic_conditions
insurer_id · insurance_no · notes · created_at · created_by
```
- `mrn` رقم ملف فريد يتولّد تلقائيًا (`MRN-000001`)
- `phone` **فريد** — يمنع تكرار الملفات
- `age_years` محسوب من `birth_date`

#### `visits` — الزيارات والفواتير
```
id · visit_no · queue_number · patient_id · doctor_id · department_id
appointment_id · visit_type · status · visit_date
arrived_at · started_at · ended_at · insurer_id
gross_amount · discount · insurance_amount · net_amount · paid_amount
doctor_share_total · hospital_share_total
diagnosis · chief_complaint · vitals · notes · created_at · created_by
```
- `visit_no` يتولّد تلقائيًا (`V-YYYYMMDD-NNNN`)
- `queue_number` رقم الدور، يبدأ من ١ لكل قسم كل يوم
- `visit_type` — `new` كشف · `followup` إعادة · `emergency` طوارئ · `lab` · `imaging`
- `status` — `waiting` · `in_progress` · `completed` · `cancelled` · `no_show`
- `vitals` حقل JSON فيه الضغط والحرارة والنبض…
- كل مبالغ الزيارة بتتحدّث تلقائيًا من المحرّكات — **ما تعدّلهاش بإيدك**

#### `visit_items` — بنود الزيارة ⭐
```
id · visit_id · service_id · doctor_id · description
qty · unit_price · discount · amount
doctor_share_amount · hospital_share_amount · created_at
```
**ده أهم جدول في النظام.** هو مصدر كل الإيرادات وكل النسب.
- `doctor_id` = **الطبيب المنفّذ للخدمة دي**، مش دكتور الزيارة
- `amount` و `doctor_share_amount` و `hospital_share_amount` كلها بتتحسب في محرّك
  قبل الحفظ

### الروشتات والطلبات

#### `prescriptions` + `prescription_items`
```
prescriptions:      id · rx_no · visit_id · patient_id · doctor_id
                    diagnosis · advice · follow_up_date · issued_at
                    printed_count · created_by

prescription_items: id · prescription_id · drug_name · dose
                    frequency · duration · instructions · sort_order
```
`printed_count` بيعدّ مرات الطباعة. `sort_order` بيحدد ترتيب الأدوية في الطبع.

#### `diagnostic_orders` — تحاليل وأشعة
```
id · order_no · kind · visit_id · patient_id · service_id
ordered_by_doctor_id · performed_by_staff_id · status · priority
result_text · result_values · result_file_url · ordered_at · completed_at · notes
```
- `kind` — `lab` تحليل · `imaging` أشعة
- `status` — `ordered` · `collected` · `in_progress` · `ready` · `delivered` · `cancelled`
- `result_values` حقل JSON للقيم المنفصلة (مثلًا نتائج صورة الدم)

#### `operations` — العمليات
```
id · code · patient_id · visit_id · service_id
surgeon_id · anesthetist_id · assistants · nurses · operating_room
status · scheduled_at · started_at · ended_at
anesthesia_type · outcome · complications · total_amount · notes · created_at
```
`surgeon_id` هو مرجع النسبة. `assistants` و `nurses` مصفوفات.

#### `appointments` — الحجوزات
```
id · patient_id · doctor_id · department_id · scheduled_at · duration_minutes
status · source · reason · notes · created_at · created_by
```
- `status` — `booked` · `confirmed` · `arrived` · `completed` · `cancelled` · `no_show`
- `source` — `phone` · `walkin` · `online` · `whatsapp`
- `no_show` داخلة في تقييم أداء الطبيب

### الأطباء والموظفون

#### `doctors`
```
id · code · full_name · phone · alt_phone · email · national_id
specialty · title · department_id · employment_type · join_date
base_salary · share_type · share_percent · share_fixed
consultation_price · followup_price · followup_window_days
bank_account · notes · is_active · created_at
```
- `share_type` + `share_percent` / `share_fixed` = اتفاق الدكتور العام (المستوى ٣)
- `followup_window_days` = خلال كام يوم تُحتسب الزيارة إعادة
- `base_salary` اختياري — الدكتور يمكن يكون بالنسبة فقط
- `employment_type` — `full_time` · `part_time` · `visiting` · `contract`

#### `doctor_service_rates` — الاتفاقات الخاصة (المستوى ١)
```
id · doctor_id · service_id · share_type · share_percent · share_fixed
```

#### `doctor_schedules` — المواعيد
```
id · doctor_id · department_id · weekday · start_time · end_time
slot_minutes · max_patients · room · is_active
```
`weekday`: ٠ = الأحد … ٦ = السبت

#### `doctor_time_off` — الأجازات
```
id · doctor_id · from_date · to_date · reason
```

#### `staff` — الممرضون والفنيون والإداريون
```
id · code · full_name · phone · national_id · role · department_id
hire_date · base_salary · allowances · insurance_deduction
shift · bank_account · notes · is_active · created_at
```
`role` — `nurse` · `technician` · `receptionist` · `accountant` · `admin` ·
`pharmacist` · `cleaner` · `security` · `driver` · `other`

#### `staff_attendance` — الحضور
```
id · staff_id · work_date · check_in · check_out · status · overtime_hours · notes
```
`status` — `present` · `absent` · `leave` · `sick` · `holiday`
→ `absent` هي اللي بتعمل خصم الغياب في المسيّر

### المال

#### `services` — الخدمات والأسعار
```
id · code · name · category · department_id · price · cost
doctor_share_type · doctor_share_percent · doctor_share_fixed
is_active · created_at
```
- `category` — `consultation` · `followup` · `lab` · `imaging` · `operation` ·
  `procedure` · `other`
- `doctor_share_type` = المستوى ٢، افتراضيًا `inherit`
- `cost` تكلفة الخدمة على المستشفى — للربحية

#### `payments` — المدفوعات
```
id · visit_id · patient_id · amount · method · paid_at
reference · notes · received_by · created_at
```
`method` — `cash` · `card` · `wallet` · `insurance` · `transfer`
الربط بالزيارة والمريض `on delete cascade` — عشان ما تفضلش مدفوعات معلّقة.

#### `expenses` — المصروفات
```
id · expense_date · category · description · amount
department_id · vendor · reference · payroll_run_id · created_at · created_by
```
`category` — `salaries` · `doctor_shares` · `rent` · `utilities` · `supplies` ·
`drugs` · `maintenance` · `marketing` · `other`
`payroll_run_id` بيربط المصروف بالمسيّر اللي سبّبه.

#### `doctor_commissions` — كشف النسب الشهري
```
id · period_month · doctor_id · visits_count · items_count
gross_revenue · commission_amount · hospital_amount
adjustments · net_payable · status · notes · computed_at · approved_at
```
`status` — `draft` · `approved` · `paid` · `cancelled`
`net_payable` = `commission_amount` + `adjustments`

#### `payroll_runs` + `payroll_items`
```
payroll_runs:  id · period_month · status · total_amount · notes
               created_at · approved_at · paid_at

payroll_items: id · payroll_run_id · staff_id · doctor_id
               base_salary · allowances · overtime · bonus · commission_amount
               deductions · insurance_deduction
               absence_days · absence_deduction · net_amount · notes
```
كل سطر فيه `staff_id` **أو** `doctor_id` — واحد منهم.

### الإدارة والإعدادات

#### `profiles` — ربط المستخدم بدوره
```
id · full_name · role · doctor_id · staff_id · department_id
phone · is_active · created_at
```
`id` هو نفسه `auth.users.id`. بيتعمل تلقائيًا بمحرّك `handle_new_user` عند إنشاء
حساب جديد، بدور افتراضي.

#### `settings` — سطر واحد
```
id · hospital_name · currency · phone · address · logo_url
default_doctor_percent · public_dashboard_enabled · updated_at
```

#### `monthly_targets` — الأهداف
```
id · period_month · department_id · revenue_target · visits_target
```

#### `patient_feedback` — تقييم المرضى
```
id · visit_id · patient_id · doctor_id · department_id
rating · wait_time_rating · comment · created_at
```
`rating` من ١ لـ ٥ — داخل في ١٥٪ من درجة أداء الطبيب.

#### `insurers` — جهات التأمين
```
id · name · coverage_percent · contact_phone · is_active
```

#### `audit_log` — سجل التغييرات
```
id · table_name · record_id · action · actor · diff · created_at
```

---

## اللوحات (Views)

### عامة — مسموحة لغير المسجّلين

| اللوحة | بتوريّ |
|---|---|
| `v_public_today` | أرقام النهاردة المجمّعة |
| `v_public_department_today` | مرضى كل قسم النهاردة |
| `v_public_trend_30d` | اتجاه ٣٠ يوم |
| `v_public_monthly_summary` | ملخّص شهري مجمّع |

**مفيش أسماء، مفيش مبالغ، مفيش بيانات مريض.**

### خاصة — للعاملين فقط

| اللوحة | بتوريّ |
|---|---|
| `v_daily_stats` | إحصائيات يومية مفصّلة |
| `v_live_queue` | طابور الانتظار الحالي |
| `v_doctor_monthly` | أداء كل طبيب شهريًا (منسوب للمنفّذ) |
| `v_doctor_scorecard` | **كارت أداء الأطباء بدرجة من ١٠٠** |
| `v_department_monthly` | أداء كل قسم شهريًا |
| `v_service_monthly` | أداء كل خدمة شهريًا |
| `v_monthly_pnl` | الأرباح والخسائر الشهرية |

> ⚠️ اللوحات في Postgres بتتجاوز سياسات الحماية، لأنها بتشتغل بصلاحيات مالكها.
> فالحماية هنا بالصلاحيات (`GRANT`/`REVOKE`) مش بالسياسات. التفصيل في
> [الصلاحيات والأمان](05-security.md).

---

## الدوال

### منطق العمل
| الدالة | الوظيفة |
|---|---|
| `calc_doctor_share(doctor, service, amount, qty)` | تحسب نصيب الطبيب بالمستويات الثلاثة |
| `recalc_visit(visit_id)` | تعيد حساب إجماليات الزيارة |
| `reception_checkin(...)` | تسجيل الاستقبال كامل في خطوة واحدة |
| `compute_doctor_commissions(month)` | تولّد كشف النسب |
| `generate_payroll(month)` | تولّد المسيّر |
| `approve_payroll(run_id)` | تعتمد المسيّر وتسجّل المصروف |

### الصلاحيات
| الدالة | الوظيفة |
|---|---|
| `my_role()` | دور المستخدم الحالي |
| `has_role(roles[])` | هل المستخدم بواحد من الأدوار دي؟ |
| `is_staff_user()` | هل هو من العاملين؟ |
| `my_doctor_id()` | هل هو طبيب، ومين؟ |
| `handle_new_user()` | تعمل ملف دور تلقائيًا للمستخدم الجديد |
| `rls_auto_enable()` | تفعّل الحماية تلقائيًا على أي جدول جديد |

### المحرّكات (Trigger functions)
`trg_visit_item_calc` · `trg_visit_items_after` · `trg_visit_classify` ·
`trg_visit_queue` · `trg_visit_before_update`

---

## المحرّكات (Triggers)

| المحرّك | على | امتى | بيعمل إيه |
|---|---|---|---|
| `visit_items_calc` | `visit_items` | قبل insert/update | يحسب المبلغ والنسب |
| `visit_items_after` | `visit_items` | بعد insert/update/delete | يحدّث إجمالي الزيارة |
| `visits_classify` | `visits` | قبل insert | كشف أم إعادة |
| `visits_queue` | `visits` | قبل insert | رقم الدور ورقم الزيارة |
| `visits_before_update` | `visits` | قبل update | أوقات البداية والنهاية |
| `payments_after` | `payments` | بعد insert/update/delete | يحدّث المدفوع وحالة الزيارة |

---

## الأنواع (Enums)

| النوع | القيم |
|---|---|
| `app_role` | `admin` `manager` `doctor` `nurse` `reception` `lab` `imaging` `accountant` `viewer` |
| `share_type` | `percent` `fixed` `none` `inherit` |
| `visit_status` | `waiting` `in_progress` `completed` `cancelled` `no_show` |
| `visit_type` | `new` `followup` `emergency` `lab` `imaging` |
| `appointment_status` | `booked` `confirmed` `arrived` `completed` `cancelled` `no_show` |
| `appointment_source` | `phone` `walkin` `online` `whatsapp` |
| `order_kind` | `lab` `imaging` |
| `order_status` | `ordered` `collected` `in_progress` `ready` `delivered` `cancelled` |
| `operation_status` | `scheduled` `in_progress` `done` `cancelled` `postponed` |
| `payment_method` | `cash` `card` `wallet` `insurance` `transfer` |
| `expense_category` | `salaries` `doctor_shares` `rent` `utilities` `supplies` `drugs` `maintenance` `marketing` `other` |
| `service_category` | `consultation` `followup` `lab` `imaging` `operation` `procedure` `other` |
| `department_kind` | `clinic` `lab` `imaging` `operations` `emergency` `pharmacy` `admin` |
| `staff_role` | `nurse` `technician` `receptionist` `accountant` `admin` `pharmacist` `cleaner` `security` `driver` `other` |
| `employment_type` | `full_time` `part_time` `visiting` `contract` |
| `payroll_status` | `draft` `approved` `paid` `cancelled` |
| `gender_t` | `male` `female` |
