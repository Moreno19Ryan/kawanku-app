import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { BarisRespons } from "./rekap";

export type EventDev = { id: string; slug: string; title: string; is_open: boolean; max_responses: number; created_at: string };

const PER_HALAMAN = 1000;

/** Isian asli yang sudah digabungkan ke isian lain (arsip, tidak dihitung di laporan). */
export type BarisArsip = BarisRespons & { digabung_ke: string };

/** Pasangan isian yang sudah ditandai pengembang "bukan orang yang sama". */
export type BukanGanda = { id: string; respons_a: string; respons_b: string; created_at: string };

/**
 * Event + semua jawabannya untuk pengembang. Dibaca dengan sesi pengguna:
 * RLS hanya mengizinkan pemegang sistem.kelola (dan aal2 bila ber-MFA).
 * `baris` = isian aktif (dihitung di laporan); `arsip` = isian asli yang
 * sudah digabungkan (migrasi 20261214120000_gabung_tanpa_hapus);
 * `bukanGanda` = pasangan yang ditandai bukan orang yang sama (migrasi
 * 20261214150000_bukan_ganda; kosong bila tabelnya belum ada).
 * Null bila event tidak ada; `galat` bila database menolak/galat.
 */
export async function getRekapEvent(
  slug: string,
): Promise<{ event: EventDev; baris: BarisRespons[]; arsip: BarisArsip[]; bukanGanda: BukanGanda[] } | { galat: string } | null> {
  const supabase = await createClient();
  const { data: event, error } = await supabase
    .from("events")
    .select("id, slug, title, is_open, max_responses, created_at")
    .eq("slug", slug)
    .maybeSingle<EventDev>();
  if (error) return { galat: "Mohon maaf, data event belum bisa dimuat." };
  if (!event) return null;

  type Mentah = BarisRespons & { digabung_ke?: string | null };
  const ambil = async (kolom: string) => {
    const hasil: Mentah[] = [];
    for (let dari = 0; dari < event.max_responses; dari += PER_HALAMAN) {
      const { data, error: e } = await supabase
        .from("event_responses")
        .select(kolom)
        .eq("event_slug", slug)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(dari, dari + PER_HALAMAN - 1)
        .returns<Mentah[]>();
      if (e) return { kode: e.code };
      hasil.push(...(data ?? []));
      if (!data || data.length < PER_HALAMAN) break;
    }
    return { hasil };
  };

  let r = await ambil("id, answers, created_at, user_agent_hash, answers_asli, digabung_ke");
  // 42703 = kolom arsip belum ada (migrasi belum diterapkan): baca seperti dulu.
  if ("kode" in r && r.kode === "42703") r = await ambil("id, answers, created_at, user_agent_hash");
  if ("kode" in r) return { galat: "Mohon maaf, jawaban belum bisa dimuat." };

  const baris: BarisRespons[] = [];
  const arsip: BarisArsip[] = [];
  for (const { digabung_ke, ...b } of r.hasil) {
    if (digabung_ke) arsip.push({ ...b, digabung_ke });
    else baris.push(b);
  }
  // RLS & FK: hanya pengembang, dan hanya pasangan yang isiannya masih ada.
  const id = new Set([...baris, ...arsip].map((b) => b.id));
  const { data: tanda } = await supabase
    .from("event_bukan_ganda")
    .select("id, respons_a, respons_b, created_at")
    .order("created_at", { ascending: false })
    .returns<BukanGanda[]>();
  const bukanGanda = (tanda ?? []).filter((t) => id.has(t.respons_a) && id.has(t.respons_b));
  return { event, baris, arsip, bukanGanda };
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
