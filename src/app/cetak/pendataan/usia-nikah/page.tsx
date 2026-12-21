import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Download } from "lucide-react";
import { KopDokumen } from "@/components/dokumen/kop-dokumen";
import { TombolUnduhPdf } from "@/components/dokumen/tombol-unduh-pdf";
import { buttonClass } from "@/components/ui/button";
import { wajibIzin } from "@/lib/auth/admin";
import { getRekapEvent } from "@/lib/kuesioner/dev";
import { desaDari, gugusGanda, kelompokDari, ringkasan, urutLengkap, type Hitung } from "@/lib/pendataan/rekap";
import { JUDUL_USIA_NIKAH, KOLOM, SLUG_USIA_NIKAH, hariIniWib, nilaiKolom } from "@/lib/pendataan/usia-nikah";

type Format = "ringkas" | "lengkap";
const bacaFormat = (p: Record<string, string | string[] | undefined>): Format => (p.format === "lengkap" ? "lengkap" : "ringkas");
const tanggalPanjang = (d: Date) => d.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" });

/** Judul halaman = nama file "Unduh PDF" (/api/pdf). */
export async function generateMetadata({ searchParams }: PageProps<"/cetak/pendataan/usia-nikah">): Promise<Metadata> {
  await connection();
  const f = bacaFormat(await searchParams);
  const tanggal = new Date().toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" });
  return {
    title: { absolute: `${JUDUL_USIA_NIKAH} ${f === "lengkap" ? "Lengkap (Rahasia)" : "Ringkas"} - Daerah Bekasi Timur - ${tanggal}` },
    robots: { index: false },
  };
}

/**
 * Laporan Pendataan Usia Nikah untuk Tim PNKB, hanya pengembang.
 * - ringkas: angka gabungan (wilayah, jenis kelamin, usia, pendidikan,
 *   status, dapukan); tanpa nama, tinggi, berat, akhlaq.
 * - lengkap: tabel per orang, semua kolom (RAHASIA).
 */
export default function CetakPendataanUsiaNikahPage({ searchParams }: PageProps<"/cetak/pendataan/usia-nikah">) {
  return (
    <div className="min-h-dvh bg-paper-muted/15 px-gutter py-8 text-paper-fg print:bg-paper print:p-0">
      <Suspense fallback={<p className="text-sm">Menyiapkan laporan…</p>}>
        <Lembar cari={searchParams} />
      </Suspense>
    </div>
  );
}

async function Lembar({ cari }: { cari: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  await wajibIzin("sistem.kelola");
  const format = bacaFormat(await cari);
  const rekap = await getRekapEvent(SLUG_USIA_NIKAH);
  if (!rekap) return <p className="text-sm">Mohon maaf, pendataan ini belum tersedia.</p>;
  if ("galat" in rekap) return <p className="text-sm">{rekap.galat}</p>;

  const lengkap = format === "lengkap";
  const kini = new Date();
  return (
    <div className={`mx-auto flex flex-col gap-6 ${lengkap ? "max-w-[287mm]" : "max-w-[190mm]"} print:max-w-none`}>
      <style>{`@page { size: A4 ${lengkap ? "landscape" : "portrait"}; margin: ${lengkap ? "8mm" : "12mm"}; }`}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex gap-1 rounded-pill bg-paper p-1 text-sm">
          {(["ringkas", "lengkap"] as const).map((f) => (
            <Link
              key={f}
              href={`?format=${f}`}
              className={`rounded-pill px-3 py-1.5 font-medium ${f === format ? "bg-paper-aksen text-paper" : "text-paper-muted"}`}
            >
              {f === "ringkas" ? "Ringkas" : "Lengkap (rahasia)"}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/dev/event/${SLUG_USIA_NIKAH}/csv`} className={buttonClass("netral")}>
            <Download className="size-4" aria-hidden />
            Unduh Excel (CSV)
          </a>
          <TombolUnduhPdf />
        </div>
      </div>
      <article className="flex flex-col gap-5 bg-paper p-6 shadow-sm print:p-0 print:shadow-none">
        <KopDokumen
          judul={`${JUDUL_USIA_NIKAH}${lengkap ? " (Rahasia)" : ""}`}
          keterangan={`Tim PNKB Daerah Bekasi Timur · ${rekap.baris.length} data · per ${tanggalPanjang(kini)}`}
          logoKanan
          logoKustom={<Image src="/brand/logo-horizontal.svg" alt="KawanKu" width={Math.round(28 * (458.4 / 68))} height={28} unoptimized />}
        />
        {lengkap ? <Lengkap baris={rekap.baris} /> : <Ringkas baris={rekap.baris} />}
        <footer className="border-t border-paper-muted/30 pt-2 text-[8pt] text-paper-muted">
          {lengkap
            ? "Dokumen rahasia: hanya untuk Tim PNKB. Mohon tidak disebarkan. Data dihapus dari KawanKu setelah selesai diolah."
            : "Angka gabungan, tanpa nama dan data pribadi."}{" "}
          Dibuat lewat KawanKu.
        </footer>
      </article>
    </div>
  );
}

function Ringkas({ baris }: { baris: Parameters<typeof ringkasan>[0] }) {
  const r = ringkasan(baris);
  const L = r.gender.find((g) => g.label === "Laki-laki")?.jumlah ?? 0;
  const P = r.gender.find((g) => g.label === "Perempuan")?.jumlah ?? 0;
  return (
    <>
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Total data", nilai: r.total },
          { label: "Laki-laki", nilai: L },
          { label: "Perempuan", nilai: P },
          { label: "Rata-rata usia", nilai: r.usiaRata === null ? "-" : `${r.usiaRata} th` },
        ].map((k) => (
          <div key={k.label} className="rounded-[6px] bg-paper-aksen-soft p-3 break-inside-avoid">
            <p className="text-[8pt] text-paper-muted">{k.label}</p>
            <p className="text-xl font-bold text-paper-aksen tabular-nums">{k.nilai}</p>
          </div>
        ))}
      </div>

      <section className="break-inside-avoid">
        <h2 className="mb-2 text-sm font-bold">Per desa & kelompok</h2>
        <table className="w-full text-[9pt]">
          <thead>
            <tr className="border-b border-paper-fg text-left">
              <th className="py-1 pr-2">Desa</th>
              <th className="py-1 pr-2">Kelompok</th>
              <th className="py-1 pr-2 text-right">L</th>
              <th className="py-1 pr-2 text-right">P</th>
              <th className="py-1 text-right">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {r.wilayah.map((d) => (
              <tr key={d.desa} className="border-b border-paper-muted/30 align-top">
                <td className="py-1 pr-2 font-medium">{d.desa}</td>
                <td className="py-1 pr-2">
                  {d.kelompok.length
                    ? d.kelompok.map((k) => (
                        <span key={k.nama} className={`mr-2 inline-block whitespace-nowrap ${k.L + k.P ? "" : "text-paper-bahaya"}`}>
                          {k.nama.replace("Kelompok ", "K")}: {k.L + k.P}
                        </span>
                      ))
                    : "-"}
                </td>
                <td className="py-1 pr-2 text-right tabular-nums">{d.L}</td>
                <td className="py-1 pr-2 text-right tabular-nums">{d.P}</td>
                <td className="py-1 text-right font-semibold tabular-nums">{d.L + d.P}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-[8pt] text-paper-muted">Kelompok berwarna merah = belum ada data.</p>
      </section>

      <div className="grid grid-cols-2 gap-x-6 gap-y-5">
        <Batang judul="Kelompok usia" data={r.usia} />
        <Batang judul="Pendidikan terakhir" data={r.pendidikan} />
        <Batang judul="Status" data={r.status} />
        <Batang judul="Dapukan" data={r.dapukan} />
      </div>
    </>
  );
}

function Batang({ judul, data }: { judul: string; data: Hitung[] }) {
  const max = Math.max(1, ...data.map((d) => d.jumlah));
  return (
    <section className="break-inside-avoid">
      <h2 className="mb-1.5 text-sm font-bold">{judul}</h2>
      <ul className="flex flex-col gap-1">
        {data.map((d) => (
          <li key={d.label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.5rem] items-center gap-2 text-[9pt]">
            <span className="truncate">{d.label}</span>
            <span className="h-2.5 overflow-hidden rounded-pill bg-paper-aksen-soft">
              <span className="block h-full rounded-pill bg-paper-aksen" style={{ width: `${(d.jumlah / max) * 100}%` }} />
            </span>
            <span className="text-right tabular-nums">
              {d.jumlah} <span className="text-paper-muted">({Math.round(d.persen)}%)</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Lengkap({ baris }: { baris: Parameters<typeof urutLengkap>[0] }) {
  const pada = hariIniWib();
  const ganda = new Set(gugusGanda(baris).flat());
  // Desa & kelompok jadi kolom awal (urutan baca Tim PNKB), sisanya urut formulir.
  const kolom = KOLOM.filter((k) => k.key !== "desa" && k.key !== "kelompok");
  if (!baris.length) return <p className="text-sm">Belum ada data.</p>;
  return (
    <>
      <table className="w-full border-collapse text-[6.5pt] leading-tight">
        <thead className="[display:table-header-group]">
          <tr className="border-b border-paper-fg text-left align-bottom">
            <th className="px-0.5 py-1">No</th>
            <th className="px-0.5 py-1">Desa</th>
            <th className="px-0.5 py-1">Kelompok</th>
            {kolom.map((k) => (
              <th key={k.key} className="px-0.5 py-1">
                {k.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {urutLengkap(baris).map((b, i) => (
            <tr key={b.id} className={`border-b border-paper-muted/30 align-top break-inside-avoid ${ganda.has(b.id) ? "bg-paper-waspada-soft" : ""}`}>
              <td className="px-0.5 py-0.5 tabular-nums">{i + 1}</td>
              <td className="px-0.5 py-0.5">{desaDari(b.answers)}</td>
              <td className="px-0.5 py-0.5">{kelompokDari(b.answers)}</td>
              {kolom.map((k) => (
                <td key={k.key} className="px-0.5 py-0.5 break-words">
                  {nilaiKolom(b.answers, k.key, pada) || "-"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {ganda.size ? <p className="text-[8pt] text-paper-waspada">Baris berwarna kuning = kemungkinan data ganda (nama & tanggal lahir sama).</p> : null}
    </>
  );
}
