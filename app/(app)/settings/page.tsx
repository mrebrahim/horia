"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Card, Table, Badge, Modal, Field, Select, useToast, Spinner, Alert } from "@/components/ui";
import { EGP, num, t, pct, monthKey, monthLabel } from "@/lib/format";

const KINDS = ["clinic", "operations", "radiology", "lab", "pharmacy", "emergency", "inpatient", "admin"];
const ROLES = ["admin", "manager", "reception", "doctor", "nurse", "lab", "radiology", "accountant", "viewer"];
const TABS = [
  ["hospital", "بيانات المستشفى"], ["departments", "الأقسام"], ["insurers", "جهات التأمين"],
  ["targets", "المستهدفات الشهرية"], ["users", "المستخدمون والصلاحيات"],
];

export default function Settings() {
  const [tab, setTab] = useState("hospital");
  return (
    <>
      <h1 className="text-2xl font-extrabold mb-1">الإعدادات</h1>
      <p className="text-sm text-slate-500 mb-6">إعداد الأقسام والتأمين والمستهدفات وصلاحيات المستخدمين</p>

      <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 mb-6">
        {TABS.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
              tab === k ? "bg-white shadow-sm text-brand-700" : "text-slate-600"}`}>{l}</button>
        ))}
      </div>

      {tab === "hospital" && <Hospital />}
      {tab === "departments" && <Departments />}
      {tab === "insurers" && <Insurers />}
      {tab === "targets" && <Targets />}
      {tab === "users" && <Users />}
    </>
  );
}

function Hospital() {
  const { toast, error, node } = useToast();
  const [f, setF] = useState<any>(null);
  useEffect(() => { supabase.from("settings").select("*").maybeSingle().then(({ data }) => setF(data)); }, []);
  if (!f) return <Spinner />;
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const save = async () => {
    const { error: e } = await supabase.from("settings").update({
      hospital_name: f.hospital_name, phone: f.phone, address: f.address,
      currency: f.currency, default_doctor_percent: Number(f.default_doctor_percent) || 0,
      public_dashboard_enabled: f.public_dashboard_enabled, updated_at: new Date().toISOString(),
    }).eq("id", 1);
    if (e) return error(e.message);
    toast("تم الحفظ");
  };
  return (
    <>
      {node}
      <Card title="بيانات المستشفى">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="اسم المستشفى"><input className="inp" value={f.hospital_name ?? ""} onChange={(e) => set("hospital_name", e.target.value)} /></Field>
          <Field label="التليفون"><input className="inp" dir="ltr" value={f.phone ?? ""} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="العنوان" wide><input className="inp" value={f.address ?? ""} onChange={(e) => set("address", e.target.value)} /></Field>
          <Field label="العملة"><input className="inp" value={f.currency ?? ""} onChange={(e) => set("currency", e.target.value)} /></Field>
          <Field label="النسبة الافتراضية للأطباء %">
            <input className="inp" type="number" min={0} max={100} value={f.default_doctor_percent ?? 0}
              onChange={(e) => set("default_doctor_percent", e.target.value)} /></Field>
          <label className="sm:col-span-2 flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={!!f.public_dashboard_enabled}
              onChange={(e) => set("public_dashboard_enabled", e.target.checked)} />
            تشغيل اللوحة العامة (الصفحة الرئيسية الظاهرة للكل)
          </label>
        </div>
        <button onClick={save} className="btn-primary mt-5">حفظ</button>
      </Card>
    </>
  );
}

function Departments() {
  const { toast, error, node } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({ name: "", kind: "clinic", location: "", phone: "" });
  const load = async () => {
    const { data } = await supabase.from("departments").select("*").order("name");
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, []);
  const add = async () => {
    if (!f.name.trim()) return error("اسم القسم مطلوب");
    const { error: e } = await supabase.from("departments").insert({
      name: f.name.trim(), kind: f.kind, location: f.location || null, phone: f.phone || null });
    if (e) return error(e.message);
    toast("تمت الإضافة"); setF({ name: "", kind: "clinic", location: "", phone: "" }); load();
  };
  return (
    <>
      {node}
      <Card title="الأقسام">
        <div className="grid sm:grid-cols-5 gap-2 mb-5">
          <input className="inp" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="اسم القسم" />
          <Select value={f.kind} onChange={(v) => setF({ ...f, kind: v })} placeholder=""
            options={KINDS.map((k) => ({ value: k, label: t(k) }))} />
          <input className="inp" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="الموقع / الدور" />
          <input className="inp" dir="ltr" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="تحويلة" />
          <button onClick={add} className="btn-primary !py-2 text-xs">+ إضافة قسم</button>
        </div>
        <Table head={["القسم", "النوع", "الموقع", "التليفون", ""]}>
          {rows.map((r) => (
            <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
              <td className="td font-bold">{r.name}</td>
              <td className="td"><Badge tone="slate">{t(r.kind)}</Badge></td>
              <td className="td text-xs">{r.location ?? "—"}</td>
              <td className="td text-xs" dir="ltr">{r.phone ?? "—"}</td>
              <td className="td">
                <button className="text-slate-500 text-xs font-bold" onClick={async () => {
                  await supabase.from("departments").update({ is_active: !r.is_active }).eq("id", r.id); load();
                }}>{r.is_active ? "إيقاف" : "تنشيط"}</button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}

function Insurers() {
  const { toast, error, node } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({ name: "", coverage_percent: "", contact_phone: "" });
  const load = async () => {
    const { data } = await supabase.from("insurers").select("*").order("name");
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, []);
  const add = async () => {
    if (!f.name.trim()) return error("اسم جهة التأمين مطلوب");
    const { error: e } = await supabase.from("insurers").insert({
      name: f.name.trim(), coverage_percent: Number(f.coverage_percent) || 0,
      contact_phone: f.contact_phone || null });
    if (e) return error(e.message);
    toast("تمت الإضافة"); setF({ name: "", coverage_percent: "", contact_phone: "" }); load();
  };
  return (
    <>
      {node}
      <Card title="جهات التأمين">
        <div className="grid sm:grid-cols-4 gap-2 mb-5">
          <input className="inp" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="اسم الجهة" />
          <input className="inp" type="number" min={0} max={100} value={f.coverage_percent}
            onChange={(e) => setF({ ...f, coverage_percent: e.target.value })} placeholder="نسبة التغطية %" />
          <input className="inp" dir="ltr" value={f.contact_phone}
            onChange={(e) => setF({ ...f, contact_phone: e.target.value })} placeholder="تليفون" />
          <button onClick={add} className="btn-primary !py-2 text-xs">+ إضافة</button>
        </div>
        <Table head={["الجهة", "نسبة التغطية", "التليفون", ""]}>
          {rows.map((r) => (
            <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
              <td className="td font-bold">{r.name}</td>
              <td className="td tabular-nums font-semibold">{pct(r.coverage_percent)}</td>
              <td className="td text-xs" dir="ltr">{r.contact_phone ?? "—"}</td>
              <td className="td">
                <button className="text-slate-500 text-xs font-bold" onClick={async () => {
                  await supabase.from("insurers").update({ is_active: !r.is_active }).eq("id", r.id); load();
                }}>{r.is_active ? "إيقاف" : "تنشيط"}</button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}

function Targets() {
  const { toast, error, node } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [depts, setDepts] = useState<any[]>([]);
  const [f, setF] = useState({ period_month: monthKey(), department_id: "", revenue_target: "", visits_target: "" });
  const load = async () => {
    const [a, b] = await Promise.all([
      supabase.from("monthly_targets").select("*, departments(name)").order("period_month", { ascending: false }),
      supabase.from("departments").select("id, name").eq("is_active", true).order("name"),
    ]);
    setRows(a.data ?? []); setDepts(b.data ?? []);
  };
  useEffect(() => { load(); }, []);
  const add = async () => {
    if (!f.department_id) return error("اختر القسم");
    const { error: e } = await supabase.from("monthly_targets").upsert({
      period_month: f.period_month, department_id: f.department_id,
      revenue_target: Number(f.revenue_target) || 0, visits_target: Number(f.visits_target) || 0,
    }, { onConflict: "period_month,department_id" });
    if (e) return error(e.message);
    toast("تم حفظ المستهدف"); load();
  };
  const months = Array.from({ length: 12 }, (_, i) => {
    const dd = new Date(); dd.setMonth(dd.getMonth() + i - 2);
    return monthKey(dd);
  });
  return (
    <>
      {node}
      <Card title="المستهدفات الشهرية">
        <p className="text-sm text-slate-500 mb-4">
          حدّد مستهدف الإيراد وعدد الزيارات لكل قسم، وهيظهر في صفحة التحليل كنسبة تحقيق.
        </p>
        <div className="grid sm:grid-cols-5 gap-2 mb-5">
          <Select value={f.period_month} onChange={(v) => setF({ ...f, period_month: v })} placeholder=""
            options={months.map((m) => ({ value: m, label: monthLabel(m) }))} />
          <Select value={f.department_id} onChange={(v) => setF({ ...f, department_id: v })}
            options={depts.map((d) => ({ value: d.id, label: d.name }))} />
          <input className="inp" type="number" min={0} value={f.revenue_target}
            onChange={(e) => setF({ ...f, revenue_target: e.target.value })} placeholder="مستهدف الإيراد" />
          <input className="inp" type="number" min={0} value={f.visits_target}
            onChange={(e) => setF({ ...f, visits_target: e.target.value })} placeholder="مستهدف الزيارات" />
          <button onClick={add} className="btn-primary !py-2 text-xs">حفظ</button>
        </div>
        <Table head={["الشهر", "القسم", "مستهدف الإيراد", "مستهدف الزيارات", ""]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="td font-semibold">{monthLabel(r.period_month)}</td>
              <td className="td">{r.departments?.name ?? "—"}</td>
              <td className="td tabular-nums">{EGP(r.revenue_target)}</td>
              <td className="td tabular-nums">{num(r.visits_target)}</td>
              <td className="td">
                <button className="text-rose-600 text-xs font-bold" onClick={async () => {
                  await supabase.from("monthly_targets").delete().eq("id", r.id); load();
                }}>حذف</button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}

function Users() {
  const { toast, error, node } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const load = async () => {
    const [a, b, c] = await Promise.all([
      supabase.from("profiles").select("*, doctors(full_name), staff(full_name)").order("created_at"),
      supabase.from("doctors").select("id, full_name").eq("is_active", true).order("full_name"),
      supabase.from("staff").select("id, full_name").eq("is_active", true).order("full_name"),
    ]);
    setRows(a.data ?? []); setDoctors(b.data ?? []); setStaff(c.data ?? []);
  };
  useEffect(() => { load(); }, []);

  const upd = async (id: string, patch: any) => {
    const { error: e } = await supabase.from("profiles").update(patch).eq("id", id);
    if (e) return error(e.message);
    toast("تم التحديث"); load();
  };

  return (
    <>
      {node}
      <div className="mb-6">
        <Alert kind="info">
          لإضافة مستخدم جديد: من لوحة Supabase ← <b>Authentication</b> ← <b>Add user</b> (بريد وكلمة مرور).
          بعد أول دخول هيظهر هنا وتحدّد له الدور والطبيب/الموظف المرتبط به.
        </Alert>
      </div>
      <Card title="المستخدمون والصلاحيات">
        <Table head={["الاسم", "الدور", "مرتبط بطبيب", "مرتبط بموظف", "نشط"]}>
          {rows.map((u) => (
            <tr key={u.id}>
              <td className="td font-bold">{u.full_name ?? "—"}</td>
              <td className="td">
                <Select className="inp !py-1 !text-xs w-36" value={u.role} placeholder=""
                  onChange={(v) => upd(u.id, { role: v })}
                  options={ROLES.map((r) => ({ value: r, label: r === "admin" ? "مدير النظام" : t(r) }))} />
              </td>
              <td className="td">
                <Select className="inp !py-1 !text-xs w-40" value={u.doctor_id ?? ""}
                  onChange={(v) => upd(u.id, { doctor_id: v || null })}
                  options={doctors.map((d) => ({ value: d.id, label: d.full_name }))} />
              </td>
              <td className="td">
                <Select className="inp !py-1 !text-xs w-40" value={u.staff_id ?? ""}
                  onChange={(v) => upd(u.id, { staff_id: v || null })}
                  options={staff.map((s) => ({ value: s.id, label: s.full_name }))} />
              </td>
              <td className="td">
                <button className="text-xs font-bold text-slate-600"
                  onClick={() => upd(u.id, { is_active: !u.is_active })}>
                  {u.is_active ? "✓ نشط" : "✕ موقوف"}
                </button>
              </td>
            </tr>
          ))}
        </Table>

        <div className="mt-6 rounded-xl bg-slate-50 p-4 text-xs text-slate-600 space-y-1">
          <p className="font-bold text-slate-800 mb-2">الأدوار وصلاحياتها:</p>
          <p><b>مدير النظام / مدير:</b> كل شيء بما فيه المرتبات والاعتماد.</p>
          <p><b>حسابات:</b> الفواتير، التحصيل، المصروفات، المرتبات (بدون اعتماد).</p>
          <p><b>استقبال:</b> تسجيل المرضى، الحجوزات، التحصيل، طباعة التذاكر والروشتات.</p>
          <p><b>طبيب:</b> الزيارات، الروشتات، الطلبات، ويرى نسبته الشخصية فقط.</p>
          <p><b>تمريض:</b> العلامات الحيوية، الطلبات، العمليات.</p>
          <p><b>تحاليل / أشعة:</b> طلبات قسمه وإدخال النتائج.</p>
          <p><b>مشاهدة:</b> قراءة فقط بدون بيانات مالية حساسة.</p>
        </div>
      </Card>
    </>
  );
}
