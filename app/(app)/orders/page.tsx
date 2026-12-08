"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Card, Table, Badge, Modal, Field, Select, useToast, Spinner, Stat, STATUS_TONE } from "@/components/ui";
import { num, t, dt } from "@/lib/format";

export default function Orders() {
  const { toast, error, node } = useToast();
  const [kind, setKind] = useState("lab");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<any | null>(null);

  const load = async () => {
    setLoading(true);
    let q = supabase.from("diagnostic_orders")
      .select("*, patients(full_name, mrn, phone), services(name), doctors:ordered_by_doctor_id(full_name)")
      .eq("kind", kind).order("ordered_at", { ascending: false }).limit(200);
    if (status) q = q.eq("status", status);
    const { data } = await q;
    setRows(data ?? []); setLoading(false);
  };
  useEffect(() => { load(); }, [kind, status]);

  const move = async (id: string, s: string) => {
    const { error: e } = await supabase.from("diagnostic_orders")
      .update({ status: s, completed_at: s === "completed" ? new Date().toISOString() : null }).eq("id", id);
    if (e) return error(e.message);
    toast("تم التحديث"); load();
  };

  const pending = rows.filter((r) => ["ordered", "sample_collected", "in_progress"].includes(r.status));

  return (
    <>
      {node}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">{kind === "lab" ? "قسم التحاليل" : "قسم الأشعة"}</h1>
          <p className="text-sm text-slate-500 mt-1">متابعة الطلبات وإدخال النتائج</p>
        </div>
        <div className="flex gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1">
            {[["lab", "🧪 تحاليل"], ["radiology", "🩻 أشعة"]].map(([k, l]) => (
              <button key={k} onClick={() => setKind(k)}
                className={`rounded-lg px-4 py-1.5 text-sm font-bold transition ${
                  kind === k ? "bg-white shadow-sm text-brand-700" : "text-slate-600"}`}>{l}</button>
            ))}
          </div>
          <div className="w-44">
            <Select value={status} onChange={setStatus} placeholder="كل الحالات"
              options={["ordered", "sample_collected", "in_progress", "completed", "cancelled"]
                .map((v) => ({ value: v, label: t(v) }))} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="قيد التنفيذ" value={num(pending.length)} icon="⏳" tone="amber" />
        <Stat label="مكتملة" value={num(rows.filter((r) => r.status === "completed").length)} icon="✓" tone="green" />
        <Stat label="إجمالي الطلبات" value={num(rows.length)} icon="📋" />
        <Stat label="عاجل" value={num(rows.filter((r) => r.priority === "urgent").length)} icon="🚨" tone="rose" />
      </div>

      <Card>
        {loading ? <Spinner /> : (
          <Table head={["رقم الطلب", "المريض", "الفحص", "الطبيب الطالب", "الأولوية", "الحالة", "التاريخ", "إجراء"]}>
            {rows.map((o) => (
              <tr key={o.id}>
                <td className="td font-mono text-xs">{o.order_no}</td>
                <td className="td">
                  <Link href={`/patients/${o.patient_id}`} className="font-semibold hover:text-brand-700">
                    {o.patients?.full_name}
                  </Link>
                  <span className="block text-[11px] text-slate-400" dir="ltr">{o.patients?.mrn}</span>
                </td>
                <td className="td font-semibold text-sm">{o.services?.name ?? "—"}</td>
                <td className="td text-xs">{o.doctors?.full_name ?? "—"}</td>
                <td className="td">
                  {o.priority === "urgent"
                    ? <Badge tone="rose">عاجل</Badge> : <Badge tone="slate">عادي</Badge>}
                </td>
                <td className="td"><Badge tone={STATUS_TONE[o.status]}>{t(o.status)}</Badge></td>
                <td className="td text-xs">{dt(o.ordered_at)}</td>
                <td className="td space-x-2">
                  {o.status === "ordered" && kind === "lab" &&
                    <button onClick={() => move(o.id, "sample_collected")} className="text-brand-700 text-xs font-bold">سحب العينة</button>}
                  {["ordered", "sample_collected"].includes(o.status) &&
                    <button onClick={() => move(o.id, "in_progress")} className="text-amber-700 text-xs font-bold">بدء</button>}
                  {o.status !== "completed" && o.status !== "cancelled" &&
                    <button onClick={() => setResult(o)} className="text-emerald-700 text-xs font-bold">إدخال النتيجة</button>}
                  {o.status === "completed" &&
                    <button onClick={() => setResult(o)} className="text-slate-500 text-xs font-bold">عرض</button>}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {result && <ResultModal order={result} onClose={() => setResult(null)}
        onDone={() => { setResult(null); load(); }} error={error} toast={toast} />}
    </>
  );
}

function ResultModal({ order, onClose, onDone, error, toast }: any) {
  const [text, setText] = useState(order.result_text ?? "");
  const [url, setUrl] = useState(order.result_file_url ?? "");
  const done = order.status === "completed";

  const save = async () => {
    if (!text.trim() && !url.trim()) return error("أدخل النتيجة أو رابط الملف");
    const { error: e } = await supabase.from("diagnostic_orders").update({
      result_text: text || null, result_file_url: url || null,
      status: "completed", completed_at: new Date().toISOString(),
    }).eq("id", order.id);
    if (e) return error(e.message);
    toast("تم حفظ النتيجة"); onDone();
  };

  return (
    <Modal open onClose={onClose} title={`${order.services?.name} — ${order.patients?.full_name}`} wide>
      <div className="space-y-4">
        <Field label="النتيجة / التقرير">
          <textarea className="inp min-h-40" value={text} onChange={(e) => setText(e.target.value)}
            readOnly={done} placeholder="اكتب نتيجة التحليل أو تقرير الأشعة…" />
        </Field>
        <Field label="رابط ملف النتيجة (PDF أو صورة)">
          <input className="inp" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} readOnly={done} />
        </Field>
      </div>
      {!done && <button onClick={save} className="btn-primary w-full mt-5">حفظ وإنهاء الطلب</button>}
      {done && <p className="mt-4 text-xs text-slate-500">اكتملت في {dt(order.completed_at)}</p>}
    </Modal>
  );
}
