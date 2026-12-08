"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useLookups } from "@/lib/hooks";
import { Card, Table, Badge, Modal, Field, Select, useToast, Spinner, Stat } from "@/components/ui";
import { EGP, num, t, d, monthKey } from "@/lib/format";

const ROLES = ["nurse", "technician", "receptionist", "accountant", "pharmacist", "worker", "security", "driver", "admin", "manager"];

export default function Staff() {
  const lk = useLookups();
  const { toast, error, node } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<any | null>(null);
  const [role, setRole] = useState("");
  const [att, setAtt] = useState<any | null>(null);

  const load = async () => {
    const { data } = await supabase.from("staff").select("*, departments(name)").order("full_name");
    setRows(data ?? []); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const list = role ? rows.filter((r) => r.role === role) : rows;
  const active = rows.filter((r) => r.is_active);
  const payroll = active.reduce((s, r) => s + Number(r.base_salary) + Number(r.allowances), 0);

  if (loading) return <Spinner />;

  return (
    <>
      {node}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">الموظفون</h1>
          <p className="text-sm text-slate-500 mt-1">الممرضون والفنيون والإداريون والعاملون ومرتباتهم</p>
        </div>
        <button onClick={() => setEdit({})} className="btn-primary">+ إضافة موظف</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="إجمالي الموظفين" value={num(active.length)} icon="👷" />
        <Stat label="ممرضون" value={num(active.filter((r) => r.role === "nurse").length)} icon="💉" tone="cyan" />
        <Stat label="فنيون" value={num(active.filter((r) => r.role === "technician").length)} icon="🔬" tone="violet" />
        <Stat label="كتلة المرتبات الشهرية" value={EGP(payroll)} icon="💰" tone="green" />
      </div>

      <Card action={
        <div className="w-48">
          <Select value={role} onChange={setRole} placeholder="كل الوظائف"
            options={ROLES.map((r) => ({ value: r, label: t(r) }))} />
        </div>
      }>
        <Table head={["الاسم", "الوظيفة", "القسم", "التليفون", "تاريخ التعيين", "الراتب", "بدلات", "تأمينات", "الوردية", "", ""]}>
          {list.map((r) => (
            <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
              <td className="td font-bold">{r.full_name}</td>
              <td className="td"><Badge tone="slate">{t(r.role)}</Badge></td>
              <td className="td text-xs">{r.departments?.name ?? "—"}</td>
              <td className="td text-xs" dir="ltr">{r.phone ?? "—"}</td>
              <td className="td text-xs">{d(r.hire_date)}</td>
              <td className="td tabular-nums font-semibold">{EGP(r.base_salary)}</td>
              <td className="td tabular-nums">{EGP(r.allowances)}</td>
              <td className="td tabular-nums text-rose-700">{EGP(r.insurance_deduction)}</td>
              <td className="td text-xs">{r.shift ?? "—"}</td>
              <td className="td"><button onClick={() => setAtt(r)} className="text-brand-700 text-xs font-bold">الحضور</button></td>
              <td className="td space-x-2">
                <button onClick={() => setEdit(r)} className="text-brand-700 text-xs font-bold">تعديل</button>
                <button className="text-slate-500 text-xs font-bold" onClick={async () => {
                  await supabase.from("staff").update({ is_active: !r.is_active }).eq("id", r.id); load();
                }}>{r.is_active ? "إيقاف" : "تنشيط"}</button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {edit && <StaffModal row={edit} lk={lk} onClose={() => setEdit(null)}
        onDone={() => { setEdit(null); load(); }} error={error} toast={toast} />}
      {att && <AttendanceModal staff={att} onClose={() => setAtt(null)} error={error} toast={toast} />}
    </>
  );
}

function StaffModal({ row, lk, onClose, onDone, error, toast }: any) {
  const [f, setF] = useState<any>({
    full_name: "", phone: "", role: "nurse", department_id: "", national_id: "",
    base_salary: "0", allowances: "0", insurance_deduction: "0", shift: "",
    hire_date: new Date().toISOString().slice(0, 10), bank_account: "", notes: "", ...row,
  });
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));

  const save = async () => {
    if (!f.full_name?.trim()) return error("الاسم مطلوب");
    const payload = {
      full_name: f.full_name.trim(), phone: f.phone || null, role: f.role,
      department_id: f.department_id || null, national_id: f.national_id || null,
      hire_date: f.hire_date, base_salary: Number(f.base_salary) || 0,
      allowances: Number(f.allowances) || 0,
      insurance_deduction: Number(f.insurance_deduction) || 0,
      shift: f.shift || null, bank_account: f.bank_account || null, notes: f.notes || null,
    };
    const res = row.id
      ? await supabase.from("staff").update(payload).eq("id", row.id)
      : await supabase.from("staff").insert(payload);
    if (res.error) return error(res.error.message);
    toast("تم الحفظ"); onDone();
  };

  return (
    <Modal open onClose={onClose} title={row.id ? "تعديل موظف" : "إضافة موظف"} wide>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="الاسم *"><input className="inp" value={f.full_name} onChange={(e) => set("full_name", e.target.value)} /></Field>
        <Field label="التليفون"><input className="inp" dir="ltr" value={f.phone ?? ""} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="الوظيفة"><Select value={f.role} onChange={(v) => set("role", v)} placeholder=""
          options={ROLES.map((r) => ({ value: r, label: t(r) }))} /></Field>
        <Field label="القسم"><Select value={f.department_id ?? ""} onChange={(v) => set("department_id", v)} options={lk.deptOpts} /></Field>
        <Field label="الراتب الأساسي"><input className="inp" type="number" min={0} value={f.base_salary}
          onChange={(e) => set("base_salary", e.target.value)} /></Field>
        <Field label="بدلات ثابتة"><input className="inp" type="number" min={0} value={f.allowances}
          onChange={(e) => set("allowances", e.target.value)} /></Field>
        <Field label="استقطاع تأمينات"><input className="inp" type="number" min={0} value={f.insurance_deduction}
          onChange={(e) => set("insurance_deduction", e.target.value)} /></Field>
        <Field label="الوردية"><input className="inp" value={f.shift ?? ""} onChange={(e) => set("shift", e.target.value)}
          placeholder="صباحي / مسائي / ليلي" /></Field>
        <Field label="تاريخ التعيين"><input className="inp" type="date" value={f.hire_date}
          onChange={(e) => set("hire_date", e.target.value)} /></Field>
        <Field label="الرقم القومي"><input className="inp" dir="ltr" value={f.national_id ?? ""}
          onChange={(e) => set("national_id", e.target.value)} /></Field>
        <Field label="ملاحظات" wide><input className="inp" value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
      </div>
      <button onClick={save} className="btn-primary w-full mt-5">حفظ</button>
    </Modal>
  );
}

function AttendanceModal({ staff, onClose, error, toast }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({
    work_date: new Date().toISOString().slice(0, 10), status: "present",
    check_in: "", check_out: "", overtime_hours: "0",
  });
  const month = monthKey();

  const load = async () => {
    const { data } = await supabase.from("staff_attendance").select("*")
      .eq("staff_id", staff.id).gte("work_date", month).order("work_date", { ascending: false });
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    const { error: e } = await supabase.from("staff_attendance").upsert({
      staff_id: staff.id, work_date: f.work_date, status: f.status,
      check_in: f.check_in || null, check_out: f.check_out || null,
      overtime_hours: Number(f.overtime_hours) || 0,
    }, { onConflict: "staff_id,work_date" });
    if (e) return error(e.message);
    toast("تم تسجيل الحضور"); load();
  };

  const absent = rows.filter((r) => r.status === "absent").length;
  const ot = rows.reduce((s, r) => s + Number(r.overtime_hours), 0);

  return (
    <Modal open onClose={onClose} title={`حضور ${staff.full_name} — هذا الشهر`} wide>
      <div className="grid grid-cols-3 gap-3 mb-5">
        <Stat label="أيام حضور" value={num(rows.filter((r) => r.status === "present").length)} />
        <Stat label="أيام غياب" value={num(absent)} tone="rose" hint={`خصم تقديري ${EGP(absent * staff.base_salary / 30)}`} />
        <Stat label="ساعات إضافية" value={num(ot, 1)} tone="green" />
      </div>

      <div className="grid sm:grid-cols-6 gap-2 mb-5">
        <input className="inp" type="date" value={f.work_date} onChange={(e) => setF({ ...f, work_date: e.target.value })} />
        <Select value={f.status} onChange={(v) => setF({ ...f, status: v })} placeholder=""
          options={[
            { value: "present", label: "حاضر" }, { value: "absent", label: "غائب" },
            { value: "leave", label: "إجازة" }, { value: "sick", label: "مرضي" }, { value: "off", label: "راحة" },
          ]} />
        <input className="inp" type="time" value={f.check_in} onChange={(e) => setF({ ...f, check_in: e.target.value })} />
        <input className="inp" type="time" value={f.check_out} onChange={(e) => setF({ ...f, check_out: e.target.value })} />
        <input className="inp" type="number" min={0} value={f.overtime_hours}
          onChange={(e) => setF({ ...f, overtime_hours: e.target.value })} placeholder="إضافي" />
        <button onClick={save} className="btn-primary !py-2 text-xs">حفظ</button>
      </div>

      <Table head={["التاريخ", "الحالة", "حضور", "انصراف", "إضافي"]}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="td">{d(r.work_date)}</td>
            <td className="td"><Badge tone={r.status === "absent" ? "rose" : r.status === "present" ? "green" : "slate"}>
              {r.status === "present" ? "حاضر" : r.status === "absent" ? "غائب" : r.status === "leave" ? "إجازة" : r.status === "sick" ? "مرضي" : "راحة"}
            </Badge></td>
            <td className="td tabular-nums">{r.check_in?.slice(0, 5) ?? "—"}</td>
            <td className="td tabular-nums">{r.check_out?.slice(0, 5) ?? "—"}</td>
            <td className="td tabular-nums">{num(r.overtime_hours, 1)}</td>
          </tr>
        ))}
      </Table>
    </Modal>
  );
}
