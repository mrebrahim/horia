"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLookups } from "@/lib/hooks";
import { Card, Table, Badge, Field, Select, Modal, useToast, Spinner, STATUS_TONE, Alert } from "@/components/ui";
import { EGP, t, dt, time, num } from "@/lib/format";

export default function VisitPage() {
  const { id } = useParams<{ id: string }>();
  const lk = useLookups();
  const { toast, error, node } = useToast();
  const [visit, setVisit] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [pays, setPays] = useState<any[]>([]);
  const [rx, setRx] = useState<any | null>(null);
  const [rxItems, setRxItems] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [rxOpen, setRxOpen] = useState(false);

  const load = async () => {
    const { data: v } = await supabase.from("visits")
      .select("*, patients(*), doctors(id, full_name, specialty, title), departments(name), insurers(name, coverage_percent)")
      .eq("id", id).maybeSingle();
    setVisit(v);
    const [a, b, c, e] = await Promise.all([
      supabase.from("visit_items").select("*, services(name, category), doctors(full_name)").eq("visit_id", id).order("created_at"),
      supabase.from("payments").select("*").eq("visit_id", id).order("paid_at"),
      supabase.from("prescriptions").select("*").eq("visit_id", id).maybeSingle(),
      supabase.from("diagnostic_orders").select("*, services(name)").eq("visit_id", id).order("ordered_at"),
    ]);
    setItems(a.data ?? []); setPays(b.data ?? []); setRx(c.data ?? null); setOrders(e.data ?? []);
    if (c.data) {
      const { data: ri } = await supabase.from("prescription_items").select("*")
        .eq("prescription_id", (c.data as any).id).order("sort_order");
      setRxItems(ri ?? []);
    }
    setLoading(false);
  };
  useEffect(() => { if (id) load(); }, [id]);

  const setStatus = async (status: string) => {
    const { error: e } = await supabase.from("visits").update({ status }).eq("id", id);
    if (e) return error(e.message);
    toast("تم تحديث حالة الزيارة"); load();
  };

  const delItem = async (itemId: string) => {
    const { error: e } = await supabase.from("visit_items").delete().eq("id", itemId);
    if (e) return error(e.message);
    toast("تم حذف البند"); load();
  };

  if (loading || !lk.ready) return <Spinner />;
  if (!visit) return <Alert>الزيارة غير موجودة</Alert>;

  const due = Number(visit.net_amount) - Number(visit.paid_amount);

  return (
    <>
      {node}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6 no-print">
        <div>
          <Link href="/queue" className="text-xs font-semibold text-brand-700">← رجوع للطابور</Link>
          <h1 className="text-2xl font-extrabold mt-1">
            {visit.patients.full_name}
            <span className="text-sm font-semibold text-slate-400 mx-2">{visit.patients.mrn}</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            زيارة <b dir="ltr">{visit.visit_no}</b> · الدور {visit.queue_number} ·{" "}
            {visit.departments?.name ?? "—"} · {visit.doctors?.full_name ?? "بدون طبيب"} · {dt(visit.arrived_at)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={STATUS_TONE[visit.status]}>{t(visit.status)}</Badge>
          <Badge tone="violet">{t(visit.visit_type)}</Badge>
          {visit.status === "waiting" && <button onClick={() => setStatus("in_progress")} className="btn-primary !py-1.5 text-xs">بدء الكشف</button>}
          {visit.status === "in_progress" && <button onClick={() => setStatus("completed")} className="btn-primary !py-1.5 text-xs">إنهاء الزيارة</button>}
          {visit.status !== "cancelled" && visit.status !== "completed" &&
            <button onClick={() => setStatus("cancelled")} className="btn-danger !py-1.5 text-xs">إلغاء</button>}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card title="الخدمات والفاتورة"
            action={<button onClick={() => setAddOpen(true)} className="btn-primary !py-1.5 text-xs">+ إضافة خدمة</button>}>
            <Table head={["الخدمة", "الطبيب المنفّذ", "الكمية", "السعر", "خصم", "الإجمالي", "نسبة الطبيب", ""]}>
              {items.map((it) => (
                <tr key={it.id}>
                  <td className="td font-semibold">{it.services?.name ?? it.description}</td>
                  <td className="td text-xs">{it.doctors?.full_name ?? "—"}</td>
                  <td className="td tabular-nums">{num(it.qty)}</td>
                  <td className="td tabular-nums">{EGP(it.unit_price)}</td>
                  <td className="td tabular-nums">{EGP(it.discount)}</td>
                  <td className="td font-bold tabular-nums">{EGP(it.amount)}</td>
                  <td className="td tabular-nums text-emerald-700">{EGP(it.doctor_share_amount)}</td>
                  <td className="td">
                    <button onClick={() => delItem(it.id)} className="text-rose-600 text-xs font-bold">حذف</button>
                  </td>
                </tr>
              ))}
            </Table>

            <dl className="mt-5 grid sm:grid-cols-2 gap-x-8 gap-y-2 text-sm border-t border-slate-100 pt-4">
              <Row k="الإجمالي" v={EGP(visit.gross_amount)} />
              <Row k="الخصم" v={EGP(visit.discount)} />
              {visit.insurers && <Row k={`تحمّل التأمين (${visit.insurers.name})`} v={EGP(visit.insurance_amount)} />}
              <Row k="المستحق على المريض" v={EGP(visit.net_amount)} bold />
              <Row k="المحصّل" v={EGP(visit.paid_amount)} />
              <Row k="المتبقي" v={EGP(due)} bold tone={due > 0 ? "text-rose-700" : "text-emerald-700"} />
              <Row k="نصيب الأطباء" v={EGP(visit.doctor_share_total)} />
              <Row k="نصيب المستشفى" v={EGP(visit.hospital_share_total)} />
            </dl>

            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => setPayOpen(true)} className="btn-primary !py-1.5 text-xs">💳 تحصيل مبلغ</button>
              <DiscountBtn visitId={id} current={visit.discount} onDone={load} error={error} toast={toast} />
            </div>
          </Card>

          <Card title="الروشتة" action={
            <div className="flex gap-2">
              <button onClick={() => setRxOpen(true)} className="btn-primary !py-1.5 text-xs">
                {rx ? "تعديل" : "+ كتابة روشتة"}
              </button>
              {rx && <Link href={`/print/rx/${rx.id}`} target="_blank" className="btn-ghost !py-1.5 text-xs">🖨️ طباعة</Link>}
            </div>
          }>
            {!rx ? <p className="text-sm text-slate-400 py-6 text-center">لم تُكتب روشتة لهذه الزيارة بعد.</p> : (
              <>
                <p className="text-sm"><b>التشخيص:</b> {rx.diagnosis || "—"}</p>
                <ol className="mt-3 space-y-2 text-sm list-decimal list-inside">
                  {rxItems.map((m) => (
                    <li key={m.id}>
                      <b>{m.drug_name}</b>
                      <span className="text-slate-500 text-xs mx-2">{[m.dose, m.frequency, m.duration].filter(Boolean).join(" · ")}</span>
                    </li>
                  ))}
                </ol>
                {rx.advice && <p className="mt-3 text-sm text-slate-600"><b>تعليمات:</b> {rx.advice}</p>}
              </>
            )}
          </Card>

          <Card title="طلبات التحاليل والأشعة"
            action={<OrderBtn visit={visit} lk={lk} onDone={load} error={error} toast={toast} />}>
            <Table head={["النوع", "الخدمة", "الحالة", "التاريخ"]}>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="td">{t(o.kind)}</td>
                  <td className="td font-semibold">{o.services?.name ?? "—"}</td>
                  <td className="td"><Badge tone={STATUS_TONE[o.status]}>{t(o.status)}</Badge></td>
                  <td className="td text-xs">{dt(o.ordered_at)}</td>
                </tr>
              ))}
            </Table>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="بيانات المريض">
            <dl className="space-y-2 text-sm">
              <Row k="رقم الملف" v={visit.patients.mrn} />
              <Row k="التليفون" v={<span dir="ltr">{visit.patients.phone}</span>} />
              <Row k="النوع" v={t(visit.patients.gender)} />
              <Row k="السن" v={visit.patients.age_years ? `${visit.patients.age_years} سنة` : "—"} />
              <Row k="فصيلة الدم" v={visit.patients.blood_type || "—"} />
              <Row k="حساسية" v={visit.patients.allergies || "—"} />
              <Row k="أمراض مزمنة" v={visit.patients.chronic_conditions || "—"} />
            </dl>
            <Link href={`/patients/${visit.patient_id}`} className="btn-ghost w-full mt-4 !py-1.5 text-xs">
              ملف المريض الكامل ←
            </Link>
          </Card>

          <Card title="العلامات الحيوية والتشخيص">
            <VitalsForm visit={visit} onDone={load} error={error} toast={toast} />
          </Card>

          <Card title="المدفوعات">
            <Table head={["المبلغ", "الطريقة", "الوقت"]}>
              {pays.map((p) => (
                <tr key={p.id}>
                  <td className="td font-bold tabular-nums">{EGP(p.amount)}</td>
                  <td className="td text-xs">{t(p.method)}</td>
                  <td className="td text-xs">{time(p.paid_at)}</td>
                </tr>
              ))}
            </Table>
          </Card>
        </div>
      </div>

      <AddItemModal open={addOpen} onClose={() => setAddOpen(false)} visit={visit} lk={lk}
        onDone={() => { setAddOpen(false); load(); }} error={error} toast={toast} />
      <PayModal open={payOpen} onClose={() => setPayOpen(false)} visit={visit} due={due}
        onDone={() => { setPayOpen(false); load(); }} error={error} toast={toast} />
      <RxModal open={rxOpen} onClose={() => setRxOpen(false)} visit={visit} rx={rx} rxItems={rxItems}
        onDone={() => { setRxOpen(false); load(); }} error={error} toast={toast} />
    </>
  );
}

function Row({ k, v, bold, tone }: any) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-500">{k}</dt>
      <dd className={`tabular-nums ${bold ? "font-extrabold" : "font-semibold"} ${tone ?? "text-slate-900"}`}>{v}</dd>
    </div>
  );
}

function DiscountBtn({ visitId, current, onDone, error, toast }: any) {
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState(String(current ?? 0));
  const save = async () => {
    const { error: e } = await supabase.from("visits").update({ discount: Number(val) || 0 }).eq("id", visitId);
    if (e) return error(e.message);
    toast("تم تحديث الخصم"); setOpen(false); onDone();
  };
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost !py-1.5 text-xs">تعديل الخصم</button>
      <Modal open={open} onClose={() => setOpen(false)} title="خصم على الزيارة">
        <Field label="قيمة الخصم (جنيه)">
          <input className="inp" type="number" min={0} value={val} onChange={(e) => setVal(e.target.value)} />
        </Field>
        <button onClick={save} className="btn-primary w-full mt-5">حفظ</button>
      </Modal>
    </>
  );
}

function AddItemModal({ open, onClose, visit, lk, onDone, error, toast }: any) {
  const [f, setF] = useState({ service_id: "", doctor_id: "", qty: "1", unit_price: "", discount: "0" });
  const svc = lk.services.find((s: any) => s.id === f.service_id);
  useEffect(() => { if (svc) setF((x) => ({ ...x, unit_price: String(svc.price) })); }, [f.service_id]);
  useEffect(() => { if (open) setF({ service_id: "", doctor_id: visit.doctor_id ?? "", qty: "1", unit_price: "", discount: "0" }); }, [open]);

  const save = async () => {
    if (!f.service_id) return error("اختر الخدمة");
    const { error: e } = await supabase.from("visit_items").insert({
      visit_id: visit.id, service_id: f.service_id, doctor_id: f.doctor_id || null,
      qty: Number(f.qty) || 1, unit_price: Number(f.unit_price) || 0, discount: Number(f.discount) || 0,
    });
    if (e) return error(e.message);
    toast("تمت إضافة الخدمة"); onDone();
  };

  return (
    <Modal open={open} onClose={onClose} title="إضافة خدمة للزيارة">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="الخدمة *" wide>
          <Select value={f.service_id} onChange={(v) => setF({ ...f, service_id: v })} options={lk.serviceOpts} />
        </Field>
        <Field label="الطبيب المنفّذ (صاحب النسبة)" wide>
          <Select value={f.doctor_id} onChange={(v) => setF({ ...f, doctor_id: v })}
            placeholder="بدون طبيب (إيراد مستشفى)" options={lk.doctorOpts} />
        </Field>
        <Field label="الكمية"><input className="inp" type="number" min={1} value={f.qty}
          onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>
        <Field label="سعر الوحدة"><input className="inp" type="number" min={0} value={f.unit_price}
          onChange={(e) => setF({ ...f, unit_price: e.target.value })} /></Field>
        <Field label="خصم"><input className="inp" type="number" min={0} value={f.discount}
          onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
      </div>
      <button onClick={save} className="btn-primary w-full mt-5">إضافة</button>
    </Modal>
  );
}

function PayModal({ open, onClose, visit, due, onDone, error, toast }: any) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  useEffect(() => { if (open) setAmount(due > 0 ? String(due) : ""); }, [open, due]);

  const save = async () => {
    const a = Number(amount);
    if (!a) return error("أدخل المبلغ");
    const { error: e } = await supabase.from("payments").insert({
      visit_id: visit.id, patient_id: visit.patient_id, amount: a, method,
    });
    if (e) return error(e.message);
    toast("تم تسجيل التحصيل"); onDone();
  };

  return (
    <Modal open={open} onClose={onClose} title="تحصيل مبلغ">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="المبلغ *"><input className="inp" type="number" value={amount}
          onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="طريقة الدفع">
          <Select value={method} onChange={setMethod} placeholder=""
            options={["cash", "card", "transfer", "wallet", "insurance"].map((v) => ({ value: v, label: t(v) }))} />
        </Field>
      </div>
      <p className="text-xs text-slate-500 mt-3">المتبقي حاليًا: <b>{EGP(due)}</b></p>
      <button onClick={save} className="btn-primary w-full mt-5">تسجيل</button>
    </Modal>
  );
}

function RxModal({ open, onClose, visit, rx, rxItems, onDone, error, toast }: any) {
  const [diagnosis, setDiagnosis] = useState("");
  const [advice, setAdvice] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [meds, setMeds] = useState<any[]>([{ drug_name: "", dose: "", frequency: "", duration: "" }]);

  useEffect(() => {
    if (!open) return;
    setDiagnosis(rx?.diagnosis ?? visit.diagnosis ?? "");
    setAdvice(rx?.advice ?? "");
    setFollowUp(rx?.follow_up_date ?? "");
    setMeds(rxItems.length ? rxItems.map((m: any) => ({ ...m })) : [{ drug_name: "", dose: "", frequency: "", duration: "" }]);
  }, [open]);

  const save = async () => {
    const clean = meds.filter((m) => m.drug_name.trim());
    if (!clean.length) return error("أضف دواء واحدًا على الأقل");
    let rxId = rx?.id;
    if (rxId) {
      await supabase.from("prescriptions").update({
        diagnosis, advice, follow_up_date: followUp || null }).eq("id", rxId);
      await supabase.from("prescription_items").delete().eq("prescription_id", rxId);
    } else {
      const { data, error: e } = await supabase.from("prescriptions").insert({
        visit_id: visit.id, patient_id: visit.patient_id, doctor_id: visit.doctor_id,
        diagnosis, advice, follow_up_date: followUp || null,
      }).select("id").single();
      if (e) return error(e.message);
      rxId = data.id;
    }
    const { error: e2 } = await supabase.from("prescription_items").insert(
      clean.map((m, i) => ({
        prescription_id: rxId, drug_name: m.drug_name, dose: m.dose,
        frequency: m.frequency, duration: m.duration, instructions: m.instructions ?? null, sort_order: i,
      }))
    );
    if (e2) return error(e2.message);
    if (diagnosis) await supabase.from("visits").update({ diagnosis }).eq("id", visit.id);
    toast("تم حفظ الروشتة"); onDone();
  };

  const upd = (i: number, k: string, v: string) =>
    setMeds((m) => m.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  return (
    <Modal open={open} onClose={onClose} title="الروشتة الطبية" wide>
      <div className="space-y-4">
        <Field label="التشخيص">
          <input className="inp" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
        </Field>

        <div>
          <label className="lbl">الأدوية</label>
          <div className="space-y-2">
            {meds.map((m, i) => (
              <div key={i} className="grid grid-cols-12 gap-2">
                <input className="inp col-span-4" placeholder="اسم الدواء" value={m.drug_name}
                  onChange={(e) => upd(i, "drug_name", e.target.value)} />
                <input className="inp col-span-2" placeholder="الجرعة" value={m.dose ?? ""}
                  onChange={(e) => upd(i, "dose", e.target.value)} />
                <input className="inp col-span-3" placeholder="عدد المرات" value={m.frequency ?? ""}
                  onChange={(e) => upd(i, "frequency", e.target.value)} />
                <input className="inp col-span-2" placeholder="المدة" value={m.duration ?? ""}
                  onChange={(e) => upd(i, "duration", e.target.value)} />
                <button type="button" onClick={() => setMeds((x) => x.filter((_, j) => j !== i))}
                  className="col-span-1 text-rose-600 font-bold">✕</button>
              </div>
            ))}
          </div>
          <button type="button" className="btn-ghost mt-2 !py-1.5 text-xs"
            onClick={() => setMeds((m) => [...m, { drug_name: "", dose: "", frequency: "", duration: "" }])}>
            + دواء آخر
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="تعليمات ونصائح">
            <input className="inp" value={advice} onChange={(e) => setAdvice(e.target.value)} />
          </Field>
          <Field label="موعد المتابعة">
            <input className="inp" type="date" value={followUp ?? ""} onChange={(e) => setFollowUp(e.target.value)} />
          </Field>
        </div>
      </div>
      <button onClick={save} className="btn-primary w-full mt-5">حفظ الروشتة</button>
    </Modal>
  );
}

function OrderBtn({ visit, lk, onDone, error, toast }: any) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("lab");
  const [serviceId, setServiceId] = useState("");
  const [addToBill, setAddToBill] = useState(true);
  const list = lk.services.filter((s: any) => s.category === (kind === "lab" ? "lab" : "radiology"));

  const save = async () => {
    if (!serviceId) return error("اختر الخدمة");
    const { error: e } = await supabase.from("diagnostic_orders").insert({
      kind, visit_id: visit.id, patient_id: visit.patient_id,
      service_id: serviceId, ordered_by_doctor_id: visit.doctor_id,
    });
    if (e) return error(e.message);
    if (addToBill) {
      const s = lk.services.find((x: any) => x.id === serviceId);
      await supabase.from("visit_items").insert({
        visit_id: visit.id, service_id: serviceId, unit_price: s?.price ?? 0, qty: 1,
      });
    }
    toast("تم تسجيل الطلب"); setOpen(false); setServiceId(""); onDone();
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-primary !py-1.5 text-xs">+ طلب جديد</button>
      <Modal open={open} onClose={() => setOpen(false)} title="طلب تحليل أو أشعة">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="النوع">
            <Select value={kind} onChange={(v) => { setKind(v); setServiceId(""); }} placeholder=""
              options={[{ value: "lab", label: "تحاليل" }, { value: "radiology", label: "أشعة" }]} />
          </Field>
          <Field label="الخدمة *">
            <Select value={serviceId} onChange={setServiceId}
              options={list.map((s: any) => ({ value: s.id, label: `${s.name} — ${s.price}` }))} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm mt-4 font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={addToBill}
            onChange={(e) => setAddToBill(e.target.checked)} />
          إضافة السعر لفاتورة الزيارة
        </label>
        <button onClick={save} className="btn-primary w-full mt-5">تسجيل الطلب</button>
      </Modal>
    </>
  );
}

function VitalsForm({ visit, onDone, error, toast }: any) {
  const v = visit.vitals ?? {};
  const [f, setF] = useState({
    bp: v.bp ?? "", temp: v.temp ?? "", pulse: v.pulse ?? "",
    weight: v.weight ?? "", spo2: v.spo2 ?? "",
    chief_complaint: visit.chief_complaint ?? "", diagnosis: visit.diagnosis ?? "",
  });
  const save = async () => {
    const { error: e } = await supabase.from("visits").update({
      vitals: { bp: f.bp, temp: f.temp, pulse: f.pulse, weight: f.weight, spo2: f.spo2 },
      chief_complaint: f.chief_complaint, diagnosis: f.diagnosis,
    }).eq("id", visit.id);
    if (e) return error(e.message);
    toast("تم الحفظ"); onDone();
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="ضغط"><input className="inp" value={f.bp} onChange={(e) => setF({ ...f, bp: e.target.value })} placeholder="120/80" /></Field>
        <Field label="حرارة"><input className="inp" value={f.temp} onChange={(e) => setF({ ...f, temp: e.target.value })} placeholder="37" /></Field>
        <Field label="نبض"><input className="inp" value={f.pulse} onChange={(e) => setF({ ...f, pulse: e.target.value })} /></Field>
        <Field label="وزن"><input className="inp" value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} /></Field>
        <Field label="أكسجين %" wide><input className="inp" value={f.spo2} onChange={(e) => setF({ ...f, spo2: e.target.value })} /></Field>
      </div>
      <Field label="الشكوى"><input className="inp" value={f.chief_complaint} onChange={(e) => setF({ ...f, chief_complaint: e.target.value })} /></Field>
      <Field label="التشخيص"><input className="inp" value={f.diagnosis} onChange={(e) => setF({ ...f, diagnosis: e.target.value })} /></Field>
      <button onClick={save} className="btn-ghost w-full !py-1.5 text-xs">حفظ</button>
    </div>
  );
}
