/**
 * Asisten KawanKu, lapis analitik (murni): melengkapi aturan sederhana di
 * hitung.ts dengan statistika dasar, aturan "jika … maka …", dan algoritma
 * pengurutan, dari laporan kehadiran yang sudah dihitung (`Laporan`).
 * Tanpa layanan AI berbayar; semuanya dihitung di server KawanKu sendiri.
 *
 * Dipakai di dua tempat:
 * - `saranAnalitik()` → kartu Asisten di Beranda admin;
 * - `catatanKehadiran()` → "Catatan Asisten KawanKu" di /cetak/laporan.
 * Keduanya hanya memuat angka gabungan (nama jamaah tidak disebut).
 */
import { namaBulan, type Laporan, type StatusJamaah } from "@/lib/absensi/laporan-hitung";
import { aturanAsosiasi } from "@/lib/matematika/logika";
import { desimal, rataRata, ringkas, simpanganBaku, trenLinear, type Tren } from "@/lib/matematika/statistik";
import type { Temuan } from "./catatan";
import type { Saran } from "./hitung";

const RENDAH = new Set<StatusJamaah>(["perlu_disapa", "jarang", "mulai_jarang", "menurun"]);

/** Garis tren persen hadir per bulan (minimal 3 bulan berisi). */
export function trenKehadiran(titik: { persen: number | null }[]): Tren | null {
  const t = trenLinear(titik.map((x) => x.persen).filter((v): v is number => v != null));
  return t ? { ...t, proyeksi: Math.max(0, Math.min(100, t.proyeksi)) } : null;
}

/** Penurunan beruntun dua bulan sudah ditangkap aturan "turun" di hitung.ts. */
function turunBeruntun(titik: { persen: number | null }[]): boolean {
  const y = titik.map((x) => x.persen).filter((v): v is number => v != null);
  return y.length >= 3 && y.at(-3)! > y.at(-2)! && y.at(-2)! > y.at(-1)!;
}

export type KelompokMenyimpang = { id: string; nama: string; persen: number; rata: number; z: number };

/** Kelompok yang jauh di bawah kelompok lain (skor-z ≤ −1 dan ≥ 10 poin di bawah rata-rata). */
export function kelompokMenyimpang(l: Laporan): KelompokMenyimpang[] {
  const ada = l.seri.filter((s): s is typeof s & { persen: number } => s.persen != null);
  if (ada.length < 3) return [];
  const nilai = ada.map((s) => s.persen);
  const rata = rataRata(nilai)!;
  const sd = simpanganBaku(nilai);
  if (!sd) return [];
  return ada
    .map((s) => ({ id: s.id, nama: s.nama, persen: s.persen, rata, z: (s.persen - rata) / sd }))
    .filter((s) => s.z <= -1 && rata - s.persen >= 10)
    .sort((a, b) => a.z - b.z);
}

/** Pola "jika kategori/kelompok X maka kehadiran rendah" (aturan asosiasi). */
export function polaKehadiranRendah(l: Laporan) {
  const dipantau = l.jamaah.filter((b) => b.kesempatan > 0);
  if (dipantau.length < 10) return [];
  const transaksi = dipantau.map((b) => {
    const t = [`Kelompok: ${b.kelompok}`, RENDAH.has(b.status) ? "Kehadiran: rendah" : "Kehadiran: baik"];
    if (b.kategori) t.push(`Kategori: ${b.kategori}`);
    return t;
  });
  return aturanAsosiasi(transaksi, { minJumlah: 3, minConfidence: 0.5, minLift: 1.3, maksQ: 0.1 })
    .filter((r) => r.maka === "Kehadiran: rendah" && !r.jika.startsWith("Kehadiran"))
    .slice(0, 3);
}

const subjek = (jika: string) => jika.replace(/^Kelompok: /, "").replace(/^Kategori: /, "kategori ");

/** Kartu Asisten tambahan dari analisis kehadiran (Beranda admin). */
export function saranAnalitik(l: Laporan): Saran[] {
  const hasil: Saran[] = [];
  const bulan = l.bulan.at(-1);

  const t = trenKehadiran(l.tren);
  if (t && t.laju <= -3 && t.r2 >= 0.5 && !turunBeruntun(l.tren)) {
    hasil.push({
      kode: `proyeksi-turun:${bulan}`,
      jenis: "peringatan",
      judul: "Kehadiran cenderung menurun",
      isi: `Garis tren ${t.n} bulan terakhir turun sekitar ${desimal(-t.laju)} poin per bulan. Bila berlanjut, bulan depan diperkirakan sekitar ${Math.round(t.proyeksi)}%. Mungkin baik dibahas lebih awal bersama pengurus.`,
      href: "/absensi/laporan",
    });
  }

  const menyimpang = kelompokMenyimpang(l).slice(0, 2);
  for (const k of menyimpang) {
    hasil.push({
      kode: `menyimpang:${k.id}:${bulan}`,
      jenis: "saran",
      judul: `Kehadiran ${k.nama} di bawah kelompok lain`,
      isi: `${k.persen}% dibanding rata-rata ${Math.round(k.rata)}%. Mungkin ada kendala khusus di kelompok ini (jadwal, tempat, atau pengajar) yang perlu ditanyakan.`,
      href: "/absensi/laporan",
    });
  }

  const sudah = new Set(menyimpang.map((k) => `Kelompok: ${k.nama}`));
  const pola = polaKehadiranRendah(l).find((p) => !sudah.has(p.jika));
  if (pola) {
    hasil.push({
      kode: `pola-rendah:${pola.jika}:${bulan}`,
      jenis: "saran",
      judul: `Pola: kehadiran ${subjek(pola.jika)} lebih sering rendah`,
      isi: `${Math.round(pola.confidence * 100)}% jamaah ${subjek(pola.jika)} (${pola.jumlah} orang) jarang hadir atau perlu disapa, ${desimal(pola.lift)}× lebih sering dibanding rata-rata. Mungkin perlu pendekatan khusus.`,
      href: "/absensi/laporan",
    });
  }
  return hasil;
}

/** "Catatan Asisten KawanKu" untuk laporan bulanan (angka gabungan saja). */
export function catatanKehadiran(l: Laporan): Temuan[] {
  const hasil: Temuan[] = [];
  const dipantau = l.jamaah.filter((b) => b.kesempatan > 0);
  if (!dipantau.length) return hasil;

  // Statistika: arah kehadiran (garis tren).
  const t = trenKehadiran(l.tren);
  const isiTren = l.tren.filter((x) => x.persen != null);
  if (t && Math.abs(t.laju) >= 2) {
    hasil.push({
      nada: t.laju < 0 ? "perhatian" : "baik",
      judul: t.laju < 0 ? "Kehadiran cenderung menurun" : "Kehadiran cenderung naik",
      isi: `Garis tren ${t.n} bulan (${namaBulan(isiTren[0].bulan)} – ${namaBulan(isiTren.at(-1)!.bulan)}): ${t.laju < 0 ? "turun" : "naik"} sekitar ${desimal(Math.abs(t.laju))} poin per bulan. Bila berlanjut, bulan depan sekitar ${Math.round(t.proyeksi)}%.`,
      cara: "statistika",
    });
  } else if (t) {
    hasil.push({ nada: "baik", judul: "Kehadiran stabil", isi: `Dalam ${t.n} bulan terakhir tidak ada perubahan berarti.`, cara: "statistika" });
  }

  // Statistika: kelompok yang tertinggal (skor-z).
  const menyimpang = kelompokMenyimpang(l);
  for (const k of menyimpang) {
    hasil.push({
      nada: "perhatian",
      judul: `${k.nama} tertinggal dari kelompok lain`,
      isi: `Kehadiran ${k.persen}%, sedangkan rata-rata kelompok ${Math.round(k.rata)}%.`,
      cara: "statistika",
    });
  }
  if (l.seri.length >= 3 && !menyimpang.length) {
    hasil.push({ nada: "baik", judul: "Antarkelompok merata", isi: "Tidak ada kelompok yang tertinggal jauh dari kelompok lain.", cara: "statistika" });
  }

  // Aturan: pola kehadiran rendah.
  const disebut = new Set(menyimpang.map((k) => `Kelompok: ${k.nama}`));
  for (const p of polaKehadiranRendah(l).filter((x) => !disebut.has(x.jika))) {
    hasil.push({
      nada: "perhatian",
      judul: `Kehadiran ${subjek(p.jika)} lebih sering rendah`,
      isi: `${Math.round(p.confidence * 100)}% (${p.jumlah} jamaah) jarang hadir atau perlu disapa, ${desimal(p.lift)}× rata-rata.`,
      cara: "aturan",
    });
  }

  // Struktur data: sebaran status; statistika: median & kuartil.
  const rajin = dipantau.filter((b) => b.status === "rajin").length;
  if (rajin) {
    hasil.push({
      nada: "baik",
      judul: `${rajin} dari ${dipantau.length} jamaah rajin hadir`,
      isi: `MasyaAllah, hadir minimal 85% pertemuan (${Math.round((rajin / dipantau.length) * 100)}% dari yang dipantau).`,
      cara: "struktur data",
    });
  }
  const r = ringkas(dipantau.map((b) => b.persen).filter((v): v is number => v != null));
  if (r.n >= 5 && r.median != null && r.q1 != null && r.q3 != null) {
    hasil.push({
      nada: r.median >= 60 ? "baik" : "perhatian",
      judul: `Separuh jamaah hadir minimal ${Math.round(r.median)}%`,
      isi: `Separuh bagian tengah berada di antara ${Math.round(r.q1)}% dan ${Math.round(r.q3)}%.`,
      cara: "statistika",
    });
  }

  // Algoritma: urutan prioritas sapaan per kelompok & kegiatan terendah.
  const perKelompok = new Map<string, number>();
  for (const b of dipantau) {
    if (b.status === "perlu_disapa" || b.status === "mulai_jarang") perKelompok.set(b.kelompok, (perKelompok.get(b.kelompok) ?? 0) + 1);
  }
  const prioritas = [...perKelompok.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (prioritas.length) {
    hasil.push({
      nada: "saran",
      judul: "Urutan prioritas sapaan",
      isi: prioritas.slice(0, 3).map(([k, j], i) => `${i + 1}. ${k} (${j} jamaah)`).join("; ") + ". Namanya ada di bagian Tindak lanjut.",
      cara: "algoritma",
    });
  }
  const kegiatan = l.perKegiatan.filter((k) => k.persen != null).sort((a, b) => a.persen! - b.persen!);
  if (kegiatan.length > 1 && kegiatan[0].persen! < 60) {
    hasil.push({
      nada: "saran",
      judul: `Tinjau kegiatan ${kegiatan[0].nama}`,
      isi: `Kehadirannya paling rendah (${kegiatan[0].persen}% dari ${kegiatan[0].pertemuan} pertemuan). Mungkin waktu atau formatnya perlu ditanyakan ke jamaah.`,
      cara: "algoritma",
    });
  }
  return hasil;
}
