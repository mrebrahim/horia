-- ============================================================
-- نظام إدارة مستشفى حورية — المخطط الأساسي
-- Hospital Management System — Core Schema
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- أنواع (Enums) ----------
create type department_kind as enum ('clinic','operations','radiology','lab','pharmacy','emergency','admin','inpatient');
create type service_category as enum ('consultation','followup','procedure','operation','radiology','lab','nursing','other');
create type share_type as enum ('percent','fixed','none');
create type employment_type as enum ('visiting','fulltime','partner');
create type staff_role as enum ('nurse','technician','receptionist','accountant','admin','worker','security','pharmacist','driver','manager');
create type gender_t as enum ('male','female');
create type appointment_status as enum ('booked','confirmed','arrived','completed','cancelled','no_show');
create type appointment_source as enum ('walk_in','phone','online','referral');
create type visit_type as enum ('new','followup','emergency','operation','service_only');
create type visit_status as enum ('waiting','in_progress','completed','cancelled');
create type payment_method as enum ('cash','card','transfer','insurance','wallet');
create type order_kind as enum ('lab','radiology');
create type order_status as enum ('ordered','sample_collected','in_progress','completed','cancelled');
create type operation_status as enum ('scheduled','in_progress','completed','postponed','cancelled');
create type expense_category as enum ('salaries','doctor_commissions','supplies','medications','rent','utilities','maintenance','equipment','marketing','taxes','other');
create type payroll_status as enum ('draft','approved','paid');
create type app_role as enum ('admin','manager','reception','doctor','nurse','lab','radiology','accountant','viewer');

-- ---------- إعدادات المستشفى ----------
create table settings (
  id int primary key default 1 check (id = 1),
  hospital_name text not null default 'مستشفى حورية',
  currency text not null default 'EGP',
  phone text,
  address text,
  logo_url text,
  default_doctor_percent numeric(5,2) not null default 50,
  public_dashboard_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into settings (id) values (1);

-- ---------- الأقسام ----------
create table departments (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  name text not null,
  kind department_kind not null default 'clinic',
  location text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on departments (kind) where is_active;

-- ---------- الأطباء ----------
create table doctors (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  full_name text not null,
  phone text not null,
  alt_phone text,
  email text,
  national_id text,
  specialty text,
  title text,                                   -- استشاري / أخصائي / مقيم
  department_id uuid references departments(id) on delete set null,
  employment_type employment_type not null default 'visiting',
  join_date date not null default current_date,
  base_salary numeric(12,2) not null default 0,  -- للأطباء بالراتب
  share_type share_type not null default 'percent',
  share_percent numeric(5,2) not null default 50 check (share_percent between 0 and 100),
  share_fixed numeric(12,2) not null default 0,
  consultation_price numeric(12,2) not null default 0,
  followup_price numeric(12,2) not null default 0,
  followup_window_days int not null default 14,  -- مدة اعتبار الزيارة إعادة
  bank_account text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on doctors (department_id);
create index on doctors (phone);

-- ---------- مواعيد عمل الأطباء ----------
create table doctor_schedules (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references doctors(id) on delete cascade,
  department_id uuid references departments(id) on delete set null,
  weekday int not null check (weekday between 0 and 6),  -- 0=الأحد
  start_time time not null,
  end_time time not null,
  slot_minutes int not null default 15 check (slot_minutes > 0),
  max_patients int,
  room text,
  is_active boolean not null default true,
  check (end_time > start_time)
);
create index on doctor_schedules (doctor_id, weekday);

-- ---------- إجازات / غياب الأطباء ----------
create table doctor_time_off (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references doctors(id) on delete cascade,
  from_date date not null,
  to_date date not null,
  reason text,
  check (to_date >= from_date)
);

-- ---------- الموظفون (ممرضين / فنيين / إداريين / عاملين) ----------
create table staff (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  full_name text not null,
  phone text,
  national_id text,
  role staff_role not null,
  department_id uuid references departments(id) on delete set null,
  hire_date date not null default current_date,
  base_salary numeric(12,2) not null default 0,
  allowances numeric(12,2) not null default 0,       -- بدلات ثابتة
  insurance_deduction numeric(12,2) not null default 0,
  shift text,                                        -- صباحي / مسائي / ليلي
  bank_account text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on staff (department_id);
create index on staff (role) where is_active;

-- ---------- جهات التأمين ----------
create table insurers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  coverage_percent numeric(5,2) not null default 0 check (coverage_percent between 0 and 100),
  contact_phone text,
  is_active boolean not null default true
);

-- ---------- الخدمات والأسعار ----------
create table services (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  name text not null,
  category service_category not null,
  department_id uuid references departments(id) on delete set null,
  price numeric(12,2) not null default 0,
  cost numeric(12,2) not null default 0,              -- تكلفة تقديرية (مستهلكات)
  doctor_share_type share_type not null default 'percent',
  doctor_share_percent numeric(5,2) not null default 0 check (doctor_share_percent between 0 and 100),
  doctor_share_fixed numeric(12,2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on services (category) where is_active;
create index on services (department_id);

-- ---------- نسب خاصة لطبيب على خدمة معيّنة (تتفوق على الافتراضي) ----------
create table doctor_service_rates (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references doctors(id) on delete cascade,
  service_id uuid not null references services(id) on delete cascade,
  share_type share_type not null default 'percent',
  share_percent numeric(5,2) not null default 0 check (share_percent between 0 and 100),
  share_fixed numeric(12,2) not null default 0,
  unique (doctor_id, service_id)
);

-- ---------- المرضى ----------
create sequence patient_mrn_seq start 1000;
create table patients (
  id uuid primary key default gen_random_uuid(),
  mrn text not null unique default ('P-' || lpad(nextval('patient_mrn_seq')::text, 6, '0')),
  full_name text not null,
  phone text not null,
  alt_phone text,
  gender gender_t,
  birth_date date,
  age_years int,                                -- لو السن معروف بدون تاريخ ميلاد
  national_id text,
  address text,
  city text,
  blood_type text,
  allergies text,
  chronic_conditions text,
  insurer_id uuid references insurers(id) on delete set null,
  insurance_no text,
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid
);
create index on patients (phone);
create index on patients (full_name);
create index on patients (created_at);

-- ---------- الحجوزات ----------
create table appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id) on delete cascade,
  doctor_id uuid references doctors(id) on delete set null,
  department_id uuid references departments(id) on delete set null,
  scheduled_at timestamptz not null,
  duration_minutes int not null default 15,
  status appointment_status not null default 'booked',
  source appointment_source not null default 'walk_in',
  reason text,
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid
);
create index on appointments (scheduled_at);
create index on appointments (doctor_id, scheduled_at);
create index on appointments (status);

-- ---------- الزيارات (تذكرة الاستقبال) ----------
create sequence visit_no_seq start 1;
create table visits (
  id uuid primary key default gen_random_uuid(),
  visit_no text not null unique default ('V-' || to_char(now(),'YYMMDD') || '-' || lpad(nextval('visit_no_seq')::text, 5, '0')),
  queue_number int,                                -- رقم الدور في العيادة لنفس اليوم
  patient_id uuid not null references patients(id) on delete cascade,
  doctor_id uuid references doctors(id) on delete set null,
  department_id uuid references departments(id) on delete set null,
  appointment_id uuid references appointments(id) on delete set null,
  visit_type visit_type not null default 'new',
  status visit_status not null default 'waiting',
  visit_date date not null default current_date,
  arrived_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  insurer_id uuid references insurers(id) on delete set null,
  gross_amount numeric(12,2) not null default 0,   -- إجمالي قبل الخصم
  discount numeric(12,2) not null default 0,
  insurance_amount numeric(12,2) not null default 0,
  net_amount numeric(12,2) not null default 0,     -- المستحق على المريض
  paid_amount numeric(12,2) not null default 0,
  doctor_share_total numeric(12,2) not null default 0,
  hospital_share_total numeric(12,2) not null default 0,
  diagnosis text,
  chief_complaint text,
  vitals jsonb,                                     -- {bp, temp, pulse, weight, height, spo2}
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid
);
create index on visits (visit_date);
create index on visits (doctor_id, visit_date);
create index on visits (department_id, visit_date);
create index on visits (patient_id);
create index on visits (status);

-- ---------- بنود الزيارة (الخدمات المقدمة) ----------
create table visit_items (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references visits(id) on delete cascade,
  service_id uuid references services(id) on delete set null,
  doctor_id uuid references doctors(id) on delete set null,   -- الطبيب المنفّذ (يستحق النسبة)
  description text,
  qty numeric(10,2) not null default 1 check (qty > 0),
  unit_price numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  amount numeric(12,2) not null default 0,          -- qty*unit_price - discount
  doctor_share_amount numeric(12,2) not null default 0,
  hospital_share_amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create index on visit_items (visit_id);
create index on visit_items (doctor_id);
create index on visit_items (service_id);

-- ---------- المدفوعات ----------
create table payments (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid references visits(id) on delete set null,
  patient_id uuid references patients(id) on delete set null,
  amount numeric(12,2) not null check (amount <> 0),
  method payment_method not null default 'cash',
  paid_at timestamptz not null default now(),
  reference text,
  notes text,
  received_by uuid,
  created_at timestamptz not null default now()
);
create index on payments (paid_at);
create index on payments (visit_id);

-- ---------- الروشتات ----------
create sequence rx_no_seq start 1;
create table prescriptions (
  id uuid primary key default gen_random_uuid(),
  rx_no text not null unique default ('RX-' || to_char(now(),'YYMMDD') || '-' || lpad(nextval('rx_no_seq')::text, 5, '0')),
  visit_id uuid references visits(id) on delete set null,
  patient_id uuid not null references patients(id) on delete cascade,
  doctor_id uuid references doctors(id) on delete set null,
  diagnosis text,
  advice text,
  follow_up_date date,
  issued_at timestamptz not null default now(),
  printed_count int not null default 0,
  created_by uuid
);
create index on prescriptions (patient_id);
create index on prescriptions (visit_id);
create index on prescriptions (issued_at);

create table prescription_items (
  id uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references prescriptions(id) on delete cascade,
  drug_name text not null,
  dose text,
  frequency text,
  duration text,
  instructions text,
  sort_order int not null default 0
);
create index on prescription_items (prescription_id);

-- ---------- طلبات التحاليل والأشعة ----------
create sequence order_no_seq start 1;
create table diagnostic_orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique default ('O-' || to_char(now(),'YYMMDD') || '-' || lpad(nextval('order_no_seq')::text, 5, '0')),
  kind order_kind not null,
  visit_id uuid references visits(id) on delete set null,
  patient_id uuid not null references patients(id) on delete cascade,
  service_id uuid references services(id) on delete set null,
  ordered_by_doctor_id uuid references doctors(id) on delete set null,
  performed_by_staff_id uuid references staff(id) on delete set null,
  status order_status not null default 'ordered',
  priority text not null default 'routine',
  result_text text,
  result_values jsonb,
  result_file_url text,
  ordered_at timestamptz not null default now(),
  completed_at timestamptz,
  notes text
);
create index on diagnostic_orders (kind, status);
create index on diagnostic_orders (patient_id);
create index on diagnostic_orders (ordered_at);

-- ---------- العمليات ----------
create table operations (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  patient_id uuid not null references patients(id) on delete cascade,
  visit_id uuid references visits(id) on delete set null,
  service_id uuid references services(id) on delete set null,
  surgeon_id uuid references doctors(id) on delete set null,
  anesthetist_id uuid references doctors(id) on delete set null,
  assistants jsonb not null default '[]'::jsonb,     -- [{doctor_id, role, share_percent}]
  nurses jsonb not null default '[]'::jsonb,
  operating_room text,
  status operation_status not null default 'scheduled',
  scheduled_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  anesthesia_type text,
  outcome text,
  complications text,
  total_amount numeric(12,2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);
create index on operations (status);
create index on operations (scheduled_at);
create index on operations (surgeon_id);

-- ---------- المصروفات ----------
create table expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category expense_category not null,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  department_id uuid references departments(id) on delete set null,
  vendor text,
  reference text,
  payroll_run_id uuid,
  created_at timestamptz not null default now(),
  created_by uuid
);
create index on expenses (expense_date);
create index on expenses (category);

-- ---------- نسب الأطباء الشهرية ----------
create table doctor_commissions (
  id uuid primary key default gen_random_uuid(),
  period_month date not null,                        -- أول يوم في الشهر
  doctor_id uuid not null references doctors(id) on delete cascade,
  visits_count int not null default 0,
  items_count int not null default 0,
  gross_revenue numeric(12,2) not null default 0,
  commission_amount numeric(12,2) not null default 0,
  hospital_amount numeric(12,2) not null default 0,
  adjustments numeric(12,2) not null default 0,
  net_payable numeric(12,2) not null default 0,
  status payroll_status not null default 'draft',
  notes text,
  computed_at timestamptz not null default now(),
  approved_at timestamptz,
  unique (period_month, doctor_id)
);
create index on doctor_commissions (period_month);

-- ---------- المرتبات ----------
create table payroll_runs (
  id uuid primary key default gen_random_uuid(),
  period_month date not null unique,
  status payroll_status not null default 'draft',
  total_amount numeric(12,2) not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  paid_at timestamptz
);

create table payroll_items (
  id uuid primary key default gen_random_uuid(),
  payroll_run_id uuid not null references payroll_runs(id) on delete cascade,
  staff_id uuid references staff(id) on delete set null,
  doctor_id uuid references doctors(id) on delete set null,
  base_salary numeric(12,2) not null default 0,
  allowances numeric(12,2) not null default 0,
  overtime numeric(12,2) not null default 0,
  bonus numeric(12,2) not null default 0,
  commission_amount numeric(12,2) not null default 0,
  deductions numeric(12,2) not null default 0,
  insurance_deduction numeric(12,2) not null default 0,
  absence_days numeric(5,2) not null default 0,
  absence_deduction numeric(12,2) not null default 0,
  net_amount numeric(12,2) not null default 0,
  notes text,
  check (staff_id is not null or doctor_id is not null)
);
create index on payroll_items (payroll_run_id);
alter table expenses add constraint expenses_payroll_fk
  foreign key (payroll_run_id) references payroll_runs(id) on delete set null;

-- ---------- حضور وغياب الموظفين ----------
create table staff_attendance (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  work_date date not null,
  check_in time,
  check_out time,
  status text not null default 'present',             -- present/absent/leave/sick/off
  overtime_hours numeric(5,2) not null default 0,
  notes text,
  unique (staff_id, work_date)
);
create index on staff_attendance (work_date);

-- ---------- مستهدفات شهرية (لقياس الأداء) ----------
create table monthly_targets (
  id uuid primary key default gen_random_uuid(),
  period_month date not null,
  department_id uuid references departments(id) on delete cascade,
  revenue_target numeric(12,2) not null default 0,
  visits_target int not null default 0,
  unique (period_month, department_id)
);

-- ---------- استبيان رضا المرضى ----------
create table patient_feedback (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid references visits(id) on delete set null,
  patient_id uuid references patients(id) on delete set null,
  doctor_id uuid references doctors(id) on delete set null,
  department_id uuid references departments(id) on delete set null,
  rating int not null check (rating between 1 and 5),
  wait_time_rating int check (wait_time_rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);
create index on patient_feedback (doctor_id);
create index on patient_feedback (created_at);

-- ---------- المستخدمون والأدوار ----------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role app_role not null default 'viewer',
  doctor_id uuid references doctors(id) on delete set null,
  staff_id uuid references staff(id) on delete set null,
  department_id uuid references departments(id) on delete set null,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- سجل التغييرات ----------
create table audit_log (
  id bigserial primary key,
  table_name text not null,
  record_id uuid,
  action text not null,
  actor uuid,
  diff jsonb,
  created_at timestamptz not null default now()
);
create index on audit_log (table_name, created_at desc);
