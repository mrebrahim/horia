"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Card, Table, Badge, Spinner, Stat, Alert, STATUS_TONE } from "@/components/ui";
import { EGP, num, t, d, dt } from "@/lib/format";

export default function PatientFile() {
  const { id } = useParams<{ id: string }>();
  const [p, setP] = useState<any>(null);
  const [visits, setVisits] = useState<any[]>([]);
  const [rxs, setRxs] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [a, b, c, e] = await Promise.all([
        supabase.from("patients").select("*, insurers(name, coverage_percent)").eq("id", id).maybeSingle(),
        supabase.from("visits").select("*, doctors(full_name), departments(name)")
          .eq("patient_id", id).order("visit_date", { ascending: false }),
        supabase.from("prescriptions").select("*, doctors(full_name)").eq("patient_id", id).order("issued_at", { ascending: false }),
        supabase.from("diagnostic_orders").select("*, services(name)").eq("patient_id", id).order("ordered_at", { ascending: false }),
      ]);
      setP(a.data); setVisits(b.data ?? []); setRxs(c.data ?? []); setOrders(e.data ?? []);
      setLoading(false);
    })();
  }, [id]);

  if (loading) return <Spinner />;
  if (!p) return <Alert>الملف غير موجود</Alert>;

  const spent = visits.reduce((s, v) => s + Number(v.gross_amount), 0);
  const due = visits.reduce((s, v) => s + Number(v.net_amount) - Number(v.paid_amount), 0);

  return (
    <>
      <div className="mb-6">
        <Link href="/patients" className="text-xs font-semibold text-brand-700">← كل المرضى</Link>
        <h1 className="text-2xl font-extrabold mt-1">{p.full_name}</h1>
        <p className="text-sm text-slate-500 mt-1">
          <span dir="ltr">{p.mrn}</span> · <span dir="ltr">{p.phone}</span> · {t(p.gender)}
          {p.age_years ? ` · ${p.age_years} سنة` : ""} · {p.insurers?.name ?? "نقدي"}
        </p>
      </div>

      {(p.allergies || p.chronic_conditions) && (
        <div className="mb-6"><Alert kind="error">
          {p.allergies && <p><b>حساسية:</b> {p.allergies}</p>}
          {p.chronic_conditions && <p><b>أمراض مزمنة:</b> {p.chronic_conditions}</p>}
        </Alert></div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="عدد الزيارات" value={num(visits.length)} icon="👥" />
        <Stat label="إجمالي ما أنفقه" value={EGP(spent)} icon="💰" tone="green" />
        <Stat label="المتبقي عليه" value={EGP(due)} icon="⚠️" tone={due > 0 ? "rose" : "slate"} />
        <Stat label="روشتات" value={num(rxs.length)} icon="📝" tone="violet" />
      </div>

      <Card title="سجل الزيارات" className="mb-6">
        <Table head={["رقم الزيارة", "التاريخ", "القسم", "الطبيب", "النوع", "التشخيص", "المبلغ", "الحالة", ""]}>
          {visits.map((v) => (
            <tr key={v.id}>
              <td className="td font-mono text-xs">{v.visit_no}</td>
              <td className="td text-xs">{d(v.visit_date)}</td>
              <td className="td text-xs">{v.departments?.name ?? "—"}</td>
              <td className="td text-xs">{v.doctors?.full_name ?? "—"}</td>
              <td className="td text-xs">{t(v.visit_type)}</td>
              <td className="td text-xs max-w-[200px] truncate">{v.diagnosis ?? "—"}</td>
              <td className="td tabular-nums font-semibold">{EGP(v.gross_amount)}</td>
              <td className="td"><Badge tone={STATUS_TONE[v.status]}>{t(v.status)}</Badge></td>
              <td className="td"><Link href={`/visits/${v.id}`} className="text-brand-700 text-xs font-bold">فتح</Link></td>
            </tr>
          ))}
        </Table>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="الروشتات">
          <Table head={["رقم", "التاريخ", "الطبيب", "التشخيص", ""]}>
            {rxs.map((r) => (
              <tr key={r.id}>
                <td className="td font-mono text-xs">{r.rx_no}</td>
                <td className="td text-xs">{d(r.issued_at)}</td>
                <td className="td text-xs">{r.doctors?.full_name ?? "—"}</td>
                <td className="td text-xs max-w-[160px] truncate">{r.diagnosis ?? "—"}</td>
                <td className="td">
                  <Link href={`/print/rx/${r.id}`} target="_blank" className="text-brand-700 text-xs font-bold">🖨️ طباعة</Link>
                </td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="التحاليل والأشعة">
          <Table head={["النوع", "الخدمة", "الحالة", "التاريخ"]}>
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="td text-xs">{t(o.kind)}</td>
                <td className="td font-semibold text-sm">{o.services?.name ?? "—"}</td>
                <td className="td"><Badge tone={STATUS_TONE[o.status]}>{t(o.status)}</Badge></td>
                <td className="td text-xs">{d(o.ordered_at)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
    </>
  );
}
