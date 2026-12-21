import { type NextRequest } from "next/server";
import { bukaPeramban } from "@/lib/pdf/peramban";
import { alamatSitus } from "@/lib/situs";

/**
 * GET /api/pdf?jalur=/cetak/kuesioner/...  → unduh dokumen cetak sebagai PDF.
 *
 * Halaman cetak yang sama dibuka oleh peramban tanpa layar di server dengan
 * cookie sesi pemohon, lalu dicetak ke PDF (tata letak & orientasi mengikuti
 * `@page` halaman itu, mis. A4 mendatar). Hak akses tetap dijaga halamannya
 * sendiri: bila halaman mengalihkan (bukan pengembang, sesi habis), PDF
 * ditolak. Hanya jalur cetak yang terdaftar yang boleh dibuka.
 */
export const maxDuration = 300;

const JALUR_BOLEH = [/^\/cetak\/kuesioner\/[a-z0-9-]+$/, /^\/cetak\/rekap$/, /^\/cetak\/laporan$/, /^\/cetak\/pendataan\/[a-z0-9-]+$/];

/** Asal yang boleh dibuka peramban server (cegah SSRF lewat header Host). */
function asalAman(req: NextRequest): string | null {
  const asal = req.nextUrl.origin;
  const host = req.nextUrl.hostname;
  const produksi = new URL(alamatSitus()).hostname;
  if (host === produksi || host === "localhost" || host === "127.0.0.1" || host.endsWith(".vercel.app")) return asal;
  return null;
}

const galat = (status: number, pesan: string) => new Response(pesan, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function GET(req: NextRequest) {
  const jalur = req.nextUrl.searchParams.get("jalur") ?? "";
  const tanya = req.nextUrl.searchParams.get("tanya") ?? "";
  if (!JALUR_BOLEH.some((r) => r.test(jalur))) return galat(400, "Mohon maaf, dokumen ini tidak bisa diunduh sebagai PDF.");
  const asal = asalAman(req);
  if (!asal) return galat(400, "Mohon maaf, alamat situs tidak dikenali.");

  const tujuan = new URL(jalur, asal);
  tujuan.search = new URLSearchParams(tanya).toString();
  const cookie = req.headers.get("cookie") ?? "";

  const peramban = await bukaPeramban();
  try {
    const halaman = await peramban.newPage();
    if (cookie) {
      await peramban.setCookie(
        ...cookie
          .split(/;\s*/)
          .map((c) => {
            const i = c.indexOf("=");
            return i > 0 ? { name: c.slice(0, i), value: c.slice(i + 1), domain: tujuan.hostname, path: "/" } : null;
          })
          .filter((c): c is NonNullable<typeof c> => c !== null),
      );
    }
    const res = await halaman.goto(tujuan.toString(), { waitUntil: "networkidle0", timeout: 120_000 });
    // Dialihkan (login, MFA, tidak berizin) = bukan dokumen yang diminta.
    if (!res?.ok() || new URL(halaman.url()).pathname !== jalur) {
      return galat(403, "Mohon maaf, laporan tidak bisa dibuka. Silakan muat ulang halaman lalu coba lagi.");
    }
    await halaman.emulateMediaType("print");
    const judul = ((await halaman.title()) || "Laporan").replace(/[\\/:*?"<>|]+/g, "-").trim();
    const pdf = await halaman.pdf({ preferCSSPageSize: true, printBackground: true, timeout: 240_000 });
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${judul.replace(/[^\x20-\x7e]/g, "-")}.pdf"; filename*=UTF-8''${encodeURIComponent(judul)}.pdf`,
        "Cache-Control": "no-store",
      },
    });
  } finally {
    await peramban.close();
  }
}
