"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Card, Table, Badge, Spinner, Select, STATUS_TONE } from "@/components/ui";
import { EGP, num, t, time } from "@/lib/format";

export default function Queue() {
  const [rows, setRows] = useState<any[]>([]);
  const [depts, setDepts] = useState<any[]>([]);
  const [dept, setDept] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const { data } = await supabase.from("v_live_queue").select("*");
    setRows(data ?? []); setLoading(false);
  };

  useEffect(() => {
    supabase.from("departments").select("id, name").eq("is_active", true).order("name")
      .then(({ data }) => setDepts(data ?? []));
    load();
    const i = setInterval(load, 20_000);
    return () => clearInterval(i);
  }, []);

  const list = dept ? rows.filter((r) => r.department_id === dept) : rows;
  const waiting = list.filter((r) => r.status === "waiting").length;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">طابور الانتظار</h1>
          <p className="text-sm text-slate-500 mt-1">
            {num(list.length)} حالة اليوم · {num(waiting)} في الانتظار · يُحدَّث تلقائيًا
          </p>
        </div>
        <div className="w-56">
          <Select value={dept} onChange={setDept} placeholder="كل الأقسام"
            options={depts.map((d) => ({ value: d.id, label: d.name }))} />
        </div>
      </div>

      <Card>
        {loading ? <Spinner /> : (
          <Table head={["الدور", "المريض", "القسم", "الطبيب", "النوع", "الوصول", "المطلوب", "الحالة", ""]}>
            {list.map((q) => (
              <tr key={q.visit_id} className={q.status === "in_progress" ? "bg-brand-50/50" : ""}>
                <td className="td"><span className="inline-grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white font-extrabold tabular-nums">{q.queue_number}</span></td>
                <td className="td">
                  <span className="font-bold">{q.patient_name}</span>
                  <span className="block text-[11px] text-slate-400" dir="ltr">{q.mrn} · {q.phone}</span>
                </td>
                <td className="td text-xs">{q.department_name ?? "—"}</td>
                <td className="td text-xs">{q.doctor_name ?? "—"}</td>
                <td className="td"><Badge tone="violet">{t(q.visit_type)}</Badge></td>
                <td className="td text-xs tabular-nums">{time(q.arrived_at)}</td>
                <td className="td tabular-nums font-semibold">{EGP(Number(q.net_amount) - Number(q.paid_amount))}</td>
                <td className="td"><Badge tone={STATUS_TONE[q.status]}>{t(q.status)}</Badge></td>
                <td className="td"><Link href={`/visits/${q.visit_id}`} className="btn-primary !py-1 !px-3 text-xs">فتح</Link></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
