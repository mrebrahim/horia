"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;

/**
 * العميل يُنشأ عند أول استخدام فعلي، لا عند تحميل الملف.
 * كده البناء (next build) ما يعتمدش على متغيرات البيئة، والخطأ — لو المتغيرات
 * ناقصة — يظهر كرسالة واضحة في المتصفح بدل ما يفشّل البناء كله.
 */
function getClient(): SupabaseClient {
  if (!client) {
    if (!isConfigured) {
      throw new Error(
        "متغيرات البيئة ناقصة: NEXT_PUBLIC_SUPABASE_URL و NEXT_PUBLIC_SUPABASE_ANON_KEY"
      );
    }
    client = createClient(url!, key!, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }
  return client;
}

export const supabase = new Proxy({} as SupabaseClient, {
  get: (_t, prop) => {
    const c = getClient() as any;
    const v = c[prop];
    return typeof v === "function" ? v.bind(c) : v;
  },
});
