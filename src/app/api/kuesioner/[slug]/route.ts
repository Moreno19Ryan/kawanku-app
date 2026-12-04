import { createHash } from "node:crypto";
import { createAnonClient } from "@/lib/kuesioner/data";
import { MINIMAL_DETIK_PENGISIAN, SLUG_USIA_MANDIRI, validasiJawaban } from "@/lib/kuesioner/usia-mandiri";

/** Event yang punya validator di aplikasi. Event lain ditolak. */
const VALIDATOR: Record<string, typeof validasiJawaban> = {
  [SLUG_USIA_MANDIRI]: validasiJawaban,
};

type Kiriman = { answers?: unknown; durasiDetik?: unknown; kk_tt?: unknown };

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
  const { error } = await supabase.from("event_responses").insert({
    event_slug: slug,
    answers: hasil.answers,
    user_agent_hash: ua ? createHash("sha256").update(`${slug}|${ua}`).digest("hex") : null,
  });

  if (error) {
    // 42501 = ditolak RLS: event ditutup atau sudah penuh.
    if (error.code === "42501") {
      return Response.json({ galat: "Mohon maaf, kuesioner ini sudah ditutup." }, { status: 403 });
    }
    return Response.json({ galat: "Mohon maaf, jawaban belum terkirim. Silakan coba kirim lagi." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
