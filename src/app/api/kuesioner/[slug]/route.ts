import { createHash } from "node:crypto";
import { createAnonClient } from "@/lib/kuesioner/data";
import { MINIMAL_DETIK_PENGISIAN, SLUG_USIA_MANDIRI, validasiJawaban } from "@/lib/kuesioner/usia-mandiri";
import { SLUG_USIA_NIKAH, validasiUsiaNikah } from "@/lib/pendataan/usia-nikah";

/** Event yang punya validator di aplikasi. Event lain ditolak. */
const VALIDATOR: Record<string, typeof validasiJawaban> = {
  [SLUG_USIA_MANDIRI]: validasiJawaban,
  [SLUG_USIA_NIKAH]: validasiUsiaNikah,
};

type Kiriman = { answers?: unknown; durasiDetik?: unknown; kirimId?: unknown; kk_tt?: unknown };

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Kirim jawaban kuesioner event publik (tanpa login). Disimpan dengan
 * client anon tanpa sesi; database (RLS) menolak bila event tertutup.
 *
 * Anti-spam ringan (bukan pengaman keras):
 *   - honeypot `kk_tt` (field tersembunyi yang tidak diisi manusia):
 *     dijawab "berhasil" tanpa disimpan, supaya tidak memberi petunjuk;
 *   - durasi pengisian minimal, dihitung di perangkat (bukan jam server,
 *     karena jam HP bisa selisih): terlalu cepat → diminta periksa ulang,
 *     jawaban di perangkat tidak hilang.
 *
 * Kiriman ulang: perangkat mengirim `kirimId` (sekali per isian). Bila
 * jawaban sudah tersimpan tetapi balasan tidak sampai (sinyal lemah) lalu
 * responden menekan kirim lagi, database menolak kode yang sama (unique
 * index) dan dijawab "berhasil", jadi tidak tercatat dua kali.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/kuesioner/[slug]">) {
  const { slug } = await ctx.params;
  const validasi = VALIDATOR[slug];
  if (!validasi) return Response.json({ galat: "Kuesioner tidak ditemukan." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as Kiriman | null;
  if (!body) return Response.json({ galat: "Mohon maaf, data tidak terbaca. Silakan coba kirim lagi." }, { status: 400 });

  if (typeof body.kk_tt === "string" && body.kk_tt.trim() !== "") return Response.json({ ok: true });
  const detik = typeof body.durasiDetik === "number" ? body.durasiDetik : NaN;
  if (!Number.isFinite(detik) || detik < MINIMAL_DETIK_PENGISIAN) {
    return Response.json(
      { galat: "Mohon maaf, pengisian terlalu cepat. Silakan periksa kembali jawabanmu, lalu kirim lagi." },
      { status: 400 },
    );
  }

  const hasil = validasi(body.answers);
  if (!hasil.ok) return Response.json({ galat: hasil.galat }, { status: 400 });

  const supabase = createAnonClient();
  if (!supabase) return Response.json({ galat: "Mohon maaf, layanan sedang tidak tersedia." }, { status: 503 });

  const ua = request.headers.get("user-agent") ?? "";
  const kirimId = typeof body.kirimId === "string" && POLA_UUID.test(body.kirimId) ? body.kirimId.toLowerCase() : null;
  const baris: { event_slug: string; answers: unknown; user_agent_hash: string | null; kirim_id?: string } = {
    event_slug: slug,
    answers: hasil.answers,
    user_agent_hash: ua ? createHash("sha256").update(`${slug}|${ua}`).digest("hex") : null,
  };
  let { error } = await supabase.from("event_responses").insert(kirimId ? { ...baris, kirim_id: kirimId } : baris);
  // PGRST204 = kolom kirim_id belum ada (migrasi belum diterapkan): simpan tanpa kode.
  if (error?.code === "PGRST204" && kirimId) ({ error } = await supabase.from("event_responses").insert(baris));

  if (error) {
    // 23505 = kode kiriman ini sudah tersimpan sebelumnya: anggap terkirim.
    if (error.code === "23505") return Response.json({ ok: true });
    // 42501 = ditolak RLS: event ditutup atau sudah penuh.
    if (error.code === "42501") {
      return Response.json({ galat: "Mohon maaf, kuesioner ini sudah ditutup." }, { status: 403 });
    }
    return Response.json({ galat: "Mohon maaf, jawaban belum terkirim. Silakan coba kirim lagi." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
