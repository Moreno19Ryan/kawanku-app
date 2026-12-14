/**
 * Rekap kuesioner event (murni, tanpa I/O): dipakai halaman pengembang
 * /dev/event/[slug] dan ekspor CSV.
 */
import { DESA_BEKASI_TIMUR, DESA_BOARDING, DESA_LAINNYA, kelompokDesa } from "@/config/wilayah-bekasi-timur";
import { rapikanNamaOrang } from "@/lib/teks/nama";
import { BERSEDIA_TERLIBAT, LANGKAH, semuaPertanyaan, type Jawaban } from "./usia-mandiri";

export type BarisRespons = {
  id: string;
  answers: Jawaban;
  created_at: string;
  user_agent_hash: string | null;
  /** Jawaban asli sebelum menerima jawaban gabungan (bila pernah digabung). */
  answers_asli?: Jawaban | null;
};

export type FilterRekap = { desa?: string; kelompok?: string; usia?: string; jenis_kelamin?: string; kegiatan?: string };
export const KUNCI_FILTER = ["desa", "kelompok", "usia", "jenis_kelamin", "kegiatan"] as const;

const teks = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

/** Nama desa tampilan (desa "Lainnya" → nama yang diketik responden). */
export function namaDesa(a: Jawaban): string {
  return a.desa === DESA_LAINNYA ? `${teks(a.desa_lainnya)} (lainnya)` : teks(a.desa);
}
export function namaKelompok(a: Jawaban): string {
  return a.desa === DESA_BOARDING ? "-" : teks(a.kelompok);
}

export function terapkanFilter(baris: BarisRespons[], f: FilterRekap): BarisRespons[] {
  return baris.filter((b) => KUNCI_FILTER.every((k) => !f[k] || teks(b.answers[k]) === f[k]));
}

/** Kunci isian ganda: nama + desa + kelompok (huruf kecil, spasi dirapikan). */
export function kunciGanda(a: Jawaban): string {
  const r = (v: unknown) => teks(v).toLowerCase().replace(/\s+/g, " ").trim();
  return [r(a.nama), r(namaDesa(a)), r(namaKelompok(a))].join("|");
}

/** id respons yang kemungkinan isian ganda (kunci sama muncul > 1 kali). */
export function tandaGanda(baris: BarisRespons[]): Set<string> {
  const kelompok = new Map<string, string[]>();
  for (const b of baris) {
    const k = kunciGanda(b.answers);
    kelompok.set(k, [...(kelompok.get(k) ?? []), b.id]);
  }
  return new Set([...kelompok.values()].filter((ids) => ids.length > 1).flat());
}

export type HitungOpsi = { label: string; jumlah: number; persen: number };

/** Jumlah & persen per opsi (pilihan tunggal / ganda), urut terbanyak. */
export function hitungOpsi(baris: BarisRespons[], key: string, opsi: string[]): HitungOpsi[] {
  const n = baris.length;
  const peta = new Map(opsi.map((o) => [o, 0]));
  for (const b of baris) {
    const v = b.answers[key];
    const daftar = Array.isArray(v) ? v : v == null ? [] : [v];
    for (const x of daftar) {
      const kunci = teks(x);
      peta.set(kunci, (peta.get(kunci) ?? 0) + 1);
    }
  }
  return [...peta.entries()]
    .map(([label, jumlah]) => ({ label, jumlah, persen: n ? Math.round((jumlah / n) * 1000) / 10 : 0 }))
    .sort((a, b) => b.jumlah - a.jumlah);
}

export type HitungSkala = { rata: number | null; sebaran: number[]; n: number };

/** Rata-rata & sebaran nilai 1–5 (indeks 0 = nilai 1). */
export function hitungSkala(nilai: unknown[]): HitungSkala {
  const sah = nilai.filter((v): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5);
  const sebaran = [1, 2, 3, 4, 5].map((s) => sah.filter((v) => v === s).length);
  const rata = sah.length ? Math.round((sah.reduce((a, b) => a + b, 0) / sah.length) * 100) / 100 : null;
  return { rata, sebaran, n: sah.length };
}

export type RekapWilayah = {
  desa: string;
  total: number;
  kelompok: { nama: string; jumlah: number }[];
};

/** Jumlah responden per desa & per kelompok, termasuk kelompok yang masih 0. */
export function rekapWilayah(baris: BarisRespons[]): RekapWilayah[] {
  const hitung = new Map<string, number>();
  for (const b of baris) {
    const k = `${namaDesa(b.answers)}|${namaKelompok(b.answers)}`;
    hitung.set(k, (hitung.get(k) ?? 0) + 1);
  }
  const hasil: RekapWilayah[] = DESA_BEKASI_TIMUR.map((d) => {
    const kelompok = kelompokDesa(d.nama).map((nama) => ({ nama, jumlah: hitung.get(`${d.nama}|${nama}`) ?? 0 }));
    return { desa: d.nama, total: kelompok.reduce((n, k) => n + k.jumlah, 0), kelompok };
  });
  const boarding = hitung.get(`${DESA_BOARDING}|-`) ?? 0;
  hasil.push({ desa: DESA_BOARDING, total: boarding, kelompok: [] });
  // Desa "Lainnya": dikelompokkan per nama yang diketik.
  const lain = new Map<string, { nama: string; jumlah: number }[]>();
  for (const [k, jumlah] of hitung) {
    const [desa, kelompok] = k.split("|");
    if (!desa.endsWith("(lainnya)")) continue;
    lain.set(desa, [...(lain.get(desa) ?? []), { nama: kelompok, jumlah }]);
  }
  for (const [desa, kelompok] of [...lain.entries()].sort()) {
    hasil.push({ desa, total: kelompok.reduce((n, x) => n + x.jumlah, 0), kelompok });
  }
  return hasil;
}

/** Responden yang bersedia terlibat (panitia / ide). */
export function daftarTerlibat(baris: BarisRespons[]) {
  return baris
    .filter((b) => BERSEDIA_TERLIBAT.includes(teks(b.answers.kesediaan_terlibat)))
    .map((b) => ({
      id: b.id,
      nama: rapikanNamaOrang(b.answers.nama),
      desa: namaDesa(b.answers),
      kelompok: namaKelompok(b.answers),
      minat: teks(b.answers.kesediaan_terlibat),
      whatsapp: teks(b.answers.whatsapp),
    }));
}

/** Semua jawaban teks bebas (satu_perubahan & isian "Lainnya"). */
export function daftarTeksBebas(baris: BarisRespons[]) {
  const sumber: { key: string; label: string }[] = [
    { key: "satu_perubahan", label: "Satu hal yang ingin diubah" },
    { key: "keahlian", label: "Skill / keahlian yang dikuasai" },
    ...LANGKAH.flatMap((l) => l.pertanyaan)
      .filter((p) => p.jenis === "banyak" && p.lainnya)
      .map((p) => ({ key: `${(p as { key: string }).key}_lainnya`, label: `${(p as { label: string }).label} (lainnya)` })),
  ];
  return sumber.map((s) => ({
    ...s,
    isi: baris
      .map((b) => ({ id: b.id, nama: rapikanNamaOrang(b.answers.nama), teks: teks(b.answers[s.key]) }))
      .filter((x) => x.teks),
  }));
}

// ---------------------------------------------------------------------
// CSV (titik koma + BOM, sama gaya ekspor rekap absensi, ramah Excel ID)
// ---------------------------------------------------------------------

function sel(v: unknown): string {
  const s = Array.isArray(v) ? v.join(" | ") : teks(v);
  // Cegah formula injection saat dibuka di Excel/Sheets.
  const aman = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[;"\n\r]/.test(aman) ? `"${aman.replaceAll('"', '""')}"` : aman;
}

/** `ganda` = id kemungkinan isian ganda (bawaannya kunci persis; halaman memakai `cariGanda`). */
export function responsKeCsv(baris: BarisRespons[], judul: string, ganda: Set<string> = tandaGanda(baris)): string {
  const kolom: { header: string; ambil: (a: Jawaban) => unknown }[] = [
    { header: "nama", ambil: (a) => a.nama },
    { header: "desa", ambil: (a) => a.desa },
    { header: "desa_lainnya", ambil: (a) => a.desa_lainnya },
    { header: "kelompok", ambil: (a) => a.kelompok },
  ];
  for (const p of semuaPertanyaan()) {
    if (p.key === "nama") continue;
    if (p.jenis === "matriks") {
      for (const b of p.baris) kolom.push({ header: `${p.key}.${b.nilai}`, ambil: (a) => (a[p.key] as Record<string, unknown>)?.[b.nilai] });
    } else {
      kolom.push({ header: p.key, ambil: (a) => a[p.key] });
      if (p.jenis === "banyak" && p.lainnya) kolom.push({ header: `${p.key}_lainnya`, ambil: (a) => a[`${p.key}_lainnya`] });
    }
  }
  kolom.push({ header: "whatsapp", ambil: (a) => a.whatsapp }, { header: "versi", ambil: (a) => a.versi });

  const header = ["waktu_kirim", ...kolom.map((k) => k.header), "kemungkinan_ganda", "id"];
  const isi = baris.map((b) =>
    [
      new Date(b.created_at).toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }),
      ...kolom.map((k) => k.ambil(b.answers)),
      ganda.has(b.id) ? "ya" : "",
      b.id,
    ]
      .map(sel)
      .join(";"),
  );
  return `﻿${sel(judul)}\n${header.join(";")}\n${isi.join("\n")}\n`;
}
