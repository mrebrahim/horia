-- ============================================================
-- (تكملة الإصلاحات — تُنفَّذ بعد إضافة قيمة 'inherit')
-- ============================================================

alter table services alter column doctor_share_type set default 'inherit';

-- (2) دالة حساب النسبة: كانت تستخدم متغير record واحد لثلاثة جداول
--     بأسماء أعمدة مختلفة فتفشل بـ "record has no field share_type".
--     + احترام 'none' كقرار صريح بعدم إعطاء نسبة.
create or replace function calc_doctor_share(
  p_doctor_id uuid, p_service_id uuid, p_amount numeric, p_qty numeric default 1
) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  v_type  share_type;
  v_pct   numeric;
  v_fixed numeric;
  v       numeric := 0;
begin
  if p_doctor_id is null then return 0; end if;

  -- 1) اتفاق خاص بين الطبيب وهذه الخدمة (أعلى أولوية)
  if p_service_id is not null then
    select dsr.share_type, dsr.share_percent, dsr.share_fixed
      into v_type, v_pct, v_fixed
    from doctor_service_rates dsr
    where dsr.doctor_id = p_doctor_id and dsr.service_id = p_service_id;
  end if;

  -- 2) ما تقوله الخدمة نفسها
  if v_type is null and p_service_id is not null then
    select s.doctor_share_type, s.doctor_share_percent, s.doctor_share_fixed
      into v_type, v_pct, v_fixed
    from services s where s.id = p_service_id;

    if v_type = 'none' then return 0; end if;
    if v_type = 'inherit' then v_type := null; end if;
  end if;

  -- 3) النسبة الافتراضية للطبيب
  if v_type is null then
    select d.share_type, d.share_percent, d.share_fixed
      into v_type, v_pct, v_fixed
    from doctors d where d.id = p_doctor_id;
  end if;

  if v_type is null or v_type in ('none','inherit') then return 0; end if;

  if v_type = 'percent' then
    v := round(p_amount * coalesce(v_pct, 0) / 100.0, 2);
  elsif v_type = 'fixed' then
    v := round(coalesce(v_fixed, 0) * coalesce(p_qty, 1), 2);
  end if;

  return least(greatest(v, 0), greatest(p_amount, 0));
end $$;

-- (3) نسبة الإيراد للطبيب الذي نفّذ الخدمة فعلًا، لا لصاحب الزيارة.
--     قبل الإصلاح: زيارة فيها عملية لطبيب آخر كانت تُنسب بالكامل لطبيب
--     العيادة، فيظهر بإيراد ونسبة ليست له، والجرّاح لا يظهر إطلاقًا.
create or replace view v_doctor_monthly as
with items as (
  select vi.doctor_id,
         date_trunc('month', v.visit_date)::date as period_month,
         vi.visit_id, v.patient_id, v.visit_type,
         v.arrived_at, v.started_at, v.ended_at,
         sum(vi.amount) as amount,
         sum(vi.doctor_share_amount) as doctor_share,
         sum(vi.hospital_share_amount) as hospital_share
  from visit_items vi
  join visits v on v.id = vi.visit_id
  where v.status <> 'cancelled' and vi.doctor_id is not null
  group by vi.doctor_id, 2, vi.visit_id, v.patient_id, v.visit_type,
           v.arrived_at, v.started_at, v.ended_at
)
select i.period_month,
  d.id as doctor_id, d.full_name as doctor_name, d.specialty, dep.name as department_name,
  count(*)::bigint as visits_count,
  count(distinct i.patient_id)::bigint as unique_patients,
  count(*) filter (where i.visit_type = 'new')::bigint as new_visits,
  count(*) filter (where i.visit_type = 'followup')::bigint as followup_visits,
  sum(i.amount) as gross_revenue,
  sum(i.doctor_share) as doctor_share,
  sum(i.hospital_share) as hospital_share,
  round(sum(i.amount) / nullif(count(*),0), 2) as avg_revenue_per_visit,
  round(100.0 * count(*) filter (where i.visit_type = 'followup') / nullif(count(*),0), 1) as followup_rate_pct,
  round(avg(extract(epoch from (i.started_at - i.arrived_at))/60.0)::numeric, 1) as avg_wait_minutes,
  round(avg(extract(epoch from (i.ended_at - i.started_at))/60.0)::numeric, 1) as avg_consult_minutes
from items i
join doctors d on d.id = i.doctor_id
left join departments dep on dep.id = d.department_id
group by 1,2,3,4,5;

-- وكذلك الأقسام: الخدمة تُنسب لقسمها (التحليل للمعمل، الأشعة لقسم الأشعة،
-- العملية لغرف العمليات) وليس للعيادة التي سجّلت الزيارة.
create or replace view v_department_monthly as
with items as (
  select coalesce(s.department_id, v.department_id) as department_id,
         date_trunc('month', v.visit_date)::date as period_month,
         vi.visit_id, v.patient_id,
         sum(vi.amount) as amount,
         sum(vi.doctor_share_amount) as doctor_share,
         sum(vi.hospital_share_amount) as hospital_share
  from visit_items vi
  join visits v on v.id = vi.visit_id
  left join services s on s.id = vi.service_id
  where v.status <> 'cancelled'
  group by 1, 2, vi.visit_id, v.patient_id
)
select i.period_month, dep.id as department_id, dep.name as department_name, dep.kind,
  count(*)::bigint as visits_count,
  count(distinct i.patient_id)::bigint as unique_patients,
  sum(i.amount) as gross_revenue,
  sum(i.doctor_share) as doctor_share,
  sum(i.hospital_share) as hospital_share,
  round(sum(i.amount) / nullif(count(*),0), 2) as avg_revenue_per_visit
from items i
join departments dep on dep.id = i.department_id
group by 1,2,3,4;

-- (4) حذف الزيارة كان يترك المدفوعات معلّقة (visit_id = null) فتُحسب
--     في "المحصّل" بدون زيارة مقابلة.
delete from payments where visit_id is null and patient_id is null;

alter table payments drop constraint if exists payments_visit_id_fkey;
alter table payments add constraint payments_visit_id_fkey
  foreign key (visit_id) references visits(id) on delete cascade;

alter table payments drop constraint if exists payments_patient_id_fkey;
alter table payments add constraint payments_patient_id_fkey
  foreign key (patient_id) references patients(id) on delete cascade;

-- (5) فحص الأدوار داخل compute_doctor_commissions أيضًا
create or replace function compute_doctor_commissions(p_month date)
returns table (doctor_id uuid, doctor_name text, visits_count int, gross_revenue numeric,
               commission_amount numeric, net_payable numeric)
language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_month)::date;
begin
  if not has_role(array['admin','manager','accountant']::app_role[]) then
    raise exception 'حساب نسب الأطباء للإدارة والحسابات فقط';
  end if;

  insert into doctor_commissions as dc
    (period_month, doctor_id, visits_count, items_count, gross_revenue,
     commission_amount, hospital_amount, net_payable, computed_at)
  select m, vi.doctor_id, count(distinct vi.visit_id), count(*),
         sum(vi.amount), sum(vi.doctor_share_amount), sum(vi.hospital_share_amount),
         sum(vi.doctor_share_amount), now()
  from visit_items vi
  join visits v on v.id = vi.visit_id
  where v.visit_date >= m and v.visit_date < (m + interval '1 month')
    and v.status <> 'cancelled' and vi.doctor_id is not null
  group by vi.doctor_id
  on conflict (period_month, doctor_id) do update set
    visits_count = excluded.visits_count, items_count = excluded.items_count,
    gross_revenue = excluded.gross_revenue, commission_amount = excluded.commission_amount,
    hospital_amount = excluded.hospital_amount,
    net_payable = excluded.commission_amount + dc.adjustments, computed_at = now()
  where dc.status = 'draft';

  return query
  select dc.doctor_id, d.full_name, dc.visits_count, dc.gross_revenue,
         dc.commission_amount, dc.net_payable
  from doctor_commissions dc join doctors d on d.id = dc.doctor_id
  where dc.period_month = m order by dc.commission_amount desc;
end $$;
