-- دوال العمل والمحرّكات: حساب نسب الأطباء، إجماليات الزيارة، رقم الدور،
-- تصنيف كشف/إعادة، كشف نسب الشهر، توليد واعتماد مسيّر المرتبات، وتسجيل الاستقبال.
-- NOTE: هذا الملف هو ما طُبِّق فعليًا على المشروع (migration: business_logic).

create or replace function calc_doctor_share(
  p_doctor_id uuid, p_service_id uuid, p_amount numeric, p_qty numeric default 1
) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare r record; v numeric := 0;
begin
  if p_doctor_id is null then return 0; end if;
  select share_type, share_percent, share_fixed into r
  from doctor_service_rates where doctor_id = p_doctor_id and service_id = p_service_id;
  if r is null and p_service_id is not null then
    select doctor_share_type, doctor_share_percent, doctor_share_fixed into r
    from services where id = p_service_id and doctor_share_type <> 'none'
      and (doctor_share_percent > 0 or doctor_share_fixed > 0);
  end if;
  if r is null then
    select share_type, share_percent, share_fixed into r from doctors where id = p_doctor_id;
  end if;
  if r is null then return 0; end if;
  if r.share_type = 'percent' then
    v := round(p_amount * coalesce(r.share_percent,0) / 100.0, 2);
  elsif r.share_type = 'fixed' then
    v := round(coalesce(r.share_fixed,0) * coalesce(p_qty,1), 2);
  else v := 0; end if;
  return least(greatest(v, 0), greatest(p_amount, 0));
end $$;

create or replace function trg_visit_item_calc() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_doc uuid;
begin
  if new.unit_price is null or new.unit_price = 0 then
    select price into new.unit_price from services where id = new.service_id;
    new.unit_price := coalesce(new.unit_price, 0);
  end if;
  if new.description is null then
    select name into new.description from services where id = new.service_id;
  end if;
  new.amount := round(greatest(new.qty * new.unit_price - coalesce(new.discount,0), 0), 2);
  v_doc := new.doctor_id;
  if v_doc is null then
    select doctor_id into v_doc from visits where id = new.visit_id;
    new.doctor_id := v_doc;
  end if;
  new.doctor_share_amount := calc_doctor_share(v_doc, new.service_id, new.amount, new.qty);
  new.hospital_share_amount := round(new.amount - new.doctor_share_amount, 2);
  return new;
end $$;

create trigger visit_items_calc before insert or update on visit_items
for each row execute function trg_visit_item_calc();

create or replace function recalc_visit(p_visit_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g numeric; ds numeric; hs numeric; cov numeric; pay numeric;
begin
  select coalesce(sum(amount),0), coalesce(sum(doctor_share_amount),0), coalesce(sum(hospital_share_amount),0)
    into g, ds, hs from visit_items where visit_id = p_visit_id;
  select coalesce(i.coverage_percent,0) into cov
  from visits v left join insurers i on i.id = v.insurer_id where v.id = p_visit_id;
  select coalesce(sum(amount),0) into pay from payments where visit_id = p_visit_id;
  update visits v set
    gross_amount = g,
    insurance_amount = round(greatest(g - coalesce(v.discount,0),0) * coalesce(cov,0) / 100.0, 2),
    net_amount = round(greatest(g - coalesce(v.discount,0),0) * (1 - coalesce(cov,0)/100.0), 2),
    doctor_share_total = ds, hospital_share_total = hs, paid_amount = pay
  where v.id = p_visit_id;
end $$;

create or replace function trg_visit_items_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform recalc_visit(coalesce(new.visit_id, old.visit_id));
  return null;
end $$;

create trigger visit_items_after after insert or update or delete on visit_items
for each row execute function trg_visit_items_after();
create trigger payments_after after insert or update or delete on payments
for each row execute function trg_visit_items_after();

create or replace function trg_visit_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare cov numeric := 0;
begin
  if new.discount is distinct from old.discount or new.insurer_id is distinct from old.insurer_id then
    select coalesce(coverage_percent,0) into cov from insurers where id = new.insurer_id;
    new.insurance_amount := round(greatest(new.gross_amount - coalesce(new.discount,0),0) * coalesce(cov,0)/100.0, 2);
    new.net_amount := round(greatest(new.gross_amount - coalesce(new.discount,0),0) * (1 - coalesce(cov,0)/100.0), 2);
  end if;
  if new.status = 'completed' and old.status <> 'completed' and new.ended_at is null then
    new.ended_at := now();
  end if;
  if new.status = 'in_progress' and old.status = 'waiting' and new.started_at is null then
    new.started_at := now();
  end if;
  return new;
end $$;

create trigger visits_before_update before update on visits
for each row execute function trg_visit_before_update();

create or replace function trg_visit_queue() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.queue_number is null then
    select coalesce(max(queue_number),0) + 1 into new.queue_number
    from visits
    where visit_date = new.visit_date
      and ((new.doctor_id is not null and doctor_id = new.doctor_id)
        or (new.doctor_id is null and department_id = new.department_id));
  end if;
  return new;
end $$;

create trigger visits_queue before insert on visits
for each row execute function trg_visit_queue();

create or replace function trg_visit_classify() returns trigger
language plpgsql security definer set search_path = public as $$
declare w int; last_visit date;
begin
  if new.visit_type is null or new.visit_type = 'new' then
    select followup_window_days into w from doctors where id = new.doctor_id;
    if w is not null then
      select max(visit_date) into last_visit from visits
      where patient_id = new.patient_id and doctor_id = new.doctor_id and status <> 'cancelled';
      if last_visit is not null and new.visit_date - last_visit <= w then
        new.visit_type := 'followup';
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger visits_classify before insert on visits
for each row execute function trg_visit_classify();

create or replace function compute_doctor_commissions(p_month date)
returns table (doctor_id uuid, doctor_name text, visits_count int, gross_revenue numeric,
               commission_amount numeric, net_payable numeric)
language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_month)::date;
begin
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
  select dc.doctor_id, d.full_name, dc.visits_count, dc.gross_revenue, dc.commission_amount, dc.net_payable
  from doctor_commissions dc join doctors d on d.id = dc.doctor_id
  where dc.period_month = m order by dc.commission_amount desc;
end $$;

-- generate_payroll / approve_payroll / reception_checkin:
-- النسخة النهائية (مع فحص الأدوار) موجودة في 20261208103000_rls_security.sql
