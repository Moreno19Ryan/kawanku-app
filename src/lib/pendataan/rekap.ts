/**
 * Rekap Pendataan Usia Nikah (murni, tanpa I/O): halaman pengembang,
 * ekspor CSV, dan laporan cetak ringkas/lengkap.
 */
import { DESA_BEKASI_TIMUR, DESA_BOARDING, DESA_LAINNYA, kelompokDesa } from "@/config/wilayah-bekasi-timur";
import type { BarisRespons } from "@/lib/kuesioner/rekap";
import {
  DAPUKAN,
  JENIS_KELAMIN,
  KOLOM,
  PENDIDIKAN,
  URUT_KELOMPOK_USIA,
  hariIniWib,
  kelompokUsia,
  nilaiKolom,
  usiaDari,
  type Jawaban,
} from "./usia-nikah";

const teks = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const rapat = (v: unknown) => teks(v).toLowerCase().replace(/\s+/g, " ").trim();

/** Desa tampilan (Lainnya → nama yang diketik). */
export const desaDari = (a: Jawaban) => (a.desa === DESA_LAINNYA ? `${teks(a.desa_lainnya) || DESA_LAINNYA} (lainnya)` : teks(a.desa));
export const kelompokDari = (a: Jawaban) => (a.desa === DESA_BOARDING ? "-" : teks(a.kelompok));

/**
 * Kemungkinan orang yang sama: nama (huruf kecil, spasi dirapikan) + tanggal
 * lahir sama. Perangkat sengaja tidak dipakai, karena pengurus mengisi
 * banyak orang dari satu HP. Hasil = gugus id (urut waktu kirim).
 */
export function gugusGanda(baris: BarisRespons[]): string[][] {
  const peta = new Map<string, string[]>();
  for (const b of baris) {
    const k = `${rapat(b.answers.nama)}|${teks(b.answers.tanggal_lahir)}`;
    peta.set(k, [...(peta.get(k) ?? []), b.id]);
  }
  return [...peta.values()].filter((ids) => ids.length > 1);
}

export type Hitung = { label: string; jumlah: number; persen: number };

function hitung(baris: BarisRespons[], ambil: (a: Jawaban) => string, urut?: readonly string[]): Hitung[] {
  const n = baris.length;
  const peta = new Map<string, number>((urut ?? []).map((o) => [o, 0]));
  for (const b of baris) {
    const k = ambil(b.answers) || "Tidak diisi";
    peta.set(k, (peta.get(k) ?? 0) + 1);
  }
  const hasil = [...peta.entries()].map(([label, jumlah]) => ({ label, jumlah, persen: n ? Math.round((jumlah / n) * 1000) / 10 : 0 }));
  // Opsi berurutan (pendidikan, usia) tetap urut; selainnya terbanyak dulu.
  return urut ? hasil : hasil.sort((a, b) => b.jumlah - a.jumlah || a.label.localeCompare(b.label, "id"));
}

export type BarisWilayah = { desa: string; kelompok: { nama: string; L: number; P: number }[]; L: number; P: number };

/** Jumlah per desa & kelompok (dipisah laki-laki/perempuan), termasuk kelompok yang masih 0. */
export function rekapWilayahGender(baris: BarisRespons[]): BarisWilayah[] {
  const peta = new Map<string, { L: number; P: number }>();
  for (const b of baris) {
    const k = `${desaDari(b.answers)}|${kelompokDari(b.answers)}`;
    const x = peta.get(k) ?? { L: 0, P: 0 };
    if (b.answers.jenis_kelamin === "Laki-laki") x.L++;
    else if (b.answers.jenis_kelamin === "Perempuan") x.P++;
    peta.set(k, x);
  }
  const jumlahkan = (desa: string, kelompok: { nama: string; L: number; P: number }[]): BarisWilayah => ({
    desa,
    kelompok,
    L: kelompok.reduce((n, k) => n + k.L, 0),
    P: kelompok.reduce((n, k) => n + k.P, 0),
  });
  const hasil = DESA_BEKASI_TIMUR.map((d) =>
    jumlahkan(
      d.nama,
      kelompokDesa(d.nama).map((nama) => ({ nama, ...(peta.get(`${d.nama}|${nama}`) ?? { L: 0, P: 0 }) })),
    ),
  );
  const boarding = peta.get(`${DESA_BOARDING}|-`) ?? { L: 0, P: 0 };
  hasil.push({ desa: DESA_BOARDING, kelompok: [], ...boarding });
  const lain = new Map<string, { nama: string; L: number; P: number }[]>();
  for (const [k, v] of peta) {
    const [desa, nama] = k.split("|");
    if (desa.endsWith("(lainnya)")) lain.set(desa, [...(lain.get(desa) ?? []), { nama, ...v }]);
  }
  for (const [desa, kelompok] of [...lain.entries()].sort()) hasil.push(jumlahkan(desa, kelompok));
  return hasil;
}

/** Angka gabungan untuk laporan ringkas (tanpa tinggi, berat, akhlaq, nama). */
export function ringkasan(baris: BarisRespons[], pada = hariIniWib()) {
  const usia = baris.map((b) => usiaDari(b.answers.tanggal_lahir, pada)).filter((u): u is number => u !== null);
  return {
    total: baris.length,
    gender: hitung(baris, (a) => teks(a.jenis_kelamin), JENIS_KELAMIN),
    usia: hitung(baris, (a) => kelompokUsia(usiaDari(a.tanggal_lahir, pada)), URUT_KELOMPOK_USIA),
    usiaRata: usia.length ? Math.round((usia.reduce((x, y) => x + y, 0) / usia.length) * 10) / 10 : null,
    pendidikan: hitung(baris, (a) => teks(a.pendidikan), PENDIDIKAN),
    status: hitung(baris, (a) => `${teks(a.status)} (${a.jenis_kelamin === "Perempuan" ? "P" : "L"})`),
    dapukan: hitung(baris, (a) => teks(a.dapukan), DAPUKAN),
    wilayah: rekapWilayahGender(baris),
  };
}

/** Urutan baris laporan lengkap: desa → kelompok → jenis kelamin → nama. */
export function urutLengkap(baris: BarisRespons[]): BarisRespons[] {
  const urutDesa = new Map<string, number>([...DESA_BEKASI_TIMUR.map((d, i) => [d.nama, i] as const), [DESA_BOARDING, 98]]);
  const kunciDesa = (a: Jawaban) => urutDesa.get(teks(a.desa)) ?? 99;
  return [...baris].sort(
    (x, y) =>
      kunciDesa(x.answers) - kunciDesa(y.answers) ||
      desaDari(x.answers).localeCompare(desaDari(y.answers), "id") ||
      kelompokDari(x.answers).localeCompare(kelompokDari(y.answers), "id", { numeric: true }) ||
      teks(x.answers.jenis_kelamin).localeCompare(teks(y.answers.jenis_kelamin)) ||
      teks(x.answers.nama).localeCompare(teks(y.answers.nama), "id"),
  );
}

function sel(v: unknown): string {
  const s = teks(v);
  // Cegah formula injection di Excel.
  const aman = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[;"\n\r]/.test(aman) ? `"${aman.replaceAll('"', '""')}"` : aman;
}

/** CSV lengkap (titik koma + BOM untuk Excel), semua kolom termasuk yang rahasia. */
export function pendataanKeCsv(baris: BarisRespons[], judul: string, pada = hariIniWib()): string {
  const ganda = new Set(gugusGanda(baris).flat());
  const header = ["waktu_kirim", ...KOLOM.map((k) => k.label), "Kemungkinan ganda", "id"];
  const isi = urutLengkap(baris).map((b) =>
    [
      new Date(b.created_at).toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }),
      ...KOLOM.map((k) => nilaiKolom(b.answers, k.key, pada)),
      ganda.has(b.id) ? "ya" : "",
      b.id,
    ]
      .map(sel)
      .join(";"),
  );
  return `\uFEFF${sel(judul)}\n${header.map(sel).join(";")}\n${isi.join("\n")}\n`;
}
