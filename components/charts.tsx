"use client";
import React from "react";

const PALETTE = ["#3182f6", "#10b981", "#f59e0b", "#8b5cf6", "#06b6d4", "#ef4444", "#64748b", "#ec4899"];

export function BarChart({ data, height = 220, format = (n: number) => String(n) }:
  { data: { label: string; value: number }[]; height?: number; format?: (n: number) => string }) {
  if (!data.length) return <Empty />;
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="space-y-2.5" style={{ minHeight: height / 2 }}>
      {data.map((d, i) => (
        <div key={i} className="group">
          <div className="flex items-baseline justify-between gap-3 mb-1">
            <span className="text-xs font-semibold text-slate-700 truncate">{d.label}</span>
            <span className="text-xs font-bold tabular-nums text-slate-900">{format(d.value)}</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full rounded-full transition-all"
              style={{ width: `${Math.max((d.value / max) * 100, 1.5)}%`, background: PALETTE[i % PALETTE.length] }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LineChart({ data, height = 200, color = "#3182f6", format = (n: number) => String(n) }:
  { data: { label: string; value: number }[]; height?: number; color?: string; format?: (n: number) => string }) {
  if (data.length < 2) return <Empty />;
  const W = 600, H = height, P = 28;
  const max = Math.max(...data.map((d) => d.value), 1);
  const x = (i: number) => P + (i * (W - P * 2)) / (data.length - 1);
  const y = (v: number) => H - P - (v / max) * (H - P * 2);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.value)}`).join(" ");
  const area = `${line} L${x(data.length - 1)},${H - P} L${x(0)},${H - P} Z`;
  const id = React.useId();
  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} preserveAspectRatio="none">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.25" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={P} x2={W - P} y1={P + f * (H - P * 2)} y2={P + f * (H - P * 2)}
            stroke="#e2e8f0" strokeWidth="1" />
        ))}
        <path d={area} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {data.map((d, i) => <circle key={i} cx={x(i)} cy={y(d.value)} r="3" fill="#fff" stroke={color} strokeWidth="2" />)}
      </svg>
      <div className="flex justify-between text-[10px] text-slate-400 px-1">
        <span>{data[0].label}</span>
        <span className="font-semibold text-slate-600">الأعلى: {format(max)}</span>
        <span>{data[data.length - 1].label}</span>
      </div>
    </div>
  );
}

export function Donut({ data, size = 170, format = (n: number) => String(n) }:
  { data: { label: string; value: number }[]; size?: number; format?: (n: number) => string }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <Empty />;
  const r = size / 2 - 14, C = 2 * Math.PI * r;
  let off = 0;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {data.map((d, i) => {
            const len = (d.value / total) * C;
            const el = (
              <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none"
                stroke={PALETTE[i % PALETTE.length]} strokeWidth="18"
                strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} />
            );
            off += len;
            return el;
          })}
        </g>
        <text x="50%" y="48%" textAnchor="middle" className="fill-slate-900"
          style={{ fontSize: 18, fontWeight: 800 }}>{format(total)}</text>
        <text x="50%" y="60%" textAnchor="middle" className="fill-slate-400" style={{ fontSize: 10 }}>الإجمالي</text>
      </svg>
      <ul className="space-y-1.5 text-xs flex-1 min-w-[140px]">
        {data.map((d, i) => (
          <li key={i} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 truncate">
              <i className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} />
              <span className="text-slate-700 truncate">{d.label}</span>
            </span>
            <span className="font-bold tabular-nums text-slate-900">{format(d.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Empty() {
  return <p className="py-10 text-center text-sm text-slate-400">لا توجد بيانات كافية للعرض</p>;
}
