"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Spinner } from "@/components/ui";
import { t } from "@/lib/format";
import { ConfigGate } from "@/components/config-gate";

type Profile = { id: string; full_name: string | null; role: string; doctor_id: string | null };

const NAV = [
  { href: "/dashboard",    label: "لوحة الإدارة",   icon: "📊", roles: "*" },
  { href: "/reception",    label: "الاستقبال",      icon: "🧾", roles: "admin,manager,reception" },
  { href: "/queue",        label: "طابور الانتظار", icon: "⏳", roles: "*" },
  { href: "/patients",     label: "المرضى",         icon: "👤", roles: "*" },
  { href: "/appointments", label: "الحجوزات",       icon: "📅", roles: "*" },
  { href: "/visits",       label: "الزيارات والفواتير", icon: "💳", roles: "*" },
  { href: "/orders",       label: "تحاليل وأشعة",   icon: "🧪", roles: "*" },
  { href: "/operations",   label: "العمليات",       icon: "⚕️", roles: "*" },
  { href: "/doctors",      label: "الأطباء والنسب", icon: "🩺", roles: "admin,manager,accountant" },
  { href: "/staff",        label: "الموظفون",       icon: "👷", roles: "admin,manager,accountant,reception" },
  { href: "/services",     label: "الخدمات والأسعار", icon: "🏷️", roles: "admin,manager,accountant" },
  { href: "/finance",      label: "الإيرادات والمصروفات", icon: "💰", roles: "admin,manager,accountant" },
  { href: "/payroll",      label: "المرتبات والنسب", icon: "🧮", roles: "admin,manager,accountant" },
  { href: "/analytics",    label: "التحليل الشامل", icon: "📈", roles: "admin,manager,accountant" },
  { href: "/settings",     label: "الإعدادات",      icon: "⚙️", roles: "admin,manager" },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <ConfigGate><Shell>{children}</Shell></ConfigGate>;
}

function Shell({ children }: { children: React.ReactNode }) {
  const r = useRouter();
  const path = usePathname();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "anon">("loading");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!alive) return;
      if (!session) { setState("anon"); r.replace("/login"); return; }
      const { data } = await supabase.from("profiles").select("id, full_name, role, doctor_id")
        .eq("id", session.user.id).maybeSingle();
      if (!alive) return;
      setProfile((data as Profile) ?? { id: session.user.id, full_name: session.user.email ?? "", role: "viewer", doctor_id: null });
      setState("ready");
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { if (!s) r.replace("/login"); });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [r]);

  useEffect(() => setOpen(false), [path]);

  if (state !== "ready") return <main className="min-h-screen grid place-items-center"><Spinner /></main>;

  const role = profile?.role ?? "viewer";
  const items = NAV.filter((n) => n.roles === "*" || n.roles.split(",").includes(role));

  const signOut = async () => { await supabase.auth.signOut(); r.replace("/login"); };

  return (
    <div className="min-h-screen lg:flex">
      <button onClick={() => setOpen(!open)}
        className="no-print lg:hidden fixed top-3 right-3 z-50 btn-ghost !bg-white shadow">☰</button>

      <aside className={`no-print fixed lg:sticky top-0 right-0 z-40 h-screen w-72 shrink-0 bg-white border-l border-slate-200
        overflow-y-auto transition-transform ${open ? "translate-x-0" : "translate-x-full lg:translate-x-0"}`}>
        <div className="p-5 border-b border-slate-100">
          <Link href="/dashboard" className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-brand-600 text-white grid place-items-center text-lg">🏥</span>
            <span>
              <span className="block font-extrabold leading-tight">مستشفى حورية</span>
              <span className="block text-xs text-slate-500">نظام الإدارة</span>
            </span>
          </Link>
        </div>

        <nav className="p-3 space-y-1">
          {items.map((n) => {
            const active = path === n.href || path.startsWith(n.href + "/");
            return (
              <Link key={n.href} href={n.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-50"}`}>
                <span className="text-base">{n.icon}</span>{n.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 mt-2 border-t border-slate-100">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-sm font-bold truncate">{profile?.full_name || "مستخدم"}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              {role === "admin" ? "مدير النظام" : t(role)}
            </p>
            <button onClick={signOut} className="btn-ghost w-full mt-3 !py-1.5 text-xs">خروج</button>
          </div>
          <Link href="/" className="block text-center text-xs text-slate-400 mt-3 hover:text-brand-700">
            اللوحة العامة ↗
          </Link>
        </div>
      </aside>

      {open && <div className="lg:hidden fixed inset-0 z-30 bg-slate-900/30" onClick={() => setOpen(false)} />}

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
