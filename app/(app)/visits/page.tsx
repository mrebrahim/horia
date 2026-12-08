"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Card, Table, Badge, Spinner, Select, Stat, STATUS_TONE } from "@/components/ui";
import { EGP, num, t, d } from "@/lib/format";

export default function Visits() {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      let query = supabase.from("visits")
        .select("*, patients(full_name, mrn, phone), doctors(full_name), departments(name)")
        .gte("visit_date", from).lte("visit_date", to)
        .order("arrived_at", { ascending: false }).limit(300);
      if (status) query = query.eq("status", status);
      const { data } = await query;
      let list = data ?? [];
      if (q.trim()) {
        const s = q.trim();
        list = list.filter((v: any) =>
          v.patients?.full_name?.includes(s) || v.patients?.phone?.includes(s) ||
          v.patients?.mrn?.includes(s) || v.visit_no?.includes(s));
      }
      setRows(list); setLoading(false);
    })();
  }, [from, to, status, q]);

  const totals = rows.reduce((a, v) => ({
    gross: a.gross + Number(v.gross_amount), paid: a.paid + Number(v.paid_amount),
    doc: a.doc + Number(v.doctor_share_total), hosp: a.hosp + Number(v.hospital_share_total),
  }), { gross: 0, paid: 0, doc: 0, hosp: 0 });

  return (
    <>
      <h1 className="text-2xl font-extrabold mb-1">الزيارات والفواتير</h1>
      <p className="text-sm text-slate-500 mb-6">سجل الزيارات والتحصيل وتوزيع النسب</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="عدد الزيارات" value={num(rows.length)} icon="👥" />
        <Stat label="إجمالي الإيراد" value={EGP(totals.gross)} icon="💰" tone="green" />
        <Stat label="المحصّل" value={EGP(totals.paid)} icon="✓" tone="cyan"
          hint={`متبقٍ ${EGP(totals.gross - totals.paid)}`} />
        <Stat label="نصيب الأطباء" value={EGP(totals.doc)} icon="🩺" tone="violet"
          hint={`نصيب المستشفى ${EGP(totals.hosp)}`} />
      </div>

      <Card>
        <div className="grid sm:grid-cols-4 gap-3 mb-5">
          <div><label className="lbl">من</label><input type="date" className="inp" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><label className="lbl">إلى</label><input type="date" className="inp" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <div><label className="lbl">الحالة</label>
            <Select value={status} onChange={setStatus} placeholder="كل الحالات"
              options={["waiting", "in_progress", "completed", "cancelled"].map((v) => ({ value: v, label: t(v) }))} /></div>
          <div><label className="lbl">بحث</label><input className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم / تليفون / رقم" /></div>
        </div>

        {loading ? <Spinner /> : (
          <Table head={["رقم الزيارة", "المريض", "القسم", "الطبيب", "النوع", "التاريخ", "الإجمالي", "محصّل", "نسبة الطبيب", "الحالة", ""]}>
            {rows.map((v) => (
              <tr key={v.id}>
                <td className="td font-mono text-xs">{v.visit_no}</td>
                <td className="td">
                  <span className="font-semibold">{v.patients?.full_name}</span>
                  <span className="block text-[11px] text-slate-400" dir="ltr">{v.patients?.mrn}</span>
                </td>
                <td className="td text-xs">{v.departments?.name ?? "—"}</td>
                <td className="td text-xs">{v.doctors?.full_name ?? "—"}</td>
                <td className="td text-xs">{t(v.visit_type)}</td>
                <td className="td text-xs">{d(v.visit_date)}</td>
                <td className="td tabular-nums font-semibold">{EGP(v.gross_amount)}</td>
                <td className="td tabular-nums">{EGP(v.paid_amount)}</td>
                <td className="td tabular-nums text-emerald-700">{EGP(v.doctor_share_total)}</td>
                <td className="td"><Badge tone={STATUS_TONE[v.status]}>{t(v.status)}</Badge></td>
                <td className="td"><Link href={`/visits/${v.id}`} className="text-brand-700 text-xs font-bold">فتح</Link></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
