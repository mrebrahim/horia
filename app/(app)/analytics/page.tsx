"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Card, Stat, Table, Badge, Spinner, Select } from "@/components/ui";
import { BarChart, LineChart, Donut } from "@/components/charts";
import { EGP, num, pct, t, monthKey, monthLabel } from "@/lib/format";

export default function Analytics() {
  const [month, setMonth] = useState(monthKey());
  const [docs, setDocs] = useState<any[]>([]);
  const [depts, setDepts] = useState<any[]>([]);
  const [svc, setSvc] = useState<any[]>([]);
  const [pnl, setPnl] = useState<any[]>([]);
  const [targets, setTargets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [a, b, c, e, f] = await Promise.all([
        supabase.from("v_doctor_scorecard").select("*").eq("period_month", month)
          .order("performance_score", { ascending: false }),
        supabase.from("v_department_monthly").select("*").eq("period_month", month)
          .order("gross_revenue", { ascending: false }),
        supabase.from("v_service_monthly").select("*").eq("period_month", month)
          .order("revenue", { ascending: false }).limit(15),
        supabase.from("v_monthly_pnl").select("*").order("period_month").limit(13),
        supabase.from("monthly_targets").select("*, departments(name)").eq("period_month", month),
      ]);
      setDocs(a.data ?? []); setDepts(b.data ?? []); setSvc(c.data ?? []);
      setPnl(e.data ?? []); setTargets(f.data ?? []);
      setLoading(false);
    })();
  }, [month]);

  const months = Array.from({ length: 14 }, (_, i) => {
    const dd = new Date(); dd.setMonth(dd.getMonth() - i);
    return monthKey(dd);
  });

  if (loading) return <Spinner />;

  const cur = pnl.find((x) => x.period_month === month);
  const totalVisits = depts.reduce((s, x) => s + x.visits_count, 0);
  const totalRev = depts.reduce((s, x) => s + Number(x.gross_revenue), 0);
  const top = docs.slice(0, 5);
  const weak = [...docs].reverse().slice(0, 5);

  const deptTarget = targets.reduce((s, x) => s + Number(x.revenue_target), 0);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">التحليل الشامل</h1>
          <p className="text-sm text-slate-500 mt-1">قياس أداء المستشفى والأقسام والأطباء شهريًا</p>
        </div>
        <div className="w-48">
          <Select value={month} onChange={setMonth} placeholder=""
            options={months.map((m) => ({ value: m, label: monthLabel(m) }))} />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <Stat label="إجمالي الزيارات" value={num(totalVisits)} icon="👥" />
        <Stat label="إجمالي الإيراد" value={EGP(totalRev)} icon="💰" tone="green" />
        <Stat label="متوسط إيراد الزيارة" value={EGP(totalVisits ? totalRev / totalVisits : 0)} icon="📊" tone="cyan" />
        <Stat label="نسب الأطباء" value={EGP(cur?.doctor_commissions)} icon="🩺" tone="violet" />
        <Stat label="صافي الربح" value={EGP(cur?.net_profit)} icon="📈"
          tone={Number(cur?.net_profit ?? 0) >= 0 ? "green" : "rose"}
          hint={deptTarget ? `المستهدف ${EGP(deptTarget)} · تحقق ${pct(totalRev / deptTarget * 100)}` : undefined} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <Card title="🏆 أعلى ٥ أطباء أداءً">
          <ol className="space-y-3">
            {top.map((r, i) => (
              <li key={r.doctor_id} className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 font-extrabold">{i + 1}</span>
                <span className="flex-1 min-w-0">
                  <b className="block truncate">{r.doctor_name}</b>
                  <span className="text-xs text-slate-500">
                    {num(r.visits_count)} زيارة · {EGP(r.gross_revenue)} · إعادة {pct(r.followup_rate_pct ?? 0)}
                  </span>
                </span>
                <b className="tabular-nums text-emerald-700">{num(r.performance_score, 1)}</b>
              </li>
            ))}
            {!top.length && <p className="text-sm text-slate-400 py-6 text-center">لا توجد بيانات لهذا الشهر</p>}
          </ol>
        </Card>

        <Card title="⚠️ أطباء يحتاجون متابعة">
          <ol className="space-y-3">
            {weak.map((r) => (
              <li key={r.doctor_id} className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700 font-extrabold">!</span>
                <span className="flex-1 min-w-0">
                  <b className="block truncate">{r.doctor_name}</b>
                  <span className="text-xs text-slate-500">
                    {num(r.visits_count)} زيارة · متوسط {EGP(r.avg_revenue_per_visit)}
                    {r.no_show_rate_pct ? ` · لم يحضر ${pct(r.no_show_rate_pct)}` : ""}
                  </span>
                </span>
                <b className="tabular-nums text-rose-700">{num(r.performance_score, 1)}</b>
              </li>
            ))}
            {!weak.length && <p className="text-sm text-slate-400 py-6 text-center">لا توجد بيانات لهذا الشهر</p>}
          </ol>
          <p className="mt-4 text-[11px] text-slate-500">
            مؤشر الأداء = حجم الزيارات ٣٠٪ + الإيراد لكل زيارة ٢٥٪ + نسبة الإعادة (ثقة المريض) ٢٠٪
            + تقييم المرضى ١٥٪ + الالتزام بالمواعيد ١٠٪
          </p>
        </Card>
      </div>

      <Card title="كشف أداء الأطباء التفصيلي" className="mb-6">
        <Table head={["الطبيب", "القسم", "زيارات", "مرضى فريدون", "كشف جديد", "إعادة", "نسبة الإعادة",
          "إيراد", "متوسط/زيارة", "نسبته", "نصيب المستشفى", "متوسط الانتظار", "متوسط الكشف", "حجوزات", "لم يحضر", "تقييم", "المؤشر"]}>
          {docs.map((r) => (
            <tr key={r.doctor_id}>
              <td className="td font-bold">{r.doctor_name}</td>
              <td className="td text-xs">{r.department_name ?? "—"}</td>
              <td className="td tabular-nums font-semibold">{num(r.visits_count)}</td>
              <td className="td tabular-nums">{num(r.unique_patients)}</td>
              <td className="td tabular-nums">{num(r.new_visits ?? 0)}</td>
              <td className="td tabular-nums">{num(r.followup_visits ?? 0)}</td>
              <td className="td tabular-nums">{r.followup_rate_pct != null ? pct(r.followup_rate_pct) : "—"}</td>
              <td className="td tabular-nums">{EGP(r.gross_revenue)}</td>
              <td className="td tabular-nums">{EGP(r.avg_revenue_per_visit)}</td>
              <td className="td tabular-nums text-emerald-700">{EGP(r.doctor_share)}</td>
              <td className="td tabular-nums">{EGP(r.hospital_share)}</td>
              <td className="td tabular-nums">{r.avg_wait_minutes != null ? `${num(r.avg_wait_minutes, 1)} د` : "—"}</td>
              <td className="td tabular-nums">{r.avg_consult_minutes != null ? `${num(r.avg_consult_minutes, 1)} د` : "—"}</td>
              <td className="td tabular-nums">{num(r.appointments)}</td>
              <td className="td tabular-nums">{r.no_show_rate_pct != null ? pct(r.no_show_rate_pct) : "—"}</td>
              <td className="td tabular-nums">{r.avg_rating ? `⭐ ${r.avg_rating}` : "—"}</td>
              <td className="td tabular-nums font-extrabold">{num(r.performance_score, 1)}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <Card title="أداء الأقسام">
          <Table head={["القسم", "النوع", "زيارات", "إيراد", "متوسط/زيارة", "نصيب المستشفى"]}>
            {depts.map((x) => (
              <tr key={x.department_id}>
                <td className="td font-bold">{x.department_name}</td>
                <td className="td"><Badge tone="slate">{t(x.kind)}</Badge></td>
                <td className="td tabular-nums">{num(x.visits_count)}</td>
                <td className="td tabular-nums font-semibold">{EGP(x.gross_revenue)}</td>
                <td className="td tabular-nums">{EGP(x.avg_revenue_per_visit)}</td>
                <td className="td tabular-nums text-emerald-700">{EGP(x.hospital_share)}</td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="توزيع الإيراد على الأقسام">
          <Donut data={depts.map((x) => ({ label: x.department_name, value: Number(x.gross_revenue) }))}
            format={(n) => EGP(n)} />
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="تطور الإيراد وصافي الربح">
          <LineChart data={pnl.map((r) => ({ label: monthLabel(r.period_month).slice(0, 6), value: Number(r.gross_revenue) }))}
            format={(n) => EGP(n)} />
          <div className="mt-5">
            <BarChart data={pnl.slice(-8).map((r) => ({ label: monthLabel(r.period_month), value: Number(r.net_profit) }))}
              format={(n) => EGP(n)} />
          </div>
        </Card>

        <Card title="أعلى الخدمات ربحية">
          <Table head={["الخدمة", "التصنيف", "مرات", "إيراد", "نسبة الأطباء", "هامش تقديري"]}>
            {svc.map((s) => (
              <tr key={s.service_id}>
                <td className="td font-semibold">{s.service_name}</td>
                <td className="td text-xs">{t(s.category)}</td>
                <td className="td tabular-nums">{num(s.times_used)}</td>
                <td className="td tabular-nums font-semibold">{EGP(s.revenue)}</td>
                <td className="td tabular-nums">{EGP(s.doctor_share)}</td>
                <td className={`td tabular-nums font-semibold ${Number(s.estimated_margin) >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                  {EGP(s.estimated_margin)}
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
    </>
  );
}
