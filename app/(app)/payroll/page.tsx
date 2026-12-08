"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Card, Table, Badge, useToast, Spinner, Stat, Select, Alert, Modal, Field, STATUS_TONE } from "@/components/ui";
import { BarChart } from "@/components/charts";
import { EGP, num, t, monthKey, monthLabel, pct, dt } from "@/lib/format";

export default function Payroll() {
  const { toast, error, node } = useToast();
  const [month, setMonth] = useState(monthKey());
  const [run, setRun] = useState<any | null>(null);
  const [items, setItems] = useState<any[]>([]);
  const [comms, setComms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [adj, setAdj] = useState<any | null>(null);

  const load = async () => {
    setLoading(true);
    const [a, b] = await Promise.all([
      supabase.from("payroll_runs").select("*").eq("period_month", month).maybeSingle(),
      supabase.from("doctor_commissions").select("*, doctors(full_name, specialty, share_type, share_percent)")
        .eq("period_month", month).order("commission_amount", { ascending: false }),
    ]);
    setRun(a.data ?? null);
    setComms(b.data ?? []);
    if (a.data) {
      const { data } = await supabase.from("payroll_items")
        .select("*, staff(full_name, role), doctors(full_name, specialty)")
        .eq("payroll_run_id", (a.data as any).id);
      setItems(data ?? []);
    } else setItems([]);
    setLoading(false);
  };
  useEffect(() => { load(); }, [month]);

  const computeComms = async () => {
    setBusy(true);
    const { error: e } = await supabase.rpc("compute_doctor_commissions", { p_month: month });
    setBusy(false);
    if (e) return error(e.message);
    toast("تم حساب نسب الأطباء"); load();
  };

  const generate = async () => {
    setBusy(true);
    const { error: e } = await supabase.rpc("generate_payroll", { p_month: month });
    setBusy(false);
    if (e) return error(e.message);
    toast("تم توليد مسيّر المرتبات"); load();
  };

  const approve = async () => {
    if (!run) return;
    if (!confirm(`اعتماد مسيّر ${monthLabel(month)}؟ سيُسجَّل كمصروف ولن يمكن تعديله بعد الاعتماد.`)) return;
    setBusy(true);
    const { error: e } = await supabase.rpc("approve_payroll", { p_run_id: run.id });
    setBusy(false);
    if (e) return error(e.message);
    toast("تم اعتماد المسيّر وتسجيله في المصروفات"); load();
  };

  const months = Array.from({ length: 14 }, (_, i) => {
    const dd = new Date(); dd.setMonth(dd.getMonth() - i);
    return monthKey(dd);
  });

  const staffItems = items.filter((i) => i.staff_id);
  const docItems = items.filter((i) => i.doctor_id);
  const totalComm = comms.reduce((s, c) => s + Number(c.net_payable), 0);

  if (loading) return <Spinner />;

  return (
    <>
      {node}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">المرتبات ونسب الأطباء</h1>
          <p className="text-sm text-slate-500 mt-1">
            حساب نسب الأطباء ومرتبات الموظفين آخر كل شهر، ثم الاعتماد والتسجيل في المصروفات
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="w-44">
            <Select value={month} onChange={setMonth} placeholder=""
              options={months.map((m) => ({ value: m, label: monthLabel(m) }))} />
          </div>
          <button onClick={computeComms} className="btn-ghost" disabled={busy}>🧮 حساب النسب</button>
          <button onClick={generate} className="btn-primary" disabled={busy || run?.status !== "draft" && !!run}>
            {run ? "إعادة توليد المسيّر" : "توليد المسيّر"}
          </button>
          {run?.status === "draft" && (
            <button onClick={approve} className="btn bg-emerald-600 text-white hover:bg-emerald-700" disabled={busy}>
              ✓ اعتماد
            </button>
          )}
        </div>
      </div>

      {run && (
        <div className="mb-6">
          <Alert kind={run.status === "draft" ? "info" : "ok"}>
            مسيّر {monthLabel(month)} — الحالة: <b>{t(run.status)}</b> · الإجمالي: <b>{EGP(run.total_amount)}</b>
            {run.approved_at && <> · اعتُمد في {dt(run.approved_at)}</>}
          </Alert>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="نسب الأطباء" value={EGP(totalComm)} icon="🩺" tone="violet"
          hint={`${num(comms.length)} طبيب`} />
        <Stat label="مرتبات الموظفين" value={EGP(staffItems.reduce((s, i) => s + Number(i.net_amount), 0))}
          icon="👷" tone="cyan" hint={`${num(staffItems.length)} موظف`} />
        <Stat label="مستحقات الأطباء بالمسيّر" value={EGP(docItems.reduce((s, i) => s + Number(i.net_amount), 0))}
          icon="💵" tone="brand" />
        <Stat label="إجمالي المسيّر" value={EGP(run?.total_amount)} icon="🧾" tone="green" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <Card title="نسب الأطباء — ترتيب حسب المستحق">
          <BarChart data={comms.slice(0, 10).map((c) => ({
            label: c.doctors?.full_name ?? "—", value: Number(c.net_payable),
          }))} format={(n) => EGP(n)} />
        </Card>
        <Card title="كيف تُحسب النسبة؟">
          <ul className="text-sm text-slate-600 space-y-2 list-disc list-inside">
            <li>كل خدمة في الزيارة بتتسجّل باسم الطبيب المنفّذ.</li>
            <li>نسبة الطبيب تُحسب بالترتيب: اتفاق خاص على الخدمة ← نسبة الخدمة ← نسبة الطبيب الافتراضية.</li>
            <li>آخر الشهر تتجمّع كل البنود في كشف واحد لكل طبيب مع عدد الزيارات والإيراد.</li>
            <li>تقدر تضيف <b>تسوية</b> (+/−) قبل الاعتماد لأي طبيب.</li>
            <li>بعد الاعتماد يتسجّل المبلغ تلقائيًا في المصروفات ويظهر في صافي الربح.</li>
          </ul>
        </Card>
      </div>

      <Card title={`كشف نسب الأطباء — ${monthLabel(month)}`}>
        <Table head={["الطبيب", "التخصص", "النسبة المتفقة", "زيارات", "بنود", "إيراده", "نسبته", "نصيب المستشفى", "تسوية", "المستحق", "الحالة", ""]}>
          {comms.map((c) => (
            <tr key={c.id}>
              <td className="td font-bold">{c.doctors?.full_name}</td>
              <td className="td text-xs">{c.doctors?.specialty ?? "—"}</td>
              <td className="td tabular-nums text-xs">
                {c.doctors?.share_type === "percent" ? pct(c.doctors.share_percent) : t(c.doctors?.share_type)}
              </td>
              <td className="td tabular-nums">{num(c.visits_count)}</td>
              <td className="td tabular-nums">{num(c.items_count)}</td>
              <td className="td tabular-nums">{EGP(c.gross_revenue)}</td>
              <td className="td tabular-nums font-bold text-emerald-700">{EGP(c.commission_amount)}</td>
              <td className="td tabular-nums">{EGP(c.hospital_amount)}</td>
              <td className={`td tabular-nums ${Number(c.adjustments) < 0 ? "text-rose-700" : "text-slate-600"}`}>
                {EGP(c.adjustments)}
              </td>
              <td className="td tabular-nums font-extrabold">{EGP(c.net_payable)}</td>
              <td className="td"><Badge tone={STATUS_TONE[c.status]}>{t(c.status)}</Badge></td>
              <td className="td">
                {c.status === "draft" && (
                  <button onClick={() => setAdj(c)} className="text-brand-700 text-xs font-bold">تسوية</button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {!!items.length && (
        <Card title={`مسيّر المرتبات — ${monthLabel(month)}`} className="mt-6">
          <Table head={["الاسم", "الوظيفة", "أساسي", "بدلات", "إضافي", "نسب", "تأمينات", "غياب", "خصم غياب", "الصافي"]}>
            {items.map((i) => (
              <tr key={i.id}>
                <td className="td font-bold">{i.staff?.full_name ?? i.doctors?.full_name}</td>
                <td className="td"><Badge tone={i.doctor_id ? "violet" : "slate"}>
                  {i.doctor_id ? "طبيب" : t(i.staff?.role)}
                </Badge></td>
                <td className="td tabular-nums">{EGP(i.base_salary)}</td>
                <td className="td tabular-nums">{EGP(i.allowances)}</td>
                <td className="td tabular-nums text-emerald-700">{EGP(i.overtime)}</td>
                <td className="td tabular-nums text-violet-700">{EGP(i.commission_amount)}</td>
                <td className="td tabular-nums text-rose-700">{EGP(i.insurance_deduction)}</td>
                <td className="td tabular-nums">{num(i.absence_days, 1)}</td>
                <td className="td tabular-nums text-rose-700">{EGP(i.absence_deduction)}</td>
                <td className="td tabular-nums font-extrabold">{EGP(i.net_amount)}</td>
              </tr>
            ))}
          </Table>
          <div className="mt-4 flex justify-end">
            <button onClick={() => window.print()} className="btn-ghost !py-1.5 text-xs">🖨️ طباعة المسيّر</button>
          </div>
        </Card>
      )}

      {adj && <AdjModal row={adj} onClose={() => setAdj(null)}
        onDone={() => { setAdj(null); load(); }} error={error} toast={toast} />}
    </>
  );
}

function AdjModal({ row, onClose, onDone, error, toast }: any) {
  const [val, setVal] = useState(String(row.adjustments ?? 0));
  const [note, setNote] = useState(row.notes ?? "");
  const save = async () => {
    const a = Number(val) || 0;
    const { error: e } = await supabase.from("doctor_commissions").update({
      adjustments: a, net_payable: Number(row.commission_amount) + a, notes: note || null,
    }).eq("id", row.id);
    if (e) return error(e.message);
    toast("تم حفظ التسوية"); onDone();
  };
  return (
    <Modal open onClose={onClose} title={`تسوية — ${row.doctors?.full_name}`}>
      <p className="text-sm text-slate-600 mb-4">
        النسبة المحسوبة: <b>{EGP(row.commission_amount)}</b>. أضف مبلغًا موجبًا كمكافأة أو سالبًا كخصم.
      </p>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="قيمة التسوية (+/−)">
          <input className="inp" type="number" value={val} onChange={(e) => setVal(e.target.value)} /></Field>
        <Field label="السبب">
          <input className="inp" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مكافأة / سلفة / خصم" /></Field>
      </div>
      <p className="mt-3 text-sm">المستحق بعد التسوية: <b>{EGP(Number(row.commission_amount) + (Number(val) || 0))}</b></p>
      <button onClick={save} className="btn-primary w-full mt-5">حفظ</button>
    </Modal>
  );
}
