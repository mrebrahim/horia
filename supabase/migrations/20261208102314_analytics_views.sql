-- لوحات التحليل + اللوحة العامة المجمّعة (بدون بيانات شخصية).
-- NOTE: هذا الملف هو ما طُبِّق فعليًا على المشروع (migration: analytics_views).

create view v_doctor_monthly as
select date_trunc('month', v.visit_date)::date as period_month,
  d.id as doctor_id, d.full_name as doctor_name, d.specialty, dep.name as department_name,
  count(distinct v.id) as visits_count,
  count(distinct v.patient_id) as unique_patients,
  count(distinct case when v.visit_type = 'new' then v.id end) as new_visits,
  count(distinct case when v.visit_type = 'followup' then v.id end) as followup_visits,
  coalesce(sum(vi.amount),0) as gross_revenue,
  coalesce(sum(vi.doctor_share_amount),0) as doctor_share,
  coalesce(sum(vi.hospital_share_amount),0) as hospital_share,
  round(coalesce(sum(vi.amount),0) / nullif(count(distinct v.id),0), 2) as avg_revenue_per_visit,
  round(100.0 * count(distinct case when v.visit_type = 'followup' then v.id end)
        / nullif(count(distinct v.id),0), 1) as followup_rate_pct,
  round(avg(extract(epoch from (v.started_at - v.arrived_at))/60.0)::numeric, 1) as avg_wait_minutes,
  round(avg(extract(epoch from (v.ended_at - v.started_at))/60.0)::numeric, 1) as avg_consult_minutes
from visits v
join doctors d on d.id = v.doctor_id
left join departments dep on dep.id = d.department_id
left join visit_items vi on vi.visit_id = v.id
where v.status <> 'cancelled'
group by 1,2,3,4,5;

create view v_doctor_scorecard as
with appts as (
  select doctor_id, date_trunc('month', scheduled_at)::date as period_month,
         count(*) as appointments,
         count(*) filter (where status = 'no_show') as no_shows,
         count(*) filter (where status = 'cancelled') as cancelled
  from appointments group by 1,2
), fb as (
  select doctor_id, date_trunc('month', created_at)::date as period_month,
         round(avg(rating)::numeric,2) as avg_rating, count(*) as reviews
  from patient_feedback group by 1,2
)
select m.period_month, m.doctor_id, m.doctor_name, m.specialty, m.department_name,
  m.visits_count, m.unique_patients, m.new_visits, m.followup_visits,
  m.gross_revenue, m.doctor_share, m.hospital_share,
  m.avg_revenue_per_visit, m.followup_rate_pct, m.avg_wait_minutes, m.avg_consult_minutes,
  coalesce(a.appointments,0) as appointments, coalesce(a.no_shows,0) as no_shows,
  round(100.0 * coalesce(a.no_shows,0) / nullif(a.appointments,0), 1) as no_show_rate_pct,
  f.avg_rating, coalesce(f.reviews,0) as reviews,
  -- مؤشر أداء من 100: الحجم 30 + الإيراد/زيارة 25 + الإعادة 20 + التقييم 15 + الالتزام 10
  round((
     30 * least(m.visits_count::numeric / nullif((select max(visits_count) from v_doctor_monthly x
           where x.period_month = m.period_month),0), 1)
   + 25 * least(m.avg_revenue_per_visit / nullif((select max(avg_revenue_per_visit) from v_doctor_monthly x
           where x.period_month = m.period_month),0), 1)
   + 20 * least(coalesce(m.followup_rate_pct,0) / 60.0, 1)
   + 15 * coalesce(f.avg_rating,3.5) / 5.0
   + 10 * (1 - least(coalesce(100.0 * a.no_shows / nullif(a.appointments,0), 10) / 100.0, 1))
  )::numeric, 1) as performance_score
from v_doctor_monthly m
left join appts a on a.doctor_id = m.doctor_id and a.period_month = m.period_month
left join fb f on f.doctor_id = m.doctor_id and f.period_month = m.period_month;

create view v_department_monthly as
select date_trunc('month', v.visit_date)::date as period_month,
  dep.id as department_id, dep.name as department_name, dep.kind,
  count(distinct v.id) as visits_count, count(distinct v.patient_id) as unique_patients,
  coalesce(sum(vi.amount),0) as gross_revenue,
  coalesce(sum(vi.doctor_share_amount),0) as doctor_share,
  coalesce(sum(vi.hospital_share_amount),0) as hospital_share,
  round(coalesce(sum(vi.amount),0) / nullif(count(distinct v.id),0),2) as avg_revenue_per_visit
from visits v
join departments dep on dep.id = v.department_id
left join visit_items vi on vi.visit_id = v.id
where v.status <> 'cancelled'
group by 1,2,3,4;

create view v_service_monthly as
select date_trunc('month', v.visit_date)::date as period_month,
  s.id as service_id, s.name as service_name, s.category, dep.name as department_name,
  count(*) as times_used, sum(vi.qty) as total_qty, sum(vi.amount) as revenue,
  sum(vi.doctor_share_amount) as doctor_share,
  sum(vi.amount) - sum(vi.doctor_share_amount) - sum(s.cost * vi.qty) as estimated_margin
from visit_items vi
join visits v on v.id = vi.visit_id
join services s on s.id = vi.service_id
left join departments dep on dep.id = s.department_id
where v.status <> 'cancelled'
group by 1,2,3,4,5;

create view v_monthly_pnl as
with rev as (
  select date_trunc('month', v.visit_date)::date as period_month,
         sum(vi.amount) as gross_revenue, sum(vi.doctor_share_amount) as doctor_share,
         count(distinct v.id) as visits_count
  from visits v join visit_items vi on vi.visit_id = v.id
  where v.status <> 'cancelled' group by 1
), collected as (
  select date_trunc('month', paid_at)::date as period_month, sum(amount) as collected
  from payments group by 1
), exp as (
  select date_trunc('month', expense_date)::date as period_month,
         sum(amount) as total_expenses,
         sum(amount) filter (where category = 'salaries') as salaries,
         sum(amount) filter (where category = 'doctor_commissions') as commissions,
         sum(amount) filter (where category not in ('salaries','doctor_commissions')) as operating_expenses
  from expenses group by 1
)
select coalesce(r.period_month, e.period_month, c.period_month) as period_month,
  coalesce(r.gross_revenue,0) as gross_revenue, coalesce(c.collected,0) as collected,
  coalesce(r.visits_count,0) as visits_count, coalesce(e.total_expenses,0) as total_expenses,
  coalesce(e.salaries,0) as salaries, coalesce(e.commissions,0) as doctor_commissions,
  coalesce(e.operating_expenses,0) as operating_expenses,
  coalesce(r.gross_revenue,0) - coalesce(e.total_expenses,0) as net_profit,
  round(100.0 * (coalesce(r.gross_revenue,0) - coalesce(e.total_expenses,0))
        / nullif(coalesce(r.gross_revenue,0),0), 1) as net_margin_pct
from rev r
full join exp e on e.period_month = r.period_month
full join collected c on c.period_month = coalesce(r.period_month, e.period_month);

create view v_daily_stats as
select v.visit_date, count(*) as visits, count(distinct v.patient_id) as patients,
  count(*) filter (where v.visit_type = 'new') as new_patients,
  count(*) filter (where v.status = 'waiting') as waiting,
  count(*) filter (where v.status = 'completed') as completed,
  coalesce(sum(v.gross_amount),0) as revenue
from visits v where v.status <> 'cancelled' group by 1;

create view v_live_queue as
select v.id as visit_id, v.visit_no, v.queue_number, v.status, v.arrived_at,
  v.department_id, dep.name as department_name, v.doctor_id, d.full_name as doctor_name,
  p.id as patient_id, p.mrn, p.full_name as patient_name, p.phone,
  v.visit_type, v.net_amount, v.paid_amount
from visits v
left join departments dep on dep.id = v.department_id
left join doctors d on d.id = v.doctor_id
join patients p on p.id = v.patient_id
where v.visit_date = current_date and v.status in ('waiting','in_progress')
order by v.department_id, v.queue_number;

-- ===== اللوحة العامة: أرقام مجمّعة فقط =====
create view v_public_today as
select current_date as today,
  (select count(*) from visits where visit_date = current_date and status <> 'cancelled') as visits_today,
  (select count(*) from visits where visit_date = current_date and status = 'waiting') as waiting_now,
  (select count(*) from visits where visit_date = current_date and status = 'completed') as completed_today,
  (select count(*) from visits where visit_date = current_date and visit_type = 'new' and status <> 'cancelled') as new_patients_today,
  (select count(*) from doctors where is_active) as active_doctors,
  (select count(*) from departments where is_active) as active_departments,
  (select count(*) from diagnostic_orders where kind = 'lab' and ordered_at::date = current_date) as lab_orders_today,
  (select count(*) from diagnostic_orders where kind = 'radiology' and ordered_at::date = current_date) as radiology_orders_today,
  (select count(*) from operations where scheduled_at::date = current_date) as operations_today,
  (select count(*) from visits where visit_date >= date_trunc('month', current_date) and status <> 'cancelled') as visits_this_month;

create view v_public_department_today as
select dep.name as department_name, dep.kind,
  count(v.id) filter (where v.visit_date = current_date and v.status <> 'cancelled') as visits_today,
  count(v.id) filter (where v.visit_date = current_date and v.status = 'waiting') as waiting_now,
  count(v.id) filter (where v.visit_date >= date_trunc('month', current_date) and v.status <> 'cancelled') as visits_this_month
from departments dep
left join visits v on v.department_id = dep.id
where dep.is_active
group by dep.id, dep.name, dep.kind
order by 3 desc;

create view v_public_trend_30d as
select d.day::date as day,
  coalesce(count(v.id) filter (where v.status <> 'cancelled'),0) as visits
from generate_series(current_date - interval '29 days', current_date, interval '1 day') d(day)
left join visits v on v.visit_date = d.day::date
group by 1 order by 1;

create view v_public_monthly_summary as
select to_char(date_trunc('month', visit_date), 'YYYY-MM') as month,
  count(*) as visits, count(distinct patient_id) as patients
from visits where status <> 'cancelled'
  and visit_date >= (date_trunc('month', current_date) - interval '11 months')
group by 1 order by 1;
