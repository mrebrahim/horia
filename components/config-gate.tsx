"use client";
import { isConfigured } from "@/lib/supabase";

/** يظهر لما متغيرات البيئة ناقصة، بدل شاشة بيضاء أو خطأ غامض. */
export function ConfigGate({ children }: { children: React.ReactNode }) {
  if (isConfigured) return <>{children}</>;
  return (
    <main className="min-h-screen grid place-items-center p-6 bg-slate-50">
      <div className="card max-w-xl p-8">
        <h1 className="text-xl font-extrabold mb-3">⚙️ النظام محتاج إعداد</h1>
        <p className="text-sm text-slate-600 mb-4">
          متغيرات البيئة مش مضبوطة، فالنظام مش قادر يوصل لقاعدة البيانات. أضِف المتغيرين دول
          وأعِد النشر:
        </p>
        <pre dir="ltr" className="rounded-xl bg-slate-900 text-slate-100 p-4 text-xs overflow-x-auto">
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-key
        </pre>
        <p className="text-xs text-slate-500 mt-4">
          على Vercel: <b>Settings → Environment Variables</b>، واختر
          Production و Preview و Development، وبعدين <b>Redeploy</b>.
          <br />
          محليًا: حُطّهم في ملف <code dir="ltr">.env.local</code> في جذر المشروع.
        </p>
      </div>
    </main>
  );
}
