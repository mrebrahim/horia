-- ============================================================
-- الحماية والصلاحيات (RLS) + الأدوار + حماية الدوال الإدارية
-- ⚠️ لازم يتطبّق قبل تشغيل النظام على بيانات حقيقية.
-- ============================================================

create or replace function my_role() returns app_role
language sql stable security definer set search_path = public as $$
  select coalesce((select role from profiles where id = auth.uid() and is_active), 'viewer'::app_role);
$$;

create or replace function has_role(roles app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select my_role() = any(roles);
$$;

create or replace function is_staff_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and is_active);
$$;

create or replace function my_doctor_id() returns uuid
language sql stable security definer set search_path = public as $$
  select doctor_id from profiles where id = auth.uid() and is_active;
$$;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email), 'viewer')
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function handle_new_user();

-- تشغيل RLS على كل الجداول
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- البيانات المرجعية: قراءة للمسجلين، تعديل للإدارة
do $$
declare t text;
begin
  foreach t in array array['departments','services','insurers','doctors','doctor_schedules',
                           'doctor_time_off','doctor_service_rates','settings','monthly_targets']
  loop
    execute format($f$
      create policy "read_ref_%1$s" on public.%1$I for select to authenticated using (is_staff_user());
      create policy "write_ref_%1$s" on public.%1$I for all to authenticated
        using (has_role(array['admin','manager']::app_role[]))
        with check (has_role(array['admin','manager']::app_role[]));
    $f$, t);
  end loop;
end $$;

create policy "staff_read" on staff for select to authenticated
  using (has_role(array['admin','manager','accountant','reception']::app_role[]));
create policy "staff_write" on staff for all to authenticated
  using (has_role(array['admin','manager']::app_role[]))
  with check (has_role(array['admin','manager']::app_role[]));

create policy "attendance_rw" on staff_attendance for all to authenticated
  using (has_role(array['admin','manager','accountant']::app_role[]))
  with check (has_role(array['admin','manager','accountant']::app_role[]));
create policy "payroll_runs_rw" on payroll_runs for all to authenticated
  using (has_role(array['admin','manager','accountant']::app_role[]))
  with check (has_role(array['admin','manager','accountant']::app_role[]));
create policy "payroll_items_rw" on payroll_items for all to authenticated
  using (has_role(array['admin','manager','accountant']::app_role[]))
  with check (has_role(array['admin','manager','accountant']::app_role[]));

create policy "commissions_manage" on doctor_commissions for all to authenticated
  using (has_role(array['admin','manager','accountant']::app_role[]))
  with check (has_role(array['admin','manager','accountant']::app_role[]));
create policy "commissions_own" on doctor_commissions for select to authenticated
  using (doctor_id = my_doctor_id());

create policy "expenses_rw" on expenses for all to authenticated
  using (has_role(array['admin','manager','accountant']::app_role[]))
  with check (has_role(array['admin','manager','accountant']::app_role[]));

create policy "patients_read" on patients for select to authenticated using (is_staff_user());
create policy "patients_write" on patients for all to authenticated
  using (has_role(array['admin','manager','reception','doctor','nurse']::app_role[]))
  with check (has_role(array['admin','manager','reception','doctor','nurse']::app_role[]));

create policy "appointments_read" on appointments for select to authenticated using (is_staff_user());
create policy "appointments_write" on appointments for all to authenticated
  using (has_role(array['admin','manager','reception','doctor','nurse']::app_role[]))
  with check (has_role(array['admin','manager','reception','doctor','nurse']::app_role[]));

create policy "visits_read" on visits for select to authenticated using (is_staff_user());
create policy "visits_write" on visits for all to authenticated
  using (has_role(array['admin','manager','reception','doctor','nurse']::app_role[]))
  with check (has_role(array['admin','manager','reception','doctor','nurse']::app_role[]));

create policy "visit_items_read" on visit_items for select to authenticated using (is_staff_user());
create policy "visit_items_write" on visit_items for all to authenticated
  using (has_role(array['admin','manager','reception','doctor','accountant']::app_role[]))
  with check (has_role(array['admin','manager','reception','doctor','accountant']::app_role[]));

create policy "payments_read" on payments for select to authenticated
  using (has_role(array['admin','manager','reception','accountant']::app_role[]));
create policy "payments_write" on payments for all to authenticated
  using (has_role(array['admin','manager','reception','accountant']::app_role[]))
  with check (has_role(array['admin','manager','reception','accountant']::app_role[]));

create policy "rx_read" on prescriptions for select to authenticated using (is_staff_user());
create policy "rx_write" on prescriptions for all to authenticated
  using (has_role(array['admin','manager','doctor','reception']::app_role[]))
  with check (has_role(array['admin','manager','doctor','reception']::app_role[]));
create policy "rx_items_read" on prescription_items for select to authenticated using (is_staff_user());
create policy "rx_items_write" on prescription_items for all to authenticated
  using (has_role(array['admin','manager','doctor','reception']::app_role[]))
  with check (has_role(array['admin','manager','doctor','reception']::app_role[]));

create policy "orders_read" on diagnostic_orders for select to authenticated using (is_staff_user());
create policy "orders_write" on diagnostic_orders for all to authenticated
  using (has_role(array['admin','manager','doctor','nurse','lab','radiology','reception']::app_role[]))
  with check (has_role(array['admin','manager','doctor','nurse','lab','radiology','reception']::app_role[]));

create policy "ops_read" on operations for select to authenticated using (is_staff_user());
create policy "ops_write" on operations for all to authenticated
  using (has_role(array['admin','manager','doctor','nurse']::app_role[]))
  with check (has_role(array['admin','manager','doctor','nurse']::app_role[]));

create policy "feedback_read" on patient_feedback for select to authenticated
  using (has_role(array['admin','manager']::app_role[]));
create policy "feedback_insert" on patient_feedback for insert to authenticated
  with check (is_staff_user());

create policy "profiles_self" on profiles for select to authenticated using (id = auth.uid());
create policy "profiles_admin_read" on profiles for select to authenticated
  using (has_role(array['admin','manager']::app_role[]));
create policy "profiles_admin_write" on profiles for all to authenticated
  using (has_role(array['admin']::app_role[]))
  with check (has_role(array['admin']::app_role[]));

create policy "audit_read" on audit_log for select to authenticated
  using (has_role(array['admin','manager']::app_role[]));

-- ===== الصلاحيات على اللوحات =====
do $$
declare v text;
begin
  for v in select viewname from pg_views where schemaname = 'public' loop
    execute format('revoke all on public.%I from anon', v);
  end loop;
end $$;

grant select on v_public_today, v_public_department_today,
               v_public_trend_30d, v_public_monthly_summary to anon;
grant select on v_doctor_monthly, v_doctor_scorecard, v_department_monthly,
                v_service_monthly, v_monthly_pnl, v_daily_stats, v_live_queue to authenticated;

-- ===== الدوال الإدارية: فحص الأدوار جوه الدالة =====
create or replace function generate_payroll(p_month date) returns uuid
language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_month)::date; run_id uuid; tot numeric;
begin
  if not has_role(array['admin','manager','accountant']::app_role[]) then
    raise exception 'غير مصرّح لك بتوليد المرتبات';
  end if;

  select id into run_id from payroll_runs where period_month = m;
  if run_id is null then
    insert into payroll_runs (period_month) values (m) returning id into run_id;
  else
    if (select status from payroll_runs where id = run_id) <> 'draft' then
      raise exception 'مسيّر الشهر % معتمد بالفعل ولا يمكن إعادة توليده', m;
    end if;
    delete from payroll_items where payroll_run_id = run_id;
  end if;

  perform compute_doctor_commissions(m);

  insert into payroll_items (payroll_run_id, staff_id, base_salary, allowances, insurance_deduction,
                             absence_days, absence_deduction, overtime, net_amount)
  select run_id, s.id, s.base_salary, s.allowances, s.insurance_deduction,
         coalesce(a.absent_days,0),
         round(coalesce(a.absent_days,0) * s.base_salary / 30.0, 2),
         round(coalesce(a.ot_hours,0) * (s.base_salary / 30.0 / 8.0) * 1.5, 2),
         round(s.base_salary + s.allowances - s.insurance_deduction
               - coalesce(a.absent_days,0) * s.base_salary / 30.0
               + coalesce(a.ot_hours,0) * (s.base_salary / 30.0 / 8.0) * 1.5, 2)
  from staff s
  left join (
    select staff_id,
           sum(case when status = 'absent' then 1 else 0 end) as absent_days,
           sum(overtime_hours) as ot_hours
    from staff_attendance
    where work_date >= m and work_date < (m + interval '1 month')
    group by staff_id
  ) a on a.staff_id = s.id
  where s.is_active;

  insert into payroll_items (payroll_run_id, doctor_id, base_salary, commission_amount, net_amount)
  select run_id, d.id, d.base_salary, coalesce(dc.net_payable,0),
         round(d.base_salary + coalesce(dc.net_payable,0), 2)
  from doctors d
  left join doctor_commissions dc on dc.doctor_id = d.id and dc.period_month = m
  where d.is_active and (d.base_salary > 0 or coalesce(dc.net_payable,0) > 0);

  select coalesce(sum(net_amount),0) into tot from payroll_items where payroll_run_id = run_id;
  update payroll_runs set total_amount = tot where id = run_id;
  return run_id;
end $$;

create or replace function approve_payroll(p_run_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r record; sal numeric; com numeric;
begin
  if not has_role(array['admin','manager']::app_role[]) then
    raise exception 'اعتماد المرتبات للإدارة فقط';
  end if;
  select * into r from payroll_runs where id = p_run_id;
  if r is null then raise exception 'المسيّر غير موجود'; end if;
  if r.status <> 'draft' then raise exception 'المسيّر معتمد بالفعل'; end if;

  select coalesce(sum(net_amount),0) into sal from payroll_items
    where payroll_run_id = p_run_id and staff_id is not null;
  select coalesce(sum(net_amount),0) into com from payroll_items
    where payroll_run_id = p_run_id and doctor_id is not null;

  delete from expenses where payroll_run_id = p_run_id;
  if sal > 0 then
    insert into expenses (expense_date, category, description, amount, payroll_run_id)
    values ((r.period_month + interval '1 month - 1 day')::date, 'salaries',
            'مرتبات الموظفين — ' || to_char(r.period_month,'YYYY-MM'), sal, p_run_id);
  end if;
  if com > 0 then
    insert into expenses (expense_date, category, description, amount, payroll_run_id)
    values ((r.period_month + interval '1 month - 1 day')::date, 'doctor_commissions',
            'نسب ومستحقات الأطباء — ' || to_char(r.period_month,'YYYY-MM'), com, p_run_id);
  end if;

  update doctor_commissions set status = 'approved', approved_at = now()
  where period_month = r.period_month and status = 'draft';
  update payroll_runs set status = 'approved', approved_at = now() where id = p_run_id;
end $$;

create or replace function reception_checkin(
  p_full_name text, p_phone text, p_department_id uuid, p_doctor_id uuid default null,
  p_gender gender_t default null, p_age int default null, p_patient_id uuid default null,
  p_visit_type visit_type default null, p_add_consultation boolean default true,
  p_insurer_id uuid default null, p_notes text default null
) returns table (visit_id uuid, visit_no text, queue_number int, patient_id uuid, mrn text, amount numeric)
language plpgsql security definer set search_path = public as $$
declare pid uuid; vid uuid; svc uuid; price numeric; vt visit_type;
begin
  if not has_role(array['admin','manager','reception','nurse','doctor']::app_role[]) then
    raise exception 'غير مصرّح لك بتسجيل المرضى';
  end if;

  if p_patient_id is not null then
    pid := p_patient_id;
    update patients set phone = coalesce(nullif(p_phone,''), phone) where id = pid;
  else
    select id into pid from patients where phone = p_phone and full_name = p_full_name limit 1;
    if pid is null then
      insert into patients (full_name, phone, gender, age_years, insurer_id, created_by)
      values (p_full_name, p_phone, p_gender, p_age, p_insurer_id, auth.uid())
      returning id into pid;
    end if;
  end if;

  insert into visits (patient_id, doctor_id, department_id, visit_type, insurer_id, notes, created_by)
  values (pid, p_doctor_id, p_department_id, coalesce(p_visit_type,'new'), p_insurer_id, p_notes, auth.uid())
  returning id, visit_type into vid, vt;

  if p_add_consultation then
    select id, price into svc, price from services
    where is_active
      and category = (case when vt = 'followup' then 'followup' else 'consultation' end)::service_category
      and (department_id = p_department_id or department_id is null)
    order by (department_id = p_department_id) desc nulls last
    limit 1;

    if p_doctor_id is not null then
      select case when vt = 'followup' then nullif(followup_price,0) else nullif(consultation_price,0) end
        into price from doctors where id = p_doctor_id;
      if price is null then
        select s.price into price from services s where s.id = svc;
      end if;
    end if;

    if svc is not null or price is not null then
      insert into visit_items (visit_id, service_id, doctor_id, description, qty, unit_price)
      values (vid, svc, p_doctor_id,
              case when vt = 'followup' then 'إعادة' else 'كشف' end, 1, coalesce(price,0));
    end if;
  end if;

  return query
  select v.id, v.visit_no, v.queue_number, v.patient_id, p.mrn, v.net_amount
  from visits v join patients p on p.id = v.patient_id where v.id = vid;
end $$;

revoke all on function compute_doctor_commissions(date) from anon;
revoke all on function generate_payroll(date) from anon;
revoke all on function approve_payroll(uuid) from anon;
revoke all on function reception_checkin(text,text,uuid,uuid,gender_t,int,uuid,visit_type,boolean,uuid,text) from anon;
grant execute on function compute_doctor_commissions(date) to authenticated;
grant execute on function generate_payroll(date) to authenticated;
grant execute on function approve_payroll(uuid) to authenticated;
grant execute on function reception_checkin(text,text,uuid,uuid,gender_t,int,uuid,visit_type,boolean,uuid,text) to authenticated;
