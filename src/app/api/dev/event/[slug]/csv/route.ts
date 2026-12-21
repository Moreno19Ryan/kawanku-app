import { getAdminSaatIni, punyaIzin } from "@/lib/auth/admin";
import { getRekapEvent } from "@/lib/kuesioner/dev";
import { cariGanda, idGanda, kunciPasangan } from "@/lib/kuesioner/ganda";
import { responsKeCsv } from "@/lib/kuesioner/rekap";
import { pendataanKeCsv } from "@/lib/pendataan/rekap";
import { SLUG_USIA_NIKAH } from "@/lib/pendataan/usia-nikah";

/**
 * Ekspor semua jawaban event (CSV, titik koma + BOM untuk Excel). Hanya
 * pengembang; RLS event_responses juga hanya mengizinkan sistem.kelola.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/dev/event/[slug]/csv">) {
  const admin = await getAdminSaatIni();
  if (!admin || !punyaIzin(admin, "sistem.kelola")) {
    return Response.json({ galat: "Tidak berhak" }, { status: 403 });
  }
  const { slug } = await ctx.params;
  const rekap = await getRekapEvent(slug);
  if (!rekap) return Response.json({ galat: "Event tidak ditemukan" }, { status: 404 });
  if ("galat" in rekap) return Response.json(rekap, { status: 500 });

  const tanggal = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
  const csv =
    slug === SLUG_USIA_NIKAH
      ? pendataanKeCsv(rekap.baris, `${rekap.event.title} · RAHASIA · diekspor ${tanggal}`)
      : responsKeCsv(
          rekap.baris,
          `${rekap.event.title} · diekspor ${tanggal}`,
          idGanda(cariGanda(rekap.baris, new Set(rekap.bukanGanda.map((t) => kunciPasangan(t.respons_a, t.respons_b))))),
        );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${rekap.event.slug}-${tanggal}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
