"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useLookups } from "@/lib/hooks";
import { Card, Table, Badge, Modal, Field, Select, useToast, Spinner, Stat, STATUS_TONE } from "@/components/ui";
import { num, t, dt, time, d, WEEKDAYS } from "@/lib/format";

export default function Appointments() {
  const lk = useLookups();
  const { toast, error, node } = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const [day, setDay] = useState(today);
  const [doctor, setDoctor] = useState("");
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    const start = `${day}T00:00:00`;
    const end = `${day}T23:59:59`;
    let q = supabase.from("appointments")
      .select("*, patients(full_name, mrn, phone), doctors(full_name), departments(name)")
      .gte("scheduled_at", start).lte("scheduled_at", end)
      .order("scheduled_at");
    if (doctor) q = q.eq("doctor_id", doctor);
    const { data } = await q;
    setRows(data ?? []); setLoading(false);
  };
  useEffect(() => { load(); }, [day, doctor]);

  const setStatus = async (id: string, status: string) => {
    const { error: e } = await supabase.from("appointments").update({ status }).eq("id", id);
    if (e) return error(e.message);
    toast("تم التحديث"); load();
  };

  const checkIn = async (a: any) => {
    const { error: e } = await supabase.rpc("reception_checkin", {
      p_full_name: a.patients.full_name, p_phone: a.patients.phone,
      p_department_id: a.department_id, p_doctor_id: a.doctor_id,
      p_patient_id: a.patient_id, p_add_consultation: true,
    });
    if (e) return error(e.message);
    await supabase.from("appointments").update({ status: "arrived" }).eq("id", a.id);
    toast("تم تسجيل حضور المريض وإصدار رقم الدور"); load();
  };

  return (
    <>
      {node}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">الحجوزات</h1>
          <p className="text-sm text-slate-500 mt-1">
            {new Date(day).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="date" className="inp w-40" value={day} onChange={(e) => setDay(e.target.value)} />
          <div className="w-48">
            <Select value={doctor} onChange={setDoctor} placeholder="كل الأطباء" options={lk.doctorOpts} />
          </div>
          <button onClick={() => setOpen(true)} className="btn-primary">+ حجز جديد</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="إجمالي الحجوزات" value={num(rows.length)} icon="📅" />
        <Stat label="حضروا" value={num(rows.filter((r) => ["arrived", "completed"].includes(r.status)).length)} icon="✓" tone="green" />
        <Stat label="لم يحضروا" value={num(rows.filter((r) => r.status === "no_show").length)} icon="✕" tone="rose" />
        <Stat label="ملغاة" value={num(rows.filter((r) => r.status === "cancelled").length)} icon="⊘" tone="slate" />
      </div>

      <Card>
        {loading ? <Spinner /> : (
          <Table head={["الوقت", "المريض", "القسم", "الطبيب", "المصدر", "السبب", "الحالة", "إجراء"]}>
            {rows.map((a) => (
              <tr key={a.id}>
                <td className="td font-bold tabular-nums">{time(a.scheduled_at)}</td>
                <td className="td">
                  <span className="font-semibold">{a.patients?.full_name}</span>
                  <span className="block text-[11px] text-slate-400" dir="ltr">{a.patients?.phone}</span>
                </td>
                <td className="td text-xs">{a.departments?.name ?? "—"}</td>
                <td className="td text-xs">{a.doctors?.full_name ?? "—"}</td>
                <td className="td text-xs">{t(a.source)}</td>
                <td className="td text-xs max-w-[160px] truncate">{a.reason ?? "—"}</td>
                <td className="td"><Badge tone={STATUS_TONE[a.status]}>{t(a.status)}</Badge></td>
                <td className="td space-x-2">
                  {["booked", "confirmed"].includes(a.status) && (
                    <>
                      <button onClick={() => checkIn(a)} className="text-emerald-700 text-xs font-bold">تسجيل حضور</button>
                      <button onClick={() => setStatus(a.id, "no_show")} className="text-rose-600 text-xs font-bold">لم يحضر</button>
                      <button onClick={() => setStatus(a.id, "cancelled")} className="text-slate-500 text-xs font-bold">إلغاء</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {open && <ApptModal lk={lk} onClose={() => setOpen(false)}
        onDone={() => { setOpen(false); load(); }} error={error} toast={toast} day={day} />}
    </>
  );
}

function ApptModal({ lk, onClose, onDone, error, toast, day }: any) {
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<any[]>([]);
  const [patient, setPatient] = useState<any | null>(null);
  const [newPatient, setNewPatient] = useState({ full_name: "", phone: "" });
  const [f, setF] = useState({
    department_id: "", doctor_id: "", date: day, time: "10:00",
    source: "phone", reason: "", duration_minutes: "15",
  });
  const [slots, setSlots] = useState<string[]>([]);

  useEffect(() => {
    if (search.trim().length < 3) { setMatches([]); return; }
    const h = setTimeout(async () => {
      const { data } = await supabase.from("patients").select("id, mrn, full_name, phone")
        .or(`full_name.ilike.%${search.trim()}%,phone.ilike.%${search.trim()}%`).limit(6);
      setMatches(data ?? []);
    }, 300);
    return () => clearTimeout(h);
  }, [search]);

  // اقتراح مواعيد من جدول الطبيب
  useEffect(() => {
    (async () => {
      if (!f.doctor_id || !f.date) { setSlots([]); return; }
      const wd = new Date(f.date).getDay();
      const { data } = await supabase.from("doctor_schedules").select("*")
        .eq("doctor_id", f.doctor_id).eq("weekday", wd).eq("is_active", true);
      const out: string[] = [];
      (data ?? []).forEach((s: any) => {
        let [h, m] = s.start_time.split(":").map(Number);
        const [eh, em] = s.end_time.split(":").map(Number);
        while (h * 60 + m < eh * 60 + em) {
          out.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
          m += s.slot_minutes; h += Math.floor(m / 60); m %= 60;
        }
      });
      setSlots(out);
    })();
  }, [f.doctor_id, f.date]);

  const save = async () => {
    let pid = patient?.id;
    if (!pid) {
      if (!newPatient.full_name.trim() || !newPatient.phone.trim())
        return error("اختر مريضًا موجودًا أو أدخل اسم ورقم جديد");
      const { data, error: e } = await supabase.from("patients")
        .insert({ full_name: newPatient.full_name.trim(), phone: newPatient.phone.trim() })
        .select("id").single();
      if (e) return error(e.message);
      pid = data.id;
    }
    if (!f.department_id) return error("اختر القسم");
    const { error: e2 } = await supabase.from("appointments").insert({
      patient_id: pid, doctor_id: f.doctor_id || null, department_id: f.department_id,
      scheduled_at: new Date(`${f.date}T${f.time}`).toISOString(),
      duration_minutes: Number(f.duration_minutes) || 15,
      source: f.source, reason: f.reason || null,
    });
    if (e2) return error(e2.message);
    toast("تم الحجز"); onDone();
  };

  const docs = lk.doctors.filter((x: any) => !f.department_id || x.department_id === f.department_id);
  const wd = f.date ? WEEKDAYS[new Date(f.date).getDay()] : "";

  return (
    <Modal open onClose={onClose} title="حجز موعد" wide>
      <div className="space-y-4">
        <Field label="المريض">
          {patient ? (
            <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm">
              <span className="font-semibold">{patient.full_name} · <span dir="ltr">{patient.phone}</span> · {patient.mrn}</span>
              <button onClick={() => setPatient(null)} className="text-xs font-bold text-emerald-800 underline">تغيير</button>
            </div>
          ) : (
            <>
              <input className="inp" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث بالاسم أو التليفون…" />
              {matches.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {matches.map((m) => (
                    <button key={m.id} type="button" onClick={() => { setPatient(m); setMatches([]); }}
                      className="btn-ghost !py-1.5 !px-3 text-xs">{m.full_name} · {m.phone}</button>
                  ))}
                </div>
              )}
              <div className="mt-3 grid sm:grid-cols-2 gap-2">
                <input className="inp" value={newPatient.full_name}
                  onChange={(e) => setNewPatient({ ...newPatient, full_name: e.target.value })}
                  placeholder="أو اسم مريض جديد" />
                <input className="inp" dir="ltr" value={newPatient.phone}
                  onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })}
                  placeholder="رقم التليفون" />
              </div>
            </>
          )}
        </Field>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="القسم *"><Select value={f.department_id}
            onChange={(v) => setF({ ...f, department_id: v, doctor_id: "" })} options={lk.deptOpts} /></Field>
          <Field label="الطبيب"><Select value={f.doctor_id} onChange={(v) => setF({ ...f, doctor_id: v })}
            options={docs.map((x: any) => ({ value: x.id, label: x.full_name }))} /></Field>
          <Field label="التاريخ"><input className="inp" type="date" value={f.date}
            onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="الوقت"><input className="inp" type="time" value={f.time}
            onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
        </div>

        {f.doctor_id && (
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs font-bold text-slate-600 mb-2">
              مواعيد الطبيب المتاحة — {wd} {slots.length ? "" : "(لا يوجد جدول لهذا اليوم)"}
            </p>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {slots.map((s) => (
                <button key={s} type="button" onClick={() => setF({ ...f, time: s })}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
                    f.time === s ? "bg-brand-600 text-white" : "bg-white border border-slate-200 hover:bg-brand-50"}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="مصدر الحجز"><Select value={f.source} onChange={(v) => setF({ ...f, source: v })} placeholder=""
            options={["phone", "walk_in", "online", "referral"].map((v) => ({ value: v, label: t(v) }))} /></Field>
          <Field label="السبب / الشكوى"><input className="inp" value={f.reason}
            onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        </div>
      </div>
      <button onClick={save} className="btn-primary w-full mt-5">تأكيد الحجز</button>
    </Modal>
  );
}
