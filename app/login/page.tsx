"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Alert } from "@/components/ui";
import { ConfigGate } from "@/components/config-gate";

export default function LoginPage() {
  return <ConfigGate><Login /></ConfigGate>;
}

function Login() {
  const r = useRouter();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (error) setErr("بيانات الدخول غير صحيحة. راجع البريد وكلمة المرور.");
    else r.push("/dashboard");
  };

  return (
    <main className="min-h-screen grid place-items-center p-5 bg-gradient-to-br from-brand-50 via-slate-50 to-white">
      <div className="card w-full max-w-md p-8">
        <div className="text-center mb-7">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-brand-600 text-white grid place-items-center text-2xl mb-4">🏥</div>
          <h1 className="text-2xl font-extrabold">مستشفى حورية</h1>
          <p className="text-sm text-slate-500 mt-1">دخول العاملين إلى نظام الإدارة</p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="lbl">البريد الإلكتروني</label>
            <input className="inp" type="email" dir="ltr" required value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="name@hospital.com" />
          </div>
          <div>
            <label className="lbl">كلمة المرور</label>
            <input className="inp" type="password" dir="ltr" required value={pw}
              onChange={(e) => setPw(e.target.value)} placeholder="••••••••" />
          </div>
          {err && <Alert>{err}</Alert>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? "جاري الدخول…" : "دخول"}</button>
        </form>

        <p className="text-center text-xs text-slate-500 mt-6">
          <Link href="/" className="font-semibold text-brand-700 hover:underline">← رجوع إلى اللوحة العامة</Link>
        </p>
      </div>
    </main>
  );
}
