import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { BarisRespons } from "./rekap";

export type EventDev = { id: string; slug: string; title: string; is_open: boolean; max_responses: number; created_at: string };

const PER_HALAMAN = 1000;

/**
 * Event + semua jawabannya untuk pengembang. Dibaca dengan sesi pengguna:
 * RLS hanya mengizinkan pemegang sistem.kelola (dan aal2 bila ber-MFA).
 * Null bila event tidak ada; `galat` bila database menolak/galat.
 */
export async function getRekapEvent(
  slug: string,
): Promise<{ event: EventDev; baris: BarisRespons[] } | { galat: string } | null> {
  const supabase = await createClient();
  const { data: event, error } = await supabase
    .from("events")
    .select("id, slug, title, is_open, max_responses, created_at")
    .eq("slug", slug)
    .maybeSingle<EventDev>();
  if (error) return { galat: "Mohon maaf, data event belum bisa dimuat." };
  if (!event) return null;

  const baris: BarisRespons[] = [];
  for (let dari = 0; dari < event.max_responses; dari += PER_HALAMAN) {
    const { data, error: e } = await supabase
      .from("event_responses")
      .select("id, answers, created_at, user_agent_hash")
      .eq("event_slug", slug)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(dari, dari + PER_HALAMAN - 1)
      .returns<BarisRespons[]>();
    if (e) return { galat: "Mohon maaf, jawaban belum bisa dimuat." };
    baris.push(...(data ?? []));
    if (!data || data.length < PER_HALAMAN) break;
  }
  return { event, baris };
}

/** Semua event (untuk daftar di Panel pengembang). */
export async function getDaftarEvent(): Promise<EventDev[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select("id, slug, title, is_open, max_responses, created_at")
    .order("created_at", { ascending: false })
    .returns<EventDev[]>();
  return data ?? [];
}
