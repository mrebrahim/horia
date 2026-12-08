"use client";
import React, { useEffect, useState } from "react";

export function Card({ title, action, children, className = "" }:
  { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between mb-4 gap-3">
          {title && <h2 className="text-base font-bold text-slate-800">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

const TONES: Record<string, string> = {
  brand: "bg-brand-50 text-brand-700",
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  rose:  "bg-rose-50 text-rose-700",
  violet:"bg-violet-50 text-violet-700",
  slate: "bg-slate-100 text-slate-700",
  cyan:  "bg-cyan-50 text-cyan-700",
};

export function Stat({ label, value, hint, tone = "brand", icon }:
  { label: string; value: React.ReactNode; hint?: string; tone?: keyof typeof TONES | string; icon?: string }) {
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        {icon && <span className={`chip ${TONES[tone] ?? TONES.brand} text-sm`}>{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Badge({ children, tone = "slate" }: { children: React.ReactNode; tone?: string }) {
  return <span className={`chip ${TONES[tone] ?? TONES.slate}`}>{children}</span>;
}

export const STATUS_TONE: Record<string, string> = {
  waiting: "amber", in_progress: "brand", completed: "green", cancelled: "rose",
  booked: "slate", confirmed: "brand", arrived: "amber", no_show: "rose",
  ordered: "slate", sample_collected: "amber", scheduled: "slate", postponed: "amber",
  draft: "slate", approved: "brand", paid: "green",
};

export function Table({ head, children, empty = "لا توجد بيانات" }:
  { head: string[]; children: React.ReactNode; empty?: string }) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <div className="overflow-x-auto -mx-5 px-5">
      <table className="w-full min-w-full border-collapse">
        <thead>
          <tr className="border-b border-slate-200">{head.map((h, i) => <th key={i} className="th">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length ? rows : (
            <tr><td className="td text-center text-slate-400 py-10" colSpan={head.length}>{empty}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }:
  { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-10">
      <div className={`card w-full ${wide ? "max-w-4xl" : "max-w-xl"} p-6`} onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} className="btn-ghost !px-3 !py-1">✕</button>
        </header>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <div className={wide ? "sm:col-span-2" : ""}><label className="lbl">{label}</label>{children}</div>;
}

export function Select({ value, onChange, options, placeholder = "— اختر —", className = "inp" }:
  { value: string; onChange: (v: string) => void; options: { value: string; label: string }[];
    placeholder?: string; className?: string }) {
  return (
    <select className={className} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Spinner({ label = "جاري التحميل…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-slate-500 text-sm">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
      {label}
    </div>
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "ok" | "info"; children: React.ReactNode }) {
  const c = kind === "error" ? "bg-rose-50 text-rose-800 border-rose-200"
    : kind === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200"
    : "bg-brand-50 text-brand-800 border-brand-200";
  return <div className={`rounded-xl border px-4 py-3 text-sm ${c}`}>{children}</div>;
}

export function useToast() {
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "error" } | null>(null);
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(null), 4000); return () => clearTimeout(t); } }, [msg]);
  const node = msg ? (
    <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2">
      <div className={`rounded-xl px-5 py-3 text-sm font-semibold shadow-lg ${
        msg.kind === "ok" ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"}`}>{msg.text}</div>
    </div>
  ) : null;
  return {
    toast: (text: string) => setMsg({ text, kind: "ok" }),
    error: (text: string) => setMsg({ text, kind: "error" }),
    node,
  };
}
