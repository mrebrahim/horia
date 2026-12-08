"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useLookups } from "@/lib/hooks";
import { Card, Table, Badge, Modal, Field, Select, useToast, Spinner, Stat } from "@/components/ui";
import { BarChart, Donut, LineChart } from "@/components/charts";
import { EGP, num, t, d, monthKey, monthLabel, pct } from "@/lib/format";

const CATS = ["supplies", "medications", "rent", "utilities", "maintenance", "equipment", "marketing", "taxes", "other"];

export default function Finance() {
  const lk = useLookups();
  const { toast, error, node } = useToast();
  const [month, setMonth] = useState(monthKey());
  const [pnl, setPnl] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [payMethods, setPayMethods] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<any | null>(null);

  const load = async () => {
    setLoading(true);
    const end = new Date(month); end.setMonth(end.getMonth() + 1);
    const endS = end.toISOString().slice(0, 10);
    const [a, b, c] = await Promise.all([
      supabase.from("v_monthly_pnl").select("*").order("period_month"),
      supabase.from("expenses").select("*, departments(name)")
        .gte("expense_date", month).lt("expense_date", endS).order("expense_date", { ascending: false }),
      supabase.from("payments").select("amount, method").gte("paid_at", month).lt("paid_at", endS),
    ]);
    setPnl(a.data ?? []); setExpenses(b.data ?? []);
    const m: Record<string, number> = {};
    (c.data ?? []).forEach((p: any) => { m[p.method] = (m[p.method] ?? 0) + Number(p.amount); });
    setPayMethods(Object.entries(m).map(([k, v]) => ({ label: t(k), value: v })));
    setLoading(false);
  };
  useEffect(() => { load(); }, [month]);

  const cur = pnl.find((r) => r.period_month === month);
  const byCat: Record<string, number> = {};
  expenses.forEach((e) => { byCat[e.category] = (byCat[e.category] ?? 0) + Number(e.amount); });

  const months = Array.from({ length: 12 }, (_, i) => {
    const dd = new Date(); dd.setMonth(dd.getMonth() - i);
    return monthKey(dd);
  });

  if (loading) return <Spinner />;

  return (
    <>
      {node}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">الإيرادات والمصروفات</h1>
          <p className="text-sm text-slate-500 mt-1">صافي ربح المستشفى شهريًا بعد النسب والمرتبات</p>
        </div>
        <div className="flex gap-2">
          <div className="w-44">
            <Select value={month} onChange={setMonth} placeholder=""
              options={months.map((m) => ({ value: m, label: monthLabel(m) }))} />
          </div>
          <button onClick={() => setEdit({})} className="btn-primary">+ تسجيل مصروف</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <Stat label="إيراد الشهر" value={EGP(cur?.gross_revenue)} icon="💰" tone="green"
          hint={`${num(cur?.visits_count)} زيارة`} />
        <Stat label="المحصّل فعليًا" value={EGP(cur?.collected)} icon="✓" tone="cyan" />
        <Stat label="نسب الأطباء" value={EGP(cur?.doctor_commissions)} icon="🩺" tone="violet" />
        <Stat label="إجمالي المصروفات" value={EGP(cur?.total_expenses)} icon="📉" tone="rose"
          hint={`منها مرتبات ${EGP(cur?.salaries)}`} />
        <Stat label="صافي الربح" value={EGP(cur?.net_profit)}
          icon={Number(cur?.net_profit ?? 0) >= 0 ? "📈" : "⚠️"}
          tone={Number(cur?.net_profit ?? 0) >= 0 ? "green" : "rose"}
          hint={cur?.net_margin_pct != null ? `هامش ${pct(cur.net_margin_pct)}` : undefined} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <Card title="الإيراد مقابل المصروف — ١٢ شهر" className="lg:col-span-2">
          <LineChart data={pnl.slice(-12).map((r) => ({
            label: new Date(r.period_month).toLocaleDateString("ar-EG", { month: "short" }),
            value: Number(r.gross_revenue),
          }))} format={(n) => EGP(n)} />
          <div className="mt-4">
            <BarChart data={pnl.slice(-6).map((r) => ({
              label: monthLabel(r.period_month), value: Number(r.net_profit),
            }))} format={(n) => EGP(n)} />
          </div>
        </Card>

        <div className="space-y-6">
          <Card title="المصروفات بالبند">
            <Donut data={Object.entries(byCat).map(([k, v]) => ({ label: t(k), value: v }))} format={(n) => EGP(n)} />
          </Card>
          <Card title="التحصيل بطريقة الدفع">
            <Donut data={payMethods} format={(n) => EGP(n)} />
          </Card>
        </div>
      </div>

      <Card title={`مصروفات ${monthLabel(month)}`}>
        <Table head={["التاريخ", "البند", "الوصف", "القسم", "المورد", "المبلغ", ""]}>
          {expenses.map((e) => (
            <tr key={e.id}>
              <td className="td text-xs">{d(e.expense_date)}</td>
              <td className="td"><Badge tone={e.category === "salaries" || e.category === "doctor_commissions" ? "violet" : "slate"}>{t(e.category)}</Badge></td>
              <td className="td font-semibold">{e.description}</td>
              <td className="td text-xs">{e.departments?.name ?? "—"}</td>
              <td className="td text-xs">{e.vendor ?? "—"}</td>
              <td className="td tabular-nums font-bold text-rose-700">{EGP(e.amount)}</td>
              <td className="td">
                {!e.payroll_run_id && (
                  <button className="text-rose-600 text-xs font-bold" onClick={async () => {
                    await supabase.from("expenses").delete().eq("id", e.id); load();
                  }}>حذف</button>
                )}
              </td>
            </tr>
          ))}
        </Table>
        <p className="mt-3 text-xs text-slate-500">
          المرتبات ونسب الأطباء تُسجَّل تلقائيًا كمصروف عند اعتماد مسيّر الشهر من صفحة «المرتبات والنسب».
        </p>
      </Card>

      {edit && <ExpenseModal lk={lk} onClose={() => setEdit(null)}
        onDone={() => { setEdit(null); load(); }} error={error} toast={toast} />}
    </>
  );
}

function ExpenseModal({ lk, onClose, onDone, error, toast }: any) {
  const [f, setF] = useState({
    expense_date: new Date().toISOString().slice(0, 10), category: "supplies",
    description: "", amount: "", department_id: "", vendor: "", reference: "",
  });
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));

  const save = async () => {
    if (!f.description.trim() || !Number(f.amount)) return error("الوصف والمبلغ مطلوبان");
    const { error: e } = await supabase.from("expenses").insert({
      expense_date: f.expense_date, category: f.category, description: f.description.trim(),
      amount: Number(f.amount), department_id: f.department_id || null,
      vendor: f.vendor || null, reference: f.reference || null,
    });
    if (e) return error(e.message);
    toast("تم تسجيل المصروف"); onDone();
  };

  return (
    <Modal open onClose={onClose} title="تسجيل مصروف">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="التاريخ"><input className="inp" type="date" value={f.expense_date}
          onChange={(e) => set("expense_date", e.target.value)} /></Field>
        <Field label="البند"><Select value={f.category} onChange={(v) => set("category", v)} placeholder=""
          options={CATS.map((c) => ({ value: c, label: t(c) }))} /></Field>
        <Field label="الوصف *" wide><input className="inp" value={f.description}
          onChange={(e) => set("description", e.target.value)} placeholder="شراء مستهلكات معمل" /></Field>
        <Field label="المبلغ *"><input className="inp" type="number" min={0} value={f.amount}
          onChange={(e) => set("amount", e.target.value)} /></Field>
        <Field label="القسم"><Select value={f.department_id} onChange={(v) => set("department_id", v)} options={lk.deptOpts} /></Field>
        <Field label="المورد"><input className="inp" value={f.vendor} onChange={(e) => set("vendor", e.target.value)} /></Field>
        <Field label="رقم الفاتورة"><input className="inp" dir="ltr" value={f.reference}
          onChange={(e) => set("reference", e.target.value)} /></Field>
      </div>
      <button onClick={save} className="btn-primary w-full mt-5">حفظ</button>
    </Modal>
  );
}
