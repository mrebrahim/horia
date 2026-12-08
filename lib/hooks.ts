"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

export type Opt = { value: string; label: string };

export function useLookups() {
  const [departments, setDepartments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [insurers, setInsurers] = useState<any[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const [a, b, c, e] = await Promise.all([
        supabase.from("departments").select("*").eq("is_active", true).order("name"),
        supabase.from("doctors").select("*").eq("is_active", true).order("full_name"),
        supabase.from("services").select("*").eq("is_active", true).order("name"),
        supabase.from("insurers").select("*").eq("is_active", true).order("name"),
      ]);
      setDepartments(a.data ?? []); setDoctors(b.data ?? []);
      setServices(c.data ?? []); setInsurers(e.data ?? []);
      setReady(true);
    })();
  }, []);

  const opts = (rows: any[], label = "name"): Opt[] =>
    rows.map((r) => ({ value: r.id, label: r[label] }));

  return {
    departments, doctors, services, insurers, ready,
    deptOpts: opts(departments),
    doctorOpts: opts(doctors, "full_name"),
    serviceOpts: services.map((s) => ({ value: s.id, label: `${s.name} — ${s.price}` })),
    insurerOpts: opts(insurers),
  };
}

export function useProfile() {
  const [profile, setProfile] = useState<any>(null);
  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { data } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
      setProfile(data);
    })();
  }, []);
  return profile;
}

/** جدول بسيط مع إعادة تحميل */
export function useQuery<T = any>(fn: () => Promise<{ data: any; error: any }>, deps: any[] = []) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    const { data, error } = await fn();
    setError(error?.message ?? null);
    setData((data as T[]) ?? []);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { reload(); }, [reload]);
  return { data, loading, error, reload, setData };
}
