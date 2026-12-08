"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLookups } from "@/lib/hooks";
import { Card, Table, Badge, Modal, Field, Select, useToast, Spinner, Stat, STATUS_TONE } from "@/components/ui";
import { EGP, num, t, dt } from "@/lib/format";

export default function Operations() {
  const lk = useLookups();
  const { toast, error, node } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<any | null>(null);
  const [status, setStatus] = useState("");

  const load = async () => {
    setLoading(true);
    let q = supabase.from("operations")
      .select("*, patients(full_name, mrn, phone), services(name), surgeon:surgeon_id(full_name), anesthetist:anesthetist_id(full_name)")
      .order("scheduled_at", { ascending: false }).limit(200);
    if (status) q = q.eq("status", status);
    const { data } = await q;
    setRows(data ?? []); setLoading(false);
  };
  useEffect(() => { load(); }, [status]);

  const move = async (id: string, s: string) => {
    const patch: any = { status: s };
    if (s === "in_progress") patch.started_at = new Date().toISOString();
    if (s === "completed") patch.ended_at = new Date().toISOString();
    const { error: e } = await supabase.from("operations").update(patch).eq("id", id);
    if (e) return error(e.message);
    toast("تم التحديث"); load();
  };

  return (
    <>
      {node}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">العمليات</h1>
          <p className="text-sm text-slate-500 mt-1">جدولة العمليات وفريق العمل والتكلفة</p>
        </div>
        <div className="flex gap-2">
          <div className="w-44">
            <Select value={status} onChange={setStatus} placeholder="كل الحالات"
              options={["scheduled", "in_progress", "completed", "postponed", "cancelled"]
                .map((v) => ({ value: v, label: t(v) }))} />
          </div>
          <button onClick={() => setEdit({})} className="btn-primary">+ جدولة عملية</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="مجدولة" value={num(rows.filter((r) => r.status === "scheduled").length)} icon="📅" tone="brand" />
        <Stat label="جارية" value={num(rows.filter((r) => r.status === "in_progress").length)} icon="⚕️" tone="amber" />
        <Stat label="مكتملة" value={num(rows.filter((r) => r.status === "completed").length)} icon="✓" tone="green" />
        <Stat label="إيراد العمليات" value={EGP(rows.filter((r) => r.status === "completed")
          .reduce((s, r) => s + Number(r.total_amount), 0))} icon="💰" tone="violet" />
      </div>

      <Card>
        {loading ? <Spinner /> : (
          <Table head={["المريض", "العملية", "الجرّاح", "التخدير", "الغرفة", "الموعد", "التكلفة", "الحالة", "إجراء"]}>
            {rows.map((o) => (
              <tr key={o.id}>
                <td className="td">
                  <Link href={`/patients/${o.patient_id}`} className="font-bold hover:text-brand-700">{o.patients?.full_name}</Link>
                  <span className="block text-[11px] text-slate-400" dir="ltr">{o.patients?.mrn}</span>
                </td>
                <td className="td font-semibold text-sm">{o.services?.name ?? o.code ?? "—"}</td>
                <td className="td text-xs">{o.surgeon?.full_name ?? "—"}</td>
                <td className="td text-xs">{o.anesthetist?.full_name ?? "—"}</td>
                <td className="td text-xs">{o.operating_room ?? "—"}</td>
                <td className="td text-xs">{dt(o.scheduled_at)}</td>
                <td className="td tabular-nums font-semibold">{EGP(o.total_amount)}</td>
                <td className="td"><Badge tone={STATUS_TONE[o.status]}>{t(o.status)}</Badge></td>
                <td className="td space-x-2">
                  {o.status === "scheduled" && <>
                    <button onClick={() => move(o.id, "in_progress")} className="text-amber-700 text-xs font-bold">بدء</button>
                    <button onClick={() => move(o.id, "postponed")} className="text-slate-500 text-xs font-bold">تأجيل</button>
                  </>}
                  {o.status === "in_progress" &&
                    <button onClick={() => move(o.id, "completed")} className="text-emerald-700 text-xs font-bold">إنهاء</button>}
                  <button onClick={() => setEdit(o)} className="text-brand-700 text-xs font-bold">تعديل</button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {edit && <OpModal row={edit} lk={lk} onClose={() => setEdit(null)}
        onDone={() => { setEdit(null); load(); }} error={error} toast={toast} />}
    </>
  );
}

function OpModal({ row, lk, onClose, onDone, error, toast }: any) {
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<any[]>([]);
  const [patient, setPatient] = useState<any | null>(row.patients ? { id: row.patient_id, ...row.patients } : null);
  const [f, setF] = useState<any>({
    service_id: "", surgeon_id: "", anesthetist_id: "", operating_room: "",
    anesthesia_type: "", total_amount: "0", notes: "", outcome: "", ...row,
    scheduled_at: row.scheduled_at ? new Date(row.scheduled_at).toISOString().slice(0, 16) : "",
  });
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (search.trim().length < 3) { setMatches([]); return; }
    const h = setTimeout(async () => {
      const { data } = await supabase.from("patients").select("id, mrn, full_name, phone")
        .or(`full_name.ilike.%${search.trim()}%,phone.ilike.%${search.trim()}%`).limit(6);
      setMatches(data ?? []);
    }, 300);
    return () => clearTimeout(h);
  }, [search]);

  const opSvcs = lk.services.filter((s: any) => s.category === "operation");
  useEffect(() => {
    const s = opSvcs.find((x: any) => x.id === f.service_id);
    if (s && !row.id) set("total_amount", String(s.price));
  }, [f.service_id]);

  const save = async () => {
    if (!patient?.id) return error("اختر المريض");
    const payload = {
      patient_id: patient.id, service_id: f.service_id || null,
      surgeon_id: f.surgeon_id || null, anesthetist_id: f.anesthetist_id || null,
      operating_room: f.operating_room || null,
      scheduled_at: f.scheduled_at ? new Date(f.scheduled_at).toISOString() : null,
      anesthesia_type: f.anesthesia_type || null,
      total_amount: Number(f.total_amount) || 0,
      notes: f.notes || null, outcome: f.outcome || null,
    };
    const res = row.id
      ? await supabase.from("operations").update(payload).eq("id", row.id)
      : await supabase.from("operations").insert(payload);
    if (res.error) return error(res.error.message);
    toast("تم الحفظ"); onDone();
  };

  return (
    <Modal open onClose={onClose} title={row.id ? "تعديل عملية" : "جدولة عملية"} wide>
      <div className="space-y-4">
        <Field label="المريض *">
          {patient ? (
            <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm">
              <span className="font-semibold">{patient.full_name} · {patient.mrn}</span>
              <button onClick={() => setPatient(null)} className="text-xs font-bold text-emerald-800 underline">تغيير</button>
            </div>
          ) : (
            <>
              <input className="inp" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث بالاسم أو التليفون…" />
              {matches.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {matches.map((m) => (
                    <button key={m.id} type="button" onClick={() => { setPatient(m); setMatches([]); }}
                      className="btn-ghost !py-1.5 !px-3 text-xs">{m.full_name} · {m.phone}</button>
                  ))}
                </div>
              )}
            </>
          )}
        </Field>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="العملية"><Select value={f.service_id ?? ""} onChange={(v) => set("service_id", v)}
            options={opSvcs.map((s: any) => ({ value: s.id, label: `${s.name} — ${s.price}` }))} /></Field>
          <Field label="الجرّاح"><Select value={f.surgeon_id ?? ""} onChange={(v) => set("surgeon_id", v)} options={lk.doctorOpts} /></Field>
          <Field label="طبيب التخدير"><Select value={f.anesthetist_id ?? ""} onChange={(v) => set("anesthetist_id", v)} options={lk.doctorOpts} /></Field>
          <Field label="نوع التخدير"><input className="inp" value={f.anesthesia_type ?? ""}
            onChange={(e) => set("anesthesia_type", e.target.value)} placeholder="كلي / نصفي / موضعي" /></Field>
          <Field label="غرفة العمليات"><input className="inp" value={f.operating_room ?? ""}
            onChange={(e) => set("operating_room", e.target.value)} /></Field>
          <Field label="الموعد"><input className="inp" type="datetime-local" value={f.scheduled_at}
            onChange={(e) => set("scheduled_at", e.target.value)} /></Field>
          <Field label="التكلفة الإجمالية"><input className="inp" type="number" min={0} value={f.total_amount}
            onChange={(e) => set("total_amount", e.target.value)} /></Field>
          <Field label="النتيجة"><input className="inp" value={f.outcome ?? ""}
            onChange={(e) => set("outcome", e.target.value)} placeholder="ناجحة / مضاعفات" /></Field>
          <Field label="ملاحظات" wide><input className="inp" value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
        </div>
      </div>
      <button onClick={save} className="btn-primary w-full mt-5">حفظ</button>
    </Modal>
  );
}
