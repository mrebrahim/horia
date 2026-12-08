"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useLookups } from "@/lib/hooks";
import { Card, Table, Badge, Modal, Field, Select, useToast, Spinner } from "@/components/ui";
import { EGP, pct, t, num } from "@/lib/format";

const CATS = ["consultation", "followup", "procedure", "operation", "radiology", "lab", "nursing", "other"];

export default function Services() {
  const lk = useLookups();
  const { toast, error, node } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [cat, setCat] = useState("");
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<any | null>(null);
  const [defaultPct, setDefaultPct] = useState(50);

  const load = async () => {
    supabase.from("settings").select("default_doctor_percent").maybeSingle()
      .then(({ data }) => data && setDefaultPct(Number(data.default_doctor_percent)));
    const { data } = await supabase.from("services").select("*, departments(name)").order("category").order("name");
    setRows(data ?? []); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const list = cat ? rows.filter((r) => r.category === cat) : rows;

  if (loading) return <Spinner />;

  return (
    <>
      {node}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">الخدمات والأسعار</h1>
          <p className="text-sm text-slate-500 mt-1">
            كل خدمة بسعرها ونسبة الطبيب عليها — دي الأساس اللي بتُحسب عليه نسب آخر الشهر
          </p>
        </div>
        <button onClick={() => setEdit({})} className="btn-primary">+ إضافة خدمة</button>
      </div>

      <Card action={
        <div className="w-48">
          <Select value={cat} onChange={setCat} placeholder="كل التصنيفات"
            options={CATS.map((c) => ({ value: c, label: t(c) }))} />
        </div>
      }>
        <Table head={["الخدمة", "التصنيف", "القسم", "السعر", "التكلفة", "نسبة الطبيب", "هامش تقديري", ""]}>
          {list.map((r) => {
            const docShare = r.doctor_share_type === "percent"
              ? Number(r.price) * Number(r.doctor_share_percent) / 100
              : r.doctor_share_type === "fixed" ? Number(r.doctor_share_fixed)
              : r.doctor_share_type === "inherit"
                ? Number(r.price) * defaultPct / 100
                : 0;
            const margin = Number(r.price) - docShare - Number(r.cost);
            return (
              <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
                <td className="td font-bold">{r.name}</td>
                <td className="td"><Badge tone="slate">{t(r.category)}</Badge></td>
                <td className="td text-xs">{r.departments?.name ?? "—"}</td>
                <td className="td tabular-nums font-semibold">{EGP(r.price)}</td>
                <td className="td tabular-nums text-slate-500">{EGP(r.cost)}</td>
                <td className="td tabular-nums">
                  {r.doctor_share_type === "percent" ? pct(r.doctor_share_percent)
                    : r.doctor_share_type === "fixed" ? EGP(r.doctor_share_fixed)
                    : r.doctor_share_type === "none"
                      ? <span className="text-slate-400">بدون نسبة</span>
                      : <span className="text-slate-400">نسبة الطبيب الافتراضية</span>}
                </td>
                <td className={`td tabular-nums font-semibold ${margin >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{EGP(margin)}</td>
                <td className="td space-x-2">
                  <button onClick={() => setEdit(r)} className="text-brand-700 text-xs font-bold">تعديل</button>
                  <button className="text-slate-500 text-xs font-bold" onClick={async () => {
                    await supabase.from("services").update({ is_active: !r.is_active }).eq("id", r.id); load();
                  }}>{r.is_active ? "إيقاف" : "تنشيط"}</button>
                </td>
              </tr>
            );
          })}
        </Table>
      </Card>

      {edit && <ServiceModal row={edit} lk={lk} onClose={() => setEdit(null)}
        onDone={() => { setEdit(null); load(); }} error={error} toast={toast} />}
    </>
  );
}

function ServiceModal({ row, lk, onClose, onDone, error, toast }: any) {
  const [f, setF] = useState<any>({
    name: "", category: "consultation", department_id: "", price: "0", cost: "0",
    doctor_share_type: "inherit", doctor_share_percent: "0", doctor_share_fixed: "0", code: "", ...row,
  });
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));

  const save = async () => {
    if (!f.name?.trim()) return error("اسم الخدمة مطلوب");
    const payload = {
      name: f.name.trim(), category: f.category, department_id: f.department_id || null,
      code: f.code || null, price: Number(f.price) || 0, cost: Number(f.cost) || 0,
      doctor_share_type: f.doctor_share_type,
      doctor_share_percent: Number(f.doctor_share_percent) || 0,
      doctor_share_fixed: Number(f.doctor_share_fixed) || 0,
    };
    const res = row.id
      ? await supabase.from("services").update(payload).eq("id", row.id)
      : await supabase.from("services").insert(payload);
    if (res.error) return error(res.error.message);
    toast("تم الحفظ"); onDone();
  };

  return (
    <Modal open onClose={onClose} title={row.id ? "تعديل خدمة" : "إضافة خدمة"}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="اسم الخدمة *" wide><input className="inp" value={f.name} onChange={(e) => set("name", e.target.value)}
          placeholder="كشف باطنة / أشعة صدر / صورة دم كاملة" /></Field>
        <Field label="التصنيف"><Select value={f.category} onChange={(v) => set("category", v)} placeholder=""
          options={CATS.map((c) => ({ value: c, label: t(c) }))} /></Field>
        <Field label="القسم"><Select value={f.department_id ?? ""} onChange={(v) => set("department_id", v)} options={lk.deptOpts} /></Field>
        <Field label="السعر"><input className="inp" type="number" min={0} value={f.price}
          onChange={(e) => set("price", e.target.value)} /></Field>
        <Field label="التكلفة التقديرية"><input className="inp" type="number" min={0} value={f.cost}
          onChange={(e) => set("cost", e.target.value)} placeholder="مستهلكات / أفلام" /></Field>

        <div className="sm:col-span-2 rounded-xl bg-brand-50/60 border border-brand-100 p-4 grid sm:grid-cols-2 gap-4">
          <Field label="نسبة الطبيب على الخدمة">
            <Select value={f.doctor_share_type} onChange={(v) => set("doctor_share_type", v)} placeholder=""
              options={[
                { value: "inherit", label: "ورّث نسبة الطبيب الافتراضية" },
                { value: "percent", label: "نسبة مئوية خاصة بالخدمة" },
                { value: "fixed", label: "مبلغ ثابت للطبيب" },
                { value: "none", label: "بدون نسبة لأي طبيب (إيراد مستشفى)" },
              ]} /></Field>
          {f.doctor_share_type === "percent" && (
            <Field label="النسبة %"><input className="inp" type="number" min={0} max={100}
              value={f.doctor_share_percent} onChange={(e) => set("doctor_share_percent", e.target.value)} /></Field>
          )}
          {f.doctor_share_type === "fixed" && (
            <Field label="المبلغ للطبيب"><input className="inp" type="number" min={0}
              value={f.doctor_share_fixed} onChange={(e) => set("doctor_share_fixed", e.target.value)} /></Field>
          )}
        </div>
        <Field label="كود الخدمة"><input className="inp" dir="ltr" value={f.code ?? ""} onChange={(e) => set("code", e.target.value)} /></Field>
      </div>
      <button onClick={save} className="btn-primary w-full mt-5">حفظ</button>
    </Modal>
  );
}
