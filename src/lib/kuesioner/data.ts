import "server-only";
import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Client Supabase peran `anon` TANPA sesi (tidak membaca cookie), untuk
 * event publik. Sengaja bukan client sesi: responden yang kebetulan masih
 * login KawanKu di perangkat yang sama tetap mengirim sebagai anon, dan
 * RLS event_responses hanya mengizinkan insert dari anon. Secret key tidak
 * dipakai sama sekali.
 */
export function createAnonClient() {
  const env = getSupabaseEnv();
  if (!env) return null;
  return createClient(env.url, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export type EventPublik = { slug: string; title: string; is_open: boolean };

/**
 * Info publik satu event (judul & status buka). Null bila tidak ada atau
 * database tidak terjangkau (fail-closed: kuesioner dianggap tutup).
 * Dibaca saat request (bukan prerender), jadi pemanggil harus di dalam
 * <Suspense>.
 */
export async function getEventPublik(slug: string): Promise<EventPublik | null> {
  await connection();
  const supabase = createAnonClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("events")
    .select("slug, title, is_open")
    .eq("slug", slug)
    .maybeSingle<EventPublik>();
  if (error) return null;
  return data;
}
