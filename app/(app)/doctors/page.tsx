"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLookups } from "@/lib/hooks";
import { Card, Table, Badge, Modal, Field, Select, useToast, Spinner } from "@/components/ui";
import { EGP, num, pct, t, d, monthKey, WEEKDAYS } from "@/lib/format";

export default function Doctors() {
  const lk = useLookups();
  const { toast, error, node } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [perf, setPerf] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<any | null>(null);
  const [sched, setSched] = useState<any | null>(null);

  const load = async () => {
    const [a, b] = await Promise.all([
      supabase.from("doctors").select("*, departments(name)").order("full_name"),
      supabase.from("v_doctor_monthly").select("*").eq("period_month", monthKey()),
    ]);
    setRows(a.data ?? []);
    const m: Record<string, any> = {};
    (b.data ?? []).forEach((r: any) => { m[r.doctor_id] = r; });
    setPerf(m);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const toggle = async (row: any) => {
    await supabase.from("doctors").update({ is_active: !row.is_active }).eq("id", row.id);
    toast(row.is_active ? "تم إيقاف الطبيب" : "تم تنشيط الطبيب"); load();
  };

  if (loading) return <Spinner />;

  return (
    <>
      {node}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">الأطباء والنسب</h1>
          <p className="text-sm text-slate-500 mt-1">بيانات الأطباء، النسبة المتفق عليها، المواعيد، والأداء هذا الشهر</p>
        </div>
        <button onClick={() => setEdit({})} className="btn-primary">+ إضافة طبيب</button>
      </div>

      <Card>
        <Table head={["الطبيب", "التخصص", "القسم", "التعاقد", "النسبة", "سعر الكشف", "زيارات الشهر", "إيراد الشهر", "نسبته", "", ""]}>
          {rows.map((r) => {
            const p = perf[r.id];
            return (
              <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
                <td className="td">
                  <span className="font-bold">{r.title} {r.full_name}</span>
                  <span className="block text-[11px] text-slate-400" dir="ltr">{r.phone}</span>
                </td>
                <td className="td text-xs">{r.specialty ?? "—"}</td>
                <td className="td text-xs">{r.departments?.name ?? "—"}</td>
                <td className="td"><Badge tone="slate">{t(r.employment_type)}</Badge></td>
                <td className="td font-bold tabular-nums">
                  {r.share_type === "percent" ? pct(r.share_percent)
                    : r.share_type === "fixed" ? EGP(r.share_fixed) : "—"}
                </td>
                <td className="td tabular-nums">{EGP(r.consultation_price)}</td>
                <td className="td tabular-nums font-semibold">{num(p?.visits_count ?? 0)}</td>
                <td className="td tabular-nums">{EGP(p?.gross_revenue ?? 0)}</td>
                <td className="td tabular-nums text-emerald-700 font-semibold">{EGP(p?.doctor_share ?? 0)}</td>
                <td className="td">
                  <button onClick={() => setSched(r)} className="text-brand-700 text-xs font-bold">المواعيد</button>
                </td>
                <td className="td space-x-2">
                  <button onClick={() => setEdit(r)} className="text-brand-700 text-xs font-bold">تعديل</button>
                  <button onClick={() => toggle(r)} className="text-slate-500 text-xs font-bold">
                    {r.is_active ? "إيقاف" : "تنشيط"}
                  </button>
                </td>
              </tr>
            );
          })}
        </Table>
      </Card>

      <p className="mt-4 text-xs text-slate-500">
        💡 النسبة هنا هي الافتراضية للطبيب. لو فيه اتفاق مختلف على خدمة معيّنة (عملية أو إجراء)،
        تقدر تحدّده من <Link href="/services" className="font-bold text-brand-700">الخدمات</Link> أو
        من زر «نسب خاصة» جوه بيانات الطبيب.
      </p>

      {edit && <DoctorModal row={edit} lk={lk} onClose={() => setEdit(null)}
        onDone={() => { setEdit(null); load(); }} error={error} toast={toast} />}
      {sched && <ScheduleModal doctor={sched} lk={lk} onClose={() => setSched(null)} error={error} toast={toast} />}
    </>
  );
}

function DoctorModal({ row, lk, onClose, onDone, error, toast }: any) {
  const [f, setF] = useState<any>({
    full_name: "", phone: "", alt_phone: "", email: "", specialty: "", title: "",
    department_id: "", employment_type: "visiting", share_type: "percent", share_percent: "50",
    share_fixed: "0", consultation_price: "0", followup_price: "0", followup_window_days: "14",
    base_salary: "0", national_id: "", bank_account: "", notes: "", ...row,
  });
  const [rates, setRates] = useState<any[]>([]);
  const [showRates, setShowRates] = useState(false);

  useEffect(() => {
    if (row.id) supabase.from("doctor_service_rates").select("*, services(name)")
      .eq("doctor_id", row.id).then(({ data }) => setRates(data ?? []));
  }, [row.id]);

  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));

  const save = async () => {
    if (!f.full_name?.trim() || !f.phone?.trim()) return error("الاسم ورقم التليفون مطلوبان");
    const payload = {
      full_name: f.full_name.trim(), phone: f.phone.trim(), alt_phone: f.alt_phone || null,
      email: f.email || null, specialty: f.specialty || null, title: f.title || null,
      national_id: f.national_id || null, bank_account: f.bank_account || null, notes: f.notes || null,
      department_id: f.department_id || null, employment_type: f.employment_type,
      share_type: f.share_type, share_percent: Number(f.share_percent) || 0,
      share_fixed: Number(f.share_fixed) || 0,
      consultation_price: Number(f.consultation_price) || 0,
      followup_price: Number(f.followup_price) || 0,
      followup_window_days: Number(f.followup_window_days) || 14,
      base_salary: Number(f.base_salary) || 0,
    };
    const res = row.id
      ? await supabase.from("doctors").update(payload).eq("id", row.id)
      : await supabase.from("doctors").insert(payload);
    if (res.error) return error(res.error.message);
    toast("تم الحفظ"); onDone();
  };

  const addRate = async (service_id: string, share_type: string, v: string) => {
    const { error: e } = await supabase.from("doctor_service_rates").upsert({
      doctor_id: row.id, service_id, share_type,
      share_percent: share_type === "percent" ? Number(v) || 0 : 0,
      share_fixed: share_type === "fixed" ? Number(v) || 0 : 0,
    }, { onConflict: "doctor_id,service_id" });
    if (e) return error(e.message);
    const { data } = await supabase.from("doctor_service_rates").select("*, services(name)").eq("doctor_id", row.id);
    setRates(data ?? []); toast("تم حفظ النسبة الخاصة");
  };

  return (
    <Modal open onClose={onClose} title={row.id ? "تعديل بيانات طبيب" : "إضافة طبيب"} wide>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="الاسم *"><input className="inp" value={f.full_name} onChange={(e) => set("full_name", e.target.value)} /></Field>
        <Field label="رقم التليفون *"><input className="inp" dir="ltr" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="اللقب"><input className="inp" value={f.title ?? ""} onChange={(e) => set("title", e.target.value)} placeholder="أ.د / استشاري / أخصائي" /></Field>
        <Field label="التخصص"><input className="inp" value={f.specialty ?? ""} onChange={(e) => set("specialty", e.target.value)} placeholder="باطنة / أطفال / عظام" /></Field>
        <Field label="القسم"><Select value={f.department_id ?? ""} onChange={(v) => set("department_id", v)} options={lk.deptOpts} /></Field>
        <Field label="نوع التعاقد">
          <Select value={f.employment_type} onChange={(v) => set("employment_type", v)} placeholder=""
            options={["visiting", "fulltime", "partner"].map((v) => ({ value: v, label: t(v) }))} /></Field>

        <div className="sm:col-span-2 rounded-xl bg-brand-50/60 border border-brand-100 p-4 grid sm:grid-cols-3 gap-4">
          <Field label="طريقة حساب النسبة">
            <Select value={f.share_type} onChange={(v) => set("share_type", v)} placeholder=""
              options={["percent", "fixed", "none"].map((v) => ({ value: v, label: t(v) }))} /></Field>
          {f.share_type === "percent" ? (
            <Field label="النسبة % من إيراد الطبيب">
              <input className="inp" type="number" min={0} max={100} value={f.share_percent}
                onChange={(e) => set("share_percent", e.target.value)} /></Field>
          ) : f.share_type === "fixed" ? (
            <Field label="مبلغ ثابت لكل حالة">
              <input className="inp" type="number" min={0} value={f.share_fixed}
                onChange={(e) => set("share_fixed", e.target.value)} /></Field>
          ) : <div />}
          <Field label="راتب أساسي شهري (إن وجد)">
            <input className="inp" type="number" min={0} value={f.base_salary}
              onChange={(e) => set("base_salary", e.target.value)} /></Field>
          <p className="sm:col-span-3 text-xs text-brand-800">
            دي النسبة الافتراضية، وتُطبَّق على الخدمات المضبوطة على «ورّث نسبة الطبيب».
            الخدمة اللي لها نسبة خاصة بتتفوّق عليها، والاتفاق الخاص على خدمة معيّنة بيتفوّق على الاتنين.
            النسبة تُحسب على كل بند وتتجمّع تلقائيًا في كشف آخر الشهر.
          </p>
        </div>

        <Field label="سعر الكشف"><input className="inp" type="number" min={0} value={f.consultation_price}
          onChange={(e) => set("consultation_price", e.target.value)} /></Field>
        <Field label="سعر الإعادة"><input className="inp" type="number" min={0} value={f.followup_price}
          onChange={(e) => set("followup_price", e.target.value)} /></Field>
        <Field label="مدة اعتبار الزيارة إعادة (أيام)">
          <input className="inp" type="number" min={0} value={f.followup_window_days}
            onChange={(e) => set("followup_window_days", e.target.value)} /></Field>
        <Field label="الرقم القومي"><input className="inp" dir="ltr" value={f.national_id ?? ""}
          onChange={(e) => set("national_id", e.target.value)} /></Field>
        <Field label="حساب بنكي / محفظة"><input className="inp" dir="ltr" value={f.bank_account ?? ""}
          onChange={(e) => set("bank_account", e.target.value)} /></Field>
        <Field label="ملاحظات" wide><input className="inp" value={f.notes ?? ""}
          onChange={(e) => set("notes", e.target.value)} /></Field>
      </div>

      {row.id && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <button onClick={() => setShowRates(!showRates)} className="btn-ghost !py-1.5 text-xs">
            {showRates ? "إخفاء" : "⚙️ نسب خاصة على خدمات معيّنة"} ({rates.length})
          </button>
          {showRates && <RatesEditor rates={rates} lk={lk} onSave={addRate} doctorId={row.id}
            onDeleted={async () => {
              const { data } = await supabase.from("doctor_service_rates").select("*, services(name)").eq("doctor_id", row.id);
              setRates(data ?? []);
            }} />}
        </div>
      )}

      <button onClick={save} className="btn-primary w-full mt-5">حفظ</button>
    </Modal>
  );
}

function RatesEditor({ rates, lk, onSave, doctorId, onDeleted }: any) {
  const [svc, setSvc] = useState("");
  const [type, setType] = useState("percent");
  const [val, setVal] = useState("");
  return (
    <div className="mt-4 space-y-3">
      <div className="grid sm:grid-cols-4 gap-2">
        <Select value={svc} onChange={setSvc} options={lk.serviceOpts} placeholder="اختر الخدمة" />
        <Select value={type} onChange={setType} placeholder=""
          options={[{ value: "percent", label: "نسبة %" }, { value: "fixed", label: "مبلغ ثابت" }]} />
        <input className="inp" type="number" value={val} onChange={(e) => setVal(e.target.value)} placeholder="القيمة" />
        <button type="button" className="btn-primary !py-2 text-xs"
          onClick={() => svc && val && onSave(svc, type, val)}>حفظ النسبة</button>
      </div>
      {rates.length > 0 && (
        <ul className="space-y-1.5 text-xs">
          {rates.map((r: any) => (
            <li key={r.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="font-semibold">{r.services?.name}</span>
              <span className="flex items-center gap-3">
                <b>{r.share_type === "percent" ? pct(r.share_percent) : EGP(r.share_fixed)}</b>
                <button className="text-rose-600 font-bold" onClick={async () => {
                  await supabase.from("doctor_service_rates").delete().eq("id", r.id); onDeleted();
                }}>حذف</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ScheduleModal({ doctor, lk, onClose, error, toast }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({ weekday: "0", start_time: "10:00", end_time: "14:00", slot_minutes: "15", room: "", max_patients: "" });

  const load = async () => {
    const { data } = await supabase.from("doctor_schedules").select("*").eq("doctor_id", doctor.id).order("weekday");
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, []);

  const add = async () => {
    const { error: e } = await supabase.from("doctor_schedules").insert({
      doctor_id: doctor.id, department_id: doctor.department_id,
      weekday: Number(f.weekday), start_time: f.start_time, end_time: f.end_time,
      slot_minutes: Number(f.slot_minutes) || 15, room: f.room || null,
      max_patients: f.max_patients ? Number(f.max_patients) : null,
    });
    if (e) return error(e.message);
    toast("تمت إضافة الموعد"); load();
  };

  return (
    <Modal open onClose={onClose} title={`مواعيد ${doctor.full_name}`} wide>
      <div className="grid sm:grid-cols-6 gap-2 mb-5">
        <Select value={f.weekday} onChange={(v) => setF({ ...f, weekday: v })} placeholder=""
          options={WEEKDAYS.map((w, i) => ({ value: String(i), label: w }))} />
        <input className="inp" type="time" value={f.start_time} onChange={(e) => setF({ ...f, start_time: e.target.value })} />
        <input className="inp" type="time" value={f.end_time} onChange={(e) => setF({ ...f, end_time: e.target.value })} />
        <input className="inp" type="number" value={f.slot_minutes} onChange={(e) => setF({ ...f, slot_minutes: e.target.value })} placeholder="دقائق/حالة" />
        <input className="inp" value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} placeholder="غرفة" />
        <button onClick={add} className="btn-primary !py-2 text-xs">+ إضافة</button>
      </div>

      <Table head={["اليوم", "من", "إلى", "مدة الحالة", "الغرفة", "الحد الأقصى", ""]}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="td font-semibold">{WEEKDAYS[r.weekday]}</td>
            <td className="td tabular-nums">{r.start_time.slice(0, 5)}</td>
            <td className="td tabular-nums">{r.end_time.slice(0, 5)}</td>
            <td className="td tabular-nums">{r.slot_minutes} د</td>
            <td className="td">{r.room ?? "—"}</td>
            <td className="td tabular-nums">{r.max_patients ?? "—"}</td>
            <td className="td">
              <button className="text-rose-600 text-xs font-bold" onClick={async () => {
                await supabase.from("doctor_schedules").delete().eq("id", r.id); load();
              }}>حذف</button>
            </td>
          </tr>
        ))}
      </Table>
    </Modal>
  );
}
