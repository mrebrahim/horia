"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useLookups } from "@/lib/hooks";
import { Card, Field, Select, Table, Badge, useToast, Alert, Spinner, STATUS_TONE } from "@/components/ui";
import { EGP, num, t, time } from "@/lib/format";

type Ticket = {
  visit_id: string; visit_no: string; queue_number: number;
  patient_id: string; mrn: string; amount: number;
};

export default function Reception() {
  const lk = useLookups();
  const { toast, error, node } = useToast();
  const [form, setForm] = useState({
    full_name: "", phone: "", gender: "", age: "",
    department_id: "", doctor_id: "", insurer_id: "", notes: "",
    visit_type: "", add_consultation: true,
  });
  const [matches, setMatches] = useState<any[]>([]);
  const [existing, setExisting] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [hospital, setHospital] = useState<any>(null);

  const set = (k: string, v: any) => setForm((f) => ({ ...f, [k]: v }));

  const loadQueue = async () => {
    const { data } = await supabase.from("v_live_queue").select("*").limit(50);
    setQueue(data ?? []);
  };

  useEffect(() => {
    loadQueue();
    supabase.from("settings").select("*").maybeSingle().then(({ data }) => setHospital(data));
    const i = setInterval(loadQueue, 30_000);
    return () => clearInterval(i);
  }, []);

  // بحث سريع بالتليفون أو الاسم لتجنب تكرار الملفات
  useEffect(() => {
    const q = form.phone.trim() || form.full_name.trim();
    if (q.length < 3) { setMatches([]); return; }
    const h = setTimeout(async () => {
      const { data } = await supabase.from("patients")
        .select("id, mrn, full_name, phone, gender, age_years, insurer_id")
        .or(`phone.ilike.%${q}%,full_name.ilike.%${q}%`)
        .limit(6);
      setMatches(data ?? []);
    }, 300);
    return () => clearTimeout(h);
  }, [form.phone, form.full_name]);

  const pick = (p: any) => {
    setExisting(p);
    setForm((f) => ({
      ...f, full_name: p.full_name, phone: p.phone,
      gender: p.gender ?? "", age: p.age_years ? String(p.age_years) : "",
      insurer_id: p.insurer_id ?? "",
    }));
    setMatches([]);
  };

  const doctorsOfDept = useMemo(
    () => lk.doctors.filter((d) => !form.department_id || d.department_id === form.department_id),
    [lk.doctors, form.department_id]
  );

  const chosenDoctor = lk.doctors.find((d) => d.id === form.doctor_id);
  const expectedPrice = chosenDoctor
    ? (form.visit_type === "followup" ? chosenDoctor.followup_price : chosenDoctor.consultation_price)
    : 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.full_name.trim() || !form.phone.trim()) return error("الاسم ورقم التليفون مطلوبان");
    if (!form.department_id) return error("اختر القسم");
    setBusy(true);
    const { data, error: err } = await supabase.rpc("reception_checkin", {
      p_full_name: form.full_name.trim(),
      p_phone: form.phone.trim(),
      p_department_id: form.department_id,
      p_doctor_id: form.doctor_id || null,
      p_gender: form.gender || null,
      p_age: form.age ? Number(form.age) : null,
      p_patient_id: existing?.id ?? null,
      p_visit_type: form.visit_type || null,
      p_add_consultation: form.add_consultation,
      p_insurer_id: form.insurer_id || null,
      p_notes: form.notes || null,
    });
    setBusy(false);
    if (err) return error(err.message);
    const tk = (Array.isArray(data) ? data[0] : data) as Ticket;
    setTicket(tk);
    toast(`تم التسجيل — رقم الدور ${tk.queue_number}`);
    setForm({ full_name: "", phone: "", gender: "", age: "", department_id: form.department_id,
      doctor_id: form.doctor_id, insurer_id: "", notes: "", visit_type: "", add_consultation: true });
    setExisting(null);
    loadQueue();
  };

  if (!lk.ready) return <Spinner />;

  return (
    <>
      {node}
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold">الاستقبال</h1>
        <p className="text-sm text-slate-500 mt-1">تسجيل المريض، إصدار رقم الدور وتذكرة الكشف</p>
      </div>

      {!lk.departments.length && (
        <div className="mb-6"><Alert kind="info">
          لازم تضيف الأقسام والأطباء والخدمات الأول من صفحة <b>الإعدادات</b> و<b>الأطباء</b> و<b>الخدمات</b>.
        </Alert></div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card title="تسجيل مريض">
            <form onSubmit={submit} className="grid sm:grid-cols-2 gap-4">
              <Field label="اسم المريض *">
                <input className="inp" value={form.full_name} required
                  onChange={(e) => { set("full_name", e.target.value); setExisting(null); }}
                  placeholder="الاسم الثلاثي" />
              </Field>
              <Field label="رقم التليفون *">
                <input className="inp" dir="ltr" value={form.phone} required
                  onChange={(e) => { set("phone", e.target.value); setExisting(null); }}
                  placeholder="01xxxxxxxxx" />
              </Field>

              {matches.length > 0 && !existing && (
                <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="text-xs font-bold text-amber-900 mb-2">ملفات موجودة بالفعل — اختر لتجنّب التكرار:</p>
                  <div className="flex flex-wrap gap-2">
                    {matches.map((p) => (
                      <button key={p.id} type="button" onClick={() => pick(p)}
                        className="btn bg-white !py-1.5 !px-3 text-xs border border-amber-300 hover:bg-amber-100">
                        {p.full_name} · <span dir="ltr">{p.phone}</span> · {p.mrn}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {existing && (
                <div className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm flex items-center justify-between gap-3">
                  <span className="font-semibold text-emerald-900">ملف قائم: {existing.mrn}</span>
                  <button type="button" className="text-xs font-bold text-emerald-800 underline"
                    onClick={() => setExisting(null)}>إلغاء الربط</button>
                </div>
              )}

              <Field label="النوع">
                <Select value={form.gender} onChange={(v) => set("gender", v)}
                  options={[{ value: "male", label: "ذكر" }, { value: "female", label: "أنثى" }]} />
              </Field>
              <Field label="السن">
                <input className="inp" type="number" min={0} max={120} value={form.age}
                  onChange={(e) => set("age", e.target.value)} placeholder="بالسنوات" />
              </Field>

              <Field label="القسم *">
                <Select value={form.department_id} onChange={(v) => { set("department_id", v); set("doctor_id", ""); }}
                  options={lk.deptOpts} />
              </Field>
              <Field label="الطبيب">
                <Select value={form.doctor_id} onChange={(v) => set("doctor_id", v)}
                  options={doctorsOfDept.map((d) => ({ value: d.id, label: d.full_name }))} />
              </Field>

              <Field label="نوع الزيارة">
                <Select value={form.visit_type} onChange={(v) => set("visit_type", v)}
                  placeholder="تحديد تلقائي (كشف/إعادة)"
                  options={[
                    { value: "new", label: "كشف جديد" },
                    { value: "followup", label: "إعادة" },
                    { value: "emergency", label: "طوارئ" },
                    { value: "service_only", label: "خدمة فقط (تحليل/أشعة)" },
                  ]} />
              </Field>
              <Field label="جهة التأمين">
                <Select value={form.insurer_id} onChange={(v) => set("insurer_id", v)}
                  placeholder="بدون تأمين (نقدي)" options={lk.insurerOpts} />
              </Field>

              <Field label="ملاحظات" wide>
                <input className="inp" value={form.notes} onChange={(e) => set("notes", e.target.value)}
                  placeholder="شكوى مبدئية أو ملاحظة للطبيب" />
              </Field>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-4 pt-2">
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={form.add_consultation}
                    onChange={(e) => set("add_consultation", e.target.checked)} />
                  إضافة سعر الكشف تلقائيًا
                  {expectedPrice > 0 && <span className="text-brand-700">({EGP(expectedPrice)})</span>}
                </label>
                <button className="btn-primary" disabled={busy}>
                  {busy ? "جاري التسجيل…" : "تسجيل وإصدار رقم"}
                </button>
              </div>
            </form>
          </Card>

          {ticket && <TicketCard ticket={ticket} hospital={hospital} form={form} lk={lk} onClose={() => setTicket(null)} />}
        </div>

        <Card title={`طابور اليوم (${num(queue.length)})`}
          action={<button onClick={loadQueue} className="btn-ghost !py-1 !px-2 text-xs">تحديث</button>}>
          <Table head={["الدور", "المريض", "الطبيب", "الحالة"]}>
            {queue.map((q) => (
              <tr key={q.visit_id}>
                <td className="td font-extrabold text-brand-700 tabular-nums">{q.queue_number}</td>
                <td className="td">
                  <span className="font-semibold">{q.patient_name}</span>
                  <span className="block text-[11px] text-slate-400">{time(q.arrived_at)} · {q.department_name ?? "—"}</span>
                </td>
                <td className="td text-xs">{q.doctor_name ?? "—"}</td>
                <td className="td"><Badge tone={STATUS_TONE[q.status]}>{t(q.status)}</Badge></td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
    </>
  );
}

function TicketCard({ ticket, hospital, form, lk, onClose }: any) {
  const dept = lk.departments.find((d: any) => d.id === form.department_id);
  const doc = lk.doctors.find((d: any) => d.id === form.doctor_id);
  return (
    <Card className="print-area">
      <div className="flex items-start justify-between gap-4 mb-5 no-print">
        <h2 className="text-base font-bold">تذكرة المريض</h2>
        <div className="flex gap-2">
          <button onClick={() => window.print()} className="btn-primary !py-1.5 text-xs">🖨️ طباعة</button>
          <button onClick={onClose} className="btn-ghost !py-1.5 text-xs">إغلاق</button>
        </div>
      </div>

      <div className="mx-auto max-w-sm text-center border-2 border-dashed border-slate-300 rounded-2xl p-6">
        <p className="font-extrabold text-lg">{hospital?.hospital_name ?? "مستشفى حورية"}</p>
        {hospital?.phone && <p className="text-xs text-slate-500" dir="ltr">{hospital.phone}</p>}
        <hr className="my-4 border-slate-200" />
        <p className="text-xs font-semibold text-slate-500">رقم الدور</p>
        <p className="text-6xl font-black text-brand-700 tabular-nums my-2">{ticket.queue_number}</p>
        <div className="text-sm space-y-1 mt-4 text-slate-700">
          <p>رقم الملف: <b dir="ltr">{ticket.mrn}</b></p>
          <p>رقم الزيارة: <b dir="ltr">{ticket.visit_no}</b></p>
          <p>القسم: <b>{dept?.name ?? "—"}</b></p>
          <p>الطبيب: <b>{doc?.full_name ?? "—"}</b></p>
          <p>المطلوب: <b>{EGP(ticket.amount)}</b></p>
          <p className="text-xs text-slate-400 pt-2">
            {new Date().toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" })}
          </p>
        </div>
        <p className="mt-4 text-[11px] text-slate-400">برجاء الاحتفاظ بالتذكرة حتى نهاية الزيارة</p>
      </div>
    </Card>
  );
}
