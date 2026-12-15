/**
 * Cakupan & format ekspor laporan kuesioner (/cetak/kuesioner/[slug]),
 * dibaca dari parameter URL. Murni.
 */
import { DESA_BOARDING, DESA_LAINNYA, PILIHAN_DESA, TOTAL_KELOMPOK, kelompokDesa } from "@/config/wilayah-bekasi-timur";
import { namaDesa, namaKelompok, terapkanFilter, type BarisRespons } from "./rekap";
import { BERSEDIA_TERLIBAT } from "./usia-mandiri";

export type FormatLaporan = "ringkas" | "lengkap";
export type TingkatLaporan = "daerah" | "desa" | "kelompok";
/**
 * Tata letak: otomatis (menyesuaikan banyaknya data), penuh (slide satu
 * topik per halaman & semua pilihan jawaban), atau padat (hemat kertas).
 */
export type TataLaporan = "otomatis" | "penuh" | "padat";
/** Daerah = seluruh desa & kelompok; desa/kelompok hanya berlaku bila wilayahnya sudah dipilih. */
export type Cakupan = { tingkat: TingkatLaporan; desa?: string; kelompok?: string; format: FormatLaporan; tata: TataLaporan };

/** Batas responden: sampai sebanyak ini laporan otomatis dipadatkan (juga di tingkat daerah). */
export const BATAS_PADAT = 40;

const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

/** Parameter URL → cakupan yang sah (nilai tak dikenal diabaikan). */
export function bacaCakupan(p: Record<string, string | string[] | undefined>): Cakupan {
  const t = satu(p.tingkat);
  const desa = satu(p.desa);
  const kelompok = satu(p.kelompok);
  // Tanpa `tingkat` (tautan lama): disimpulkan dari wilayah yang diisi.
  const tingkat: TingkatLaporan = t === "daerah" || t === "desa" || t === "kelompok" ? t : kelompok ? "kelompok" : desa ? "desa" : "daerah";
  const desaSah = tingkat !== "daerah" && desa && PILIHAN_DESA.includes(desa) && desa !== DESA_LAINNYA ? desa : undefined;
  const kelompokSah = tingkat === "kelompok" && desaSah && kelompok && kelompokDesa(desaSah).includes(kelompok) ? kelompok : undefined;
  const tata = satu(p.tata);
  return {
    tingkat,
    desa: desaSah,
    kelompok: kelompokSah,
    format: satu(p.format) === "lengkap" ? "lengkap" : "ringkas",
    tata: tata === "penuh" || tata === "padat" ? tata : "otomatis",
  };
}

/**
 * Laporan dipadatkan? Otomatis: ya untuk tingkat desa/kelompok (datanya
 * lebih sedikit) atau bila respondennya tidak lebih dari `BATAS_PADAT`, supaya
 * tidak banyak ruang kosong saat dicetak.
 */
export function laporanPadat(c: Cakupan, responden: number): boolean {
  if (c.tata !== "otomatis") return c.tata === "padat";
  return Boolean(c.desa) || responden <= BATAS_PADAT;
}

export function judulCakupan(c: Cakupan): string {
  if (!c.desa) return "Daerah Bekasi Timur · semua desa & kelompok";
  return c.kelompok ? `Desa ${c.desa} · ${c.kelompok}` : c.desa === DESA_BOARDING ? c.desa : `Desa ${c.desa}`;
}

/** Nama file ekspor (judul halaman cetak): format, wilayah, dan tanggal WIB. */
export function namaFileLaporan(c: Cakupan, kini: Date): string {
  const format = c.format === "lengkap" ? "Lengkap (Rahasia)" : "Ringkas";
  const wilayah = !c.desa
    ? "Daerah Bekasi Timur"
    : [c.desa === DESA_BOARDING ? c.desa : `Desa ${c.desa}`, c.kelompok ?? ""].filter(Boolean).join(" - ");
  const tanggal = kini.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" });
  // Garis miring & titik dua tidak boleh di nama file.
  return `Laporan Kuesioner ${format} - ${wilayah} - ${tanggal}`.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ");
}

export function saringCakupan(baris: BarisRespons[], c: Cakupan): BarisRespons[] {
  return terapkanFilter(baris, { desa: c.desa, kelompok: c.kelompok });
}

/** Jumlah kelompok dalam cakupan (untuk "kelompok terwakili"). */
export function totalKelompokCakupan(c: Cakupan): number {
  if (!c.desa) return TOTAL_KELOMPOK;
  if (c.kelompok) return 1;
  return kelompokDesa(c.desa).length;
}

// ---------------------------------------------------------------------
// Laporan lengkap: rincian per wilayah
// ---------------------------------------------------------------------

const teks = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const SKOR_HADIR: Record<string, number> = { "Hampir selalu": 5, Sering: 4, "Kadang-kadang": 3, Jarang: 2, "Hampir tidak pernah": 1 };

export type BarisWilayah = {
  desa: string;
  kelompok: string;
  responden: number;
  /** 0..1 */
  hadirRutin: number | null;
  /** Rata-rata semua aspek penilaian pengajian (1–5). */
  nilai: number | null;
  /** 0..1, nilai kesiapan 4–5. */
  siap: number | null;
  terlibat: number;
};

function ringkasBaris(desa: string, kelompok: string, baris: BarisRespons[]): BarisWilayah {
  const hadir = baris.map((b) => SKOR_HADIR[teks(b.answers.frekuensi_hadir)]).filter((v): v is number => v != null);
  const nilai = baris.flatMap((b) => Object.values((b.answers.penilaian_pengajian as Record<string, unknown>) ?? {})).filter(
    (v): v is number => typeof v === "number" && v >= 1 && v <= 5,
  );
  const siap = baris.map((b) => b.answers.kesiapan_diri).filter((v): v is number => typeof v === "number");
  return {
    desa,
    kelompok,
    responden: baris.length,
    hadirRutin: hadir.length ? hadir.filter((s) => s >= 4).length / hadir.length : null,
    nilai: nilai.length ? nilai.reduce((a, b) => a + b, 0) / nilai.length : null,
    siap: siap.length ? siap.filter((s) => s >= 4).length / siap.length : null,
    terlibat: baris.filter((b) => BERSEDIA_TERLIBAT.includes(teks(b.answers.kesediaan_terlibat))).length,
  };
}

/** Rekap per desa & kelompok (urut desa, lalu kelompok), plus baris total per desa. */
export function rekapPerWilayah(baris: BarisRespons[]): { desa: BarisWilayah; kelompok: BarisWilayah[] }[] {
  const perDesa = new Map<string, Map<string, BarisRespons[]>>();
  for (const b of baris) {
    const d = namaDesa(b.answers);
    const k = namaKelompok(b.answers) || "-";
    const m = perDesa.get(d) ?? new Map<string, BarisRespons[]>();
    m.set(k, [...(m.get(k) ?? []), b]);
    perDesa.set(d, m);
  }
  const urutDesa = (d: string) => {
    const i = PILIHAN_DESA.indexOf(d);
    return i < 0 ? PILIHAN_DESA.length : i;
  };
  return [...perDesa.entries()]
    .sort((a, b) => urutDesa(a[0]) - urutDesa(b[0]) || a[0].localeCompare(b[0]))
    .map(([desa, m]) => ({
      desa: ringkasBaris(desa, "", [...m.values()].flat()),
      kelompok: [...m.entries()]
        .sort((a, b) => a[0].localeCompare(b[0], "id", { numeric: true }))
        .map(([k, isi]) => ringkasBaris(desa, k, isi)),
    }));
}
