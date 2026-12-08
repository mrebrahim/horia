"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Card, Stat, Table, Badge, Spinner, STATUS_TONE } from "@/components/ui";
import { BarChart, LineChart, Donut } from "@/components/charts";
import { EGP, num, t, time, monthKey, monthLabel, pct } from "@/lib/format";

export default function Dashboard() {
  const [daily, setDaily] = useState<any[]>([]);
  const [pnl, setPnl] = useState<any[]>([]);
  const [docs, setDocs] = useState<any[]>([]);
  const [depts, setDepts] = useState<any[]>([]);
  const [queue, setQueue] = useState<any[]>([]);
  const [svc, setSvc] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const month = monthKey();
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    (async () => {
      const [a, b, c, e, f, g] = await Promise.all([
        supabase.from("v_daily_stats").select("*").order("visit_date", { ascending: false }).limit(30),
        supabase.from("v_monthly_pnl").select("*").order("period_month").limit(13),
        supabase.from("v_doctor_scorecard").select("*").eq("period_month", month)
          .order("performance_score", { ascending: false }),
        supabase.from("v_department_monthly").select("*").eq("period_month", month)
          .order("gross_revenue", { ascending: false }),
        supabase.from("v_live_queue").select("*").limit(12),
        supabase.from("v_service_monthly").select("*").eq("period_month", month)
          .order("revenue", { ascending: false }).limit(8),
      ]);
      setDaily(a.data ?? []); setPnl(b.data ?? []); setDocs(c.data ?? []);
      setDepts(e.data ?? []); setQueue(f.data ?? []); setSvc(g.data ?? []);
      setLoading(false);
    })();
  }, [month]);

  if (loading) return <Spinner />;

  const td = daily.find((x) => x.visit_date === today);
  const cur = pnl.find((x) => x.period_month === month);
  const prev = pnl[pnl.findIndex((x) => x.period_month === month) - 1];
  const growth = prev && Number(prev.gross_revenue)
    ? ((Number(cur?.gross_revenue ?? 0) - Number(prev.gross_revenue)) / Number(prev.gross_revenue)) * 100
    : null;

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold">لوحة الإدارة</h1>
        <p className="text-sm text-slate-500 mt-1">
          صورة سريعة لحالة المستشفى — {monthLabel(month)}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="مرضى اليوم" value={num(td?.visits ?? 0)} icon="👥" tone="brand"
          hint={`${num(td?.new_patients ?? 0)} جديد · ${num(td?.waiting ?? 0)} في الانتظار`} />
        <Stat label="إيراد اليوم" value={EGP(td?.revenue ?? 0)} icon="💵" tone="cyan" />
        <Stat label="إيراد الشهر" value={EGP(cur?.gross_revenue)} icon="💰" tone="green"
          hint={growth != null ? `${growth >= 0 ? "▲" : "▼"} ${pct(Math.abs(growth))} عن الشهر السابق` : undefined} />
        <Stat label="صافي ربح الشهر" value={EGP(cur?.net_profit)}
          tone={Number(cur?.net_profit ?? 0) >= 0 ? "green" : "rose"} icon="📈"
          hint={cur?.net_margin_pct != null ? `هامش ${pct(cur.net_margin_pct)}` : undefined} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <Card title="حركة المرضى — ٣٠ يوم" className="lg:col-span-2">
          <LineChart data={[...daily].reverse().map((x) => ({
            label: new Date(x.visit_date).toLocaleDateString("ar-EG", { day: "numeric", month: "short" }),
            value: x.visits,
          }))} format={(n) => `${num(n)} مريض`} />
        </Card>

        <Card title={`الطابور الآن (${num(queue.length)})`}
          action={<Link href="/queue" className="text-xs font-bold text-brand-700">الكل ←</Link>}>
          <Table head={["الدور", "المريض", "الحالة"]}>
            {queue.map((q) => (
              <tr key={q.visit_id}>
                <td className="td font-extrabold text-brand-700 tabular-nums">{q.queue_number}</td>
                <td className="td">
                  <Link href={`/visits/${q.visit_id}`} className="font-semibold hover:text-brand-700">{q.patient_name}</Link>
                  <span className="block text-[11px] text-slate-400">{time(q.arrived_at)} · {q.doctor_name ?? q.department_name}</span>
                </td>
                <td className="td"><Badge tone={STATUS_TONE[q.status]}>{t(q.status)}</Badge></td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <Card title="إيراد الأقسام هذا الشهر">
          <BarChart data={depts.map((x) => ({ label: x.department_name, value: Number(x.gross_revenue) }))}
            format={(n) => EGP(n)} />
        </Card>
        <Card title="زيارات الأقسام هذا الشهر">
          <Donut data={depts.map((x) => ({ label: x.department_name, value: x.visits_count }))} format={(n) => num(n)} />
        </Card>
      </div>

      <Card title="أداء الأطباء هذا الشهر"
        action={<Link href="/analytics" className="text-xs font-bold text-brand-700">التحليل الكامل ←</Link>}>
        <Table head={["#", "الطبيب", "التخصص", "زيارات", "مرضى", "إيراد", "متوسط/زيارة", "نسبة الإعادة", "لم يحضر", "التقييم", "مؤشر الأداء"]}>
          {docs.slice(0, 10).map((r, i) => (
            <tr key={r.doctor_id}>
              <td className="td font-bold text-slate-400">{i + 1}</td>
              <td className="td font-bold">{r.doctor_name}</td>
              <td className="td text-xs">{r.specialty ?? "—"}</td>
              <td className="td tabular-nums font-semibold">{num(r.visits_count)}</td>
              <td className="td tabular-nums">{num(r.unique_patients)}</td>
              <td className="td tabular-nums">{EGP(r.gross_revenue)}</td>
              <td className="td tabular-nums">{EGP(r.avg_revenue_per_visit)}</td>
              <td className="td tabular-nums">{r.followup_rate_pct != null ? pct(r.followup_rate_pct) : "—"}</td>
              <td className="td tabular-nums">{r.no_show_rate_pct != null ? pct(r.no_show_rate_pct) : "—"}</td>
              <td className="td tabular-nums">{r.avg_rating ? `⭐ ${r.avg_rating}` : "—"}</td>
              <td className="td">
                <ScoreBar score={Number(r.performance_score ?? 0)} />
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title="أعلى الخدمات إيرادًا هذا الشهر" className="mt-6">
        <BarChart data={svc.map((s) => ({ label: s.service_name, value: Number(s.revenue) }))} format={(n) => EGP(n)} />
      </Card>
    </>
  );
}

function ScoreBar({ score }: { score: number }) {
  const tone = score >= 70 ? "bg-emerald-500" : score >= 45 ? "bg-amber-500" : "bg-rose-500";
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 w-16 rounded-full bg-slate-100 overflow-hidden">
        <span className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.min(score, 100)}%` }} />
      </span>
      <b className="tabular-nums text-xs">{num(score, 1)}</b>
    </span>
  );
}
