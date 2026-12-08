"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Stat, Card, Spinner, Badge } from "@/components/ui";
import { BarChart, LineChart } from "@/components/charts";
import { num, t } from "@/lib/format";
import { ConfigGate } from "@/components/config-gate";

type Today = {
  visits_today: number; waiting_now: number; completed_today: number; new_patients_today: number;
  active_doctors: number; active_departments: number; lab_orders_today: number;
  radiology_orders_today: number; operations_today: number; visits_this_month: number;
};
type Dept = { department_name: string; kind: string; visits_today: number; waiting_now: number; visits_this_month: number };
type Trend = { day: string; visits: number };
type Month = { month: string; visits: number; patients: number };

export default function PublicDashboardPage() {
  return <ConfigGate><PublicDashboard /></ConfigGate>;
}

function PublicDashboard() {
  const [today, setToday] = useState<Today | null>(null);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [trend, setTrend] = useState<Trend[]>([]);
  const [months, setMonths] = useState<Month[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [clock, setClock] = useState("");

  const load = async () => {
    const [a, b, c, e] = await Promise.all([
      supabase.from("v_public_today").select("*").maybeSingle(),
      supabase.from("v_public_department_today").select("*"),
      supabase.from("v_public_trend_30d").select("*"),
      supabase.from("v_public_monthly_summary").select("*"),
    ]);
    if (a.error) setErr(a.error.message);
    setToday((a.data as Today) ?? null);
    setDepts((b.data as Dept[]) ?? []);
    setTrend((c.data as Trend[]) ?? []);
    setMonths((e.data as Month[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
    const i = setInterval(load, 60_000);
    const k = setInterval(() => setClock(new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", second: "2-digit" })), 1000);
    return () => { clearInterval(i); clearInterval(k); };
  }, []);

  return (
    <main className="min-h-screen">
      <header className="bg-gradient-to-l from-brand-800 via-brand-700 to-brand-600 text-white">
        <div className="mx-auto max-w-7xl px-5 py-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-brand-200 text-sm font-semibold">لوحة المتابعة العامة</p>
              <h1 className="text-3xl sm:text-4xl font-extrabold mt-1">مستشفى حورية</h1>
              <p className="text-brand-100/90 text-sm mt-2">
                {new Date().toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                {clock && <span className="tabular-nums mx-2 font-semibold">· {clock}</span>}
              </p>
            </div>
            <Link href="/login" className="btn bg-white/15 text-white hover:bg-white/25 backdrop-blur">
              دخول العاملين ←
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8 space-y-6">
        {loading ? <Spinner /> : err ? (
          <Card><p className="text-sm text-rose-700">تعذر تحميل البيانات: {err}</p></Card>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Stat label="مرضى اليوم" value={num(today?.visits_today)} icon="👥" tone="brand"
                hint={`منهم ${num(today?.new_patients_today)} حالة جديدة`} />
              <Stat label="في الانتظار الآن" value={num(today?.waiting_now)} icon="⏳" tone="amber" />
              <Stat label="تم الكشف اليوم" value={num(today?.completed_today)} icon="✓" tone="green" />
              <Stat label="مرضى هذا الشهر" value={num(today?.visits_this_month)} icon="📅" tone="violet" />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <Stat label="أطباء بالخدمة" value={num(today?.active_doctors)} icon="🩺" tone="cyan" />
              <Stat label="الأقسام" value={num(today?.active_departments)} icon="🏥" tone="slate" />
              <Stat label="تحاليل اليوم" value={num(today?.lab_orders_today)} icon="🧪" tone="green" />
              <Stat label="أشعة اليوم" value={num(today?.radiology_orders_today)} icon="🩻" tone="violet" />
              <Stat label="عمليات اليوم" value={num(today?.operations_today)} icon="⚕️" tone="rose" />
            </div>

            <div className="grid lg:grid-cols-5 gap-6">
              <Card title="حركة المرضى — آخر ٣٠ يوم" className="lg:col-span-3">
                <LineChart
                  data={trend.map((x) => ({
                    label: new Date(x.day).toLocaleDateString("ar-EG", { day: "numeric", month: "short" }),
                    value: x.visits,
                  }))}
                  format={(n) => `${num(n)} مريض`}
                />
              </Card>

              <Card title="الزحام الآن على الأقسام" className="lg:col-span-2">
                <BarChart data={depts.map((x) => ({ label: x.department_name, value: x.visits_today }))}
                  format={(n) => num(n)} />
              </Card>
            </div>

            <Card title="الأقسام">
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {depts.map((x) => (
                  <div key={x.department_name} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-slate-800">{x.department_name}</p>
                      <Badge tone="slate">{t(x.kind)}</Badge>
                    </div>
                    <div className="mt-3 flex gap-5 text-sm">
                      <span className="text-slate-500">اليوم <b className="text-slate-900 tabular-nums">{num(x.visits_today)}</b></span>
                      <span className="text-slate-500">انتظار <b className="text-amber-700 tabular-nums">{num(x.waiting_now)}</b></span>
                      <span className="text-slate-500">الشهر <b className="text-slate-900 tabular-nums">{num(x.visits_this_month)}</b></span>
                    </div>
                  </div>
                ))}
                {!depts.length && <p className="text-sm text-slate-400 py-6">لم تُسجَّل أقسام بعد.</p>}
              </div>
            </Card>

            <Card title="عدد المرضى شهريًا — آخر ١٢ شهر">
              <BarChart data={months.map((m) => ({ label: m.month, value: m.visits }))} format={(n) => `${num(n)} زيارة`} />
            </Card>
          </>
        )}

        <p className="text-center text-xs text-slate-400 pt-4">
          هذه اللوحة تعرض أرقامًا مجمّعة فقط · لا تُعرض أي بيانات شخصية للمرضى · تُحدَّث كل دقيقة
        </p>
      </div>
    </main>
  );
}
