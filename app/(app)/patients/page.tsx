"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLookups } from "@/lib/hooks";
import { Card, Table, Modal, Field, Select, useToast, Spinner, Stat } from "@/components/ui";
import { num, t, d } from "@/lib/format";

export default function Patients() {
  const lk = useLookups();
  const { toast, error, node } = useToast();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<any[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<any | null>(null);

  const load = async () => {
    setLoading(true);
    let query = supabase.from("patients").select("*, insurers(name)", { count: "exact" })
      .order("created_at", { ascending: false }).limit(100);
    if (q.trim()) query = query.or(`full_name.ilike.%${q.trim()}%,phone.ilike.%${q.trim()}%,mrn.ilike.%${q.trim()}%`);
    const { data, count } = await query;
    setRows(data ?? []); setCount(count ?? 0); setLoading(false);
  };
  useEffect(() => { const h = setTimeout(load, 300); return () => clearTimeout(h); }, [q]);

  return (
    <>
      {node}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">المرضى</h1>
          <p className="text-sm text-slate-500 mt-1">{num(count)} ملف مسجَّل</p>
        </div>
        <button onClick={() => setEdit({})} className="btn-primary">+ ملف جديد</button>
      </div>

      <Card>
        <input className="inp mb-5 max-w-md" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="ابحث بالاسم أو التليفون أو رقم الملف…" />
        {loading ? <Spinner /> : (
          <Table head={["رقم الملف", "الاسم", "التليفون", "النوع", "السن", "التأمين", "تاريخ التسجيل", ""]}>
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="td font-mono text-xs">{p.mrn}</td>
                <td className="td font-bold">{p.full_name}</td>
                <td className="td text-xs" dir="ltr">{p.phone}</td>
                <td className="td text-xs">{t(p.gender)}</td>
                <td className="td tabular-nums">{p.age_years ?? "—"}</td>
                <td className="td text-xs">{p.insurers?.name ?? "نقدي"}</td>
                <td className="td text-xs">{d(p.created_at)}</td>
                <td className="td space-x-3">
                  <Link href={`/patients/${p.id}`} className="text-brand-700 text-xs font-bold">الملف</Link>
                  <button onClick={() => setEdit(p)} className="text-slate-500 text-xs font-bold">تعديل</button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {edit && <PatientModal row={edit} lk={lk} onClose={() => setEdit(null)}
        onDone={() => { setEdit(null); load(); }} error={error} toast={toast} />}
    </>
  );
}

function PatientModal({ row, lk, onClose, onDone, error, toast }: any) {
  const [f, setF] = useState<any>({
    full_name: "", phone: "", alt_phone: "", gender: "", age_years: "", birth_date: "",
    national_id: "", address: "", city: "", blood_type: "", allergies: "",
    chronic_conditions: "", insurer_id: "", insurance_no: "", notes: "", ...row,
  });
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));

  const save = async () => {
    if (!f.full_name?.trim() || !f.phone?.trim()) return error("الاسم والتليفون مطلوبان");
    const payload = {
      full_name: f.full_name.trim(), phone: f.phone.trim(), alt_phone: f.alt_phone || null,
      gender: f.gender || null, age_years: f.age_years ? Number(f.age_years) : null,
      birth_date: f.birth_date || null, national_id: f.national_id || null,
      address: f.address || null, city: f.city || null, blood_type: f.blood_type || null,
      allergies: f.allergies || null, chronic_conditions: f.chronic_conditions || null,
      insurer_id: f.insurer_id || null, insurance_no: f.insurance_no || null, notes: f.notes || null,
    };
    const res = row.id
      ? await supabase.from("patients").update(payload).eq("id", row.id)
      : await supabase.from("patients").insert(payload);
    if (res.error) return error(res.error.message);
    toast("تم الحفظ"); onDone();
  };

  return (
    <Modal open onClose={onClose} title={row.id ? "تعديل ملف مريض" : "ملف مريض جديد"} wide>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="الاسم *"><input className="inp" value={f.full_name} onChange={(e) => set("full_name", e.target.value)} /></Field>
        <Field label="التليفون *"><input className="inp" dir="ltr" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="تليفون بديل"><input className="inp" dir="ltr" value={f.alt_phone ?? ""} onChange={(e) => set("alt_phone", e.target.value)} /></Field>
        <Field label="النوع"><Select value={f.gender ?? ""} onChange={(v) => set("gender", v)}
          options={[{ value: "male", label: "ذكر" }, { value: "female", label: "أنثى" }]} /></Field>
        <Field label="السن"><input className="inp" type="number" min={0} value={f.age_years ?? ""} onChange={(e) => set("age_years", e.target.value)} /></Field>
        <Field label="تاريخ الميلاد"><input className="inp" type="date" value={f.birth_date ?? ""} onChange={(e) => set("birth_date", e.target.value)} /></Field>
        <Field label="الرقم القومي"><input className="inp" dir="ltr" value={f.national_id ?? ""} onChange={(e) => set("national_id", e.target.value)} /></Field>
        <Field label="فصيلة الدم"><input className="inp" value={f.blood_type ?? ""} onChange={(e) => set("blood_type", e.target.value)} placeholder="O+" /></Field>
        <Field label="المدينة"><input className="inp" value={f.city ?? ""} onChange={(e) => set("city", e.target.value)} /></Field>
        <Field label="العنوان"><input className="inp" value={f.address ?? ""} onChange={(e) => set("address", e.target.value)} /></Field>
        <Field label="جهة التأمين"><Select value={f.insurer_id ?? ""} onChange={(v) => set("insurer_id", v)}
          placeholder="نقدي" options={lk.insurerOpts} /></Field>
        <Field label="رقم بوليصة التأمين"><input className="inp" dir="ltr" value={f.insurance_no ?? ""} onChange={(e) => set("insurance_no", e.target.value)} /></Field>
        <Field label="حساسية من أدوية" wide><input className="inp" value={f.allergies ?? ""} onChange={(e) => set("allergies", e.target.value)} /></Field>
        <Field label="أمراض مزمنة" wide><input className="inp" value={f.chronic_conditions ?? ""} onChange={(e) => set("chronic_conditions", e.target.value)} /></Field>
        <Field label="ملاحظات" wide><input className="inp" value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
      </div>
      <button onClick={save} className="btn-primary w-full mt-5">حفظ</button>
    </Modal>
  );
}
