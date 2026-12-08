"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Spinner } from "@/components/ui";
import { d, dt } from "@/lib/format";

export default function PrintRx() {
  const { id } = useParams<{ id: string }>();
  const [rx, setRx] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [hospital, setHospital] = useState<any>(null);

  useEffect(() => {
    (async () => {
      const [a, b, c] = await Promise.all([
        supabase.from("prescriptions")
          .select("*, patients(full_name, mrn, phone, age_years, gender), doctors(full_name, title, specialty)")
          .eq("id", id).maybeSingle(),
        supabase.from("prescription_items").select("*").eq("prescription_id", id).order("sort_order"),
        supabase.from("settings").select("*").maybeSingle(),
      ]);
      setRx(a.data); setItems(b.data ?? []); setHospital(c.data);
      if (a.data) {
        await supabase.from("prescriptions")
          .update({ printed_count: (a.data as any).printed_count + 1 }).eq("id", id);
        setTimeout(() => window.print(), 600);
      }
    })();
  }, [id]);

  if (!rx) return <Spinner />;

  return (
    <main className="min-h-screen bg-white p-8 print:p-0">
      <div className="mx-auto max-w-2xl">
        <header className="flex items-start justify-between border-b-2 border-brand-700 pb-4">
          <div>
            <h1 className="text-2xl font-extrabold text-brand-800">{hospital?.hospital_name ?? "مستشفى حورية"}</h1>
            {hospital?.address && <p className="text-xs text-slate-500 mt-1">{hospital.address}</p>}
            {hospital?.phone && <p className="text-xs text-slate-500" dir="ltr">{hospital.phone}</p>}
          </div>
          <div className="text-left text-xs text-slate-500">
            <p>روشتة رقم: <b dir="ltr">{rx.rx_no}</b></p>
            <p>{dt(rx.issued_at)}</p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-4 py-4 text-sm border-b border-slate-200">
          <p>الاسم: <b>{rx.patients?.full_name}</b></p>
          <p>رقم الملف: <b dir="ltr">{rx.patients?.mrn}</b></p>
          <p>السن: <b>{rx.patients?.age_years ? `${rx.patients.age_years} سنة` : "—"}</b></p>
          <p>النوع: <b>{rx.patients?.gender === "female" ? "أنثى" : rx.patients?.gender === "male" ? "ذكر" : "—"}</b></p>
          {rx.diagnosis && <p className="col-span-2">التشخيص: <b>{rx.diagnosis}</b></p>}
        </section>

        <section className="py-6">
          <p className="text-4xl font-serif text-brand-800 mb-4">℞</p>
          <ol className="space-y-4">
            {items.map((m, i) => (
              <li key={m.id} className="flex gap-3">
                <span className="font-bold text-slate-400">{i + 1}.</span>
                <div>
                  <p className="font-bold text-lg">{m.drug_name}</p>
                  <p className="text-sm text-slate-600">
                    {[m.dose, m.frequency, m.duration].filter(Boolean).join(" — ")}
                  </p>
                  {m.instructions && <p className="text-xs text-slate-500 mt-0.5">{m.instructions}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>

        {rx.advice && (
          <section className="border-t border-slate-200 pt-4 text-sm">
            <p className="font-bold mb-1">تعليمات:</p>
            <p className="text-slate-700">{rx.advice}</p>
          </section>
        )}

        {rx.follow_up_date && (
          <p className="mt-4 text-sm">موعد المتابعة: <b>{d(rx.follow_up_date)}</b></p>
        )}

        <footer className="mt-12 flex items-end justify-between border-t border-slate-200 pt-4">
          <p className="text-[10px] text-slate-400">هذه الروشتة صادرة إلكترونيًا من نظام المستشفى</p>
          <div className="text-center">
            <p className="text-sm font-bold">{rx.doctors?.title} {rx.doctors?.full_name}</p>
            <p className="text-xs text-slate-500">{rx.doctors?.specialty}</p>
            <p className="mt-6 text-xs text-slate-400 border-t border-slate-300 pt-1">التوقيع</p>
          </div>
        </footer>

        <button onClick={() => window.print()} className="btn-primary mt-8 no-print">🖨️ طباعة</button>
      </div>
    </main>
  );
}
