import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DESA_BOARDING, DESA_LAINNYA, PILIHAN_DESA, kelompokDesa } from "@/config/wilayah-bekasi-timur";
import { LaporanKuesioner } from "@/components/kuesioner/laporan-kuesioner";
import { LaporanKuesionerLengkap } from "@/components/kuesioner/laporan-kuesioner-lengkap";
import { FormOtomatis } from "@/components/ui/form-otomatis";
import { INPUT_CLASS } from "@/components/ui/input";
import { wajibIzin } from "@/lib/auth/admin";
import { bacaCakupan, judulCakupan, laporanPadat, namaFileLaporan, saringCakupan, totalKelompokCakupan, type Cakupan } from "@/lib/kuesioner/cakupan";
import { getRekapEvent } from "@/lib/kuesioner/dev";

/**
 * Judul halaman = nama file saat "Simpan sebagai PDF", jadi dibedakan per
 * format & wilayah (tanpa "(1)" di belakang): mis. "Laporan Kuesioner
 * Ringkas - Daerah Bekasi Timur - 14 Des 2026".
 */
export async function generateMetadata({ searchParams }: PageProps<"/cetak/kuesioner/[slug]">): Promise<Metadata> {
  await connection();
  return { title: { absolute: namaFileLaporan(bacaCakupan(await searchParams), new Date()) }, robots: { index: false } };
}

/**
 * Ekspor laporan hasil kuesioner event (di luar layout admin), hanya
 * pengembang. Pilihan: tingkat (daerah = semua desa & kelompok, desa,
 * kelompok) dan format
 * - ringkas: slide A4 mendatar, angka gabungan, bisa ditayangkan;
 * - lengkap: rincian per wilayah & jawaban terbuka (rahasia; nama & WA hanya
 *   untuk yang bersedia terlibat; masukan tentang pengurus hanya di tingkat
 *   daerah).
 */
export default function CetakKuesionerPage({ params, searchParams }: PageProps<"/cetak/kuesioner/[slug]">) {
  return (
    <div className="min-h-dvh bg-paper-muted/15 px-gutter py-8 text-paper-fg print:bg-paper print:p-0">
      <Suspense fallback={<p className="text-sm">Menyiapkan laporan…</p>}>
        <Lembar params={params} cari={searchParams} />
      </Suspense>
    </div>
  );
}

async function Lembar({
  params,
  cari,
}: {
  params: Promise<{ slug: string }>;
  cari: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await wajibIzin("sistem.kelola");
  const [{ slug }, p] = await Promise.all([params, cari]);
  const rekap = await getRekapEvent(slug);
  if (!rekap) notFound();
  if ("galat" in rekap) return <p className="text-sm">{rekap.galat}</p>;

  const c = bacaCakupan(p);
  const baris = saringCakupan(rekap.baris, c);
  const opsi = {
    totalKelompok: totalKelompokCakupan(c),
    // Nama semua responden (bukan hanya cakupan ini) ikut disamarkan di kutipan.
    namaDikenal: rekap.baris.map((b) => String(b.answers.nama ?? "")),
  };
  // Tata letak menyesuaikan banyaknya data (desa/kelompok biasanya sedikit): hemat kertas.
  const padat = laporanPadat(c, baris.length);
  const props = { judul: rekap.event.title, baris, cakupan: judulCakupan(c), opsi, padat };

  return (
    <div className="flex flex-col gap-4">
      <PilihEkspor c={c} padat={padat} />
      {c.format === "lengkap" ? <LaporanKuesionerLengkap {...props} tingkatDaerah={!c.desa} /> : <LaporanKuesioner {...props} />}
    </div>
  );
}

function PilihEkspor({ c, padat }: { c: Cakupan; padat: boolean }) {
  const pilihanKelompok = c.desa ? kelompokDesa(c.desa) : [];
  const perluDesa = c.tingkat !== "daerah" && !c.desa;
  const perluKelompok = c.tingkat === "kelompok" && pilihanKelompok.length > 0 && !c.kelompok;
  return (
    <section className="mx-auto w-full max-w-[297mm] rounded-card bg-surface p-4 text-fg shadow-[0_1px_2px_rgb(0_0_0/0.04)] print:hidden">
      <p className="mb-2 text-sm font-semibold">Pilihan ekspor</p>
      <FormOtomatis className="grid gap-2 sm:grid-cols-5">
        <label className="text-xs text-muted">
          Tingkat
          <select name="tingkat" defaultValue={c.tingkat} className={`${INPUT_CLASS} mt-1 w-full`}>
            <option value="daerah">Daerah (semua desa & kelompok)</option>
            <option value="desa">Desa</option>
            <option value="kelompok">Kelompok</option>
          </select>
        </label>
        <label className="text-xs text-muted">
          Desa
          <select
            key={`desa-${c.tingkat}`}
            name="desa"
            defaultValue={c.desa ?? ""}
            disabled={c.tingkat === "daerah"}
            className={`${INPUT_CLASS} mt-1 w-full`}
          >
            <option value="">{c.tingkat === "daerah" ? "Semua desa" : "Pilih desa"}</option>
            {PILIHAN_DESA.filter((d) => d !== DESA_LAINNYA).map((d) => (
              <option key={d} value={d}>
                {d === DESA_BOARDING ? d : `Desa ${d}`}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted">
          Kelompok
          <select
            key={`kelompok-${c.tingkat}-${c.desa ?? "-"}`}
            name="kelompok"
            defaultValue={c.kelompok ?? ""}
            disabled={c.tingkat !== "kelompok" || !pilihanKelompok.length}
            className={`${INPUT_CLASS} mt-1 w-full`}
          >
            <option value="">
              {c.tingkat !== "kelompok" ? "Semua kelompok" : c.desa ? "Pilih kelompok" : "Pilih desa dulu"}
            </option>
            {pilihanKelompok.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted">
          Format
          <select name="format" defaultValue={c.format} className={`${INPUT_CLASS} mt-1 w-full`}>
            <option value="ringkas">Laporan ringkas (slide, anonim, bisa ditayangkan)</option>
            <option value="lengkap">Laporan lengkap terperinci (rahasia)</option>
          </select>
        </label>
        <label className="text-xs text-muted">
          Tata letak
          <select name="tata" defaultValue={c.tata} className={`${INPUT_CLASS} mt-1 w-full`}>
            <option value="otomatis">Otomatis (menyesuaikan data)</option>
            <option value="padat">Padat (hemat kertas)</option>
            <option value="penuh">{c.format === "ringkas" ? "Slide penuh (untuk layar)" : "Penuh (semua pilihan)"}</option>
          </select>
        </label>
      </FormOtomatis>
      <p className="mt-2 text-xs text-muted">
        {padat
          ? `Tata letak padat: pilihan jawaban yang tidak dipilih siapa pun diringkas dalam satu baris${c.format === "ringkas" ? " dan topik disusun berurutan tanpa jeda halaman" : ""}, supaya hemat kertas.${c.format === "ringkas" ? " Untuk ditayangkan di layar, pilih Slide penuh." : ""}`
          : c.format === "ringkas"
            ? "Tata letak slide penuh: satu topik per halaman, cocok untuk ditayangkan di layar."
            : "Tata letak penuh: semua pilihan jawaban ditampilkan, termasuk yang tidak dipilih."}
      </p>
      {(perluDesa || perluKelompok) && (
        <p className="mt-2 text-xs text-muted">
          {perluDesa ? "Silakan pilih desa." : "Silakan pilih kelompok."} Sementara ini laporan menampilkan{" "}
          {perluDesa ? "seluruh daerah" : "seluruh kelompok di desa ini"}.
        </p>
      )}
    </section>
  );
}
