/**
 * Asisten KawanKu, lapis analitik (murni): melengkapi aturan sederhana di
 * hitung.ts dengan statistika, logika, aljabar linear, dan kalkulus, dari
 * laporan kehadiran yang sudah dihitung (`Laporan`). Tanpa layanan AI
 * berbayar; semua dihitung di server KawanKu sendiri.
 *
 * Dipakai di dua tempat:
 * - `saranAnalitik()` → kartu Asisten di Beranda admin;
 * - `catatanKehadiran()` → bagian "Catatan Asisten KawanKu" di /cetak/laporan.
 * Keduanya hanya memuat angka gabungan (nama jamaah tidak disebut).
 */
import { namaBulan, type Laporan, type StatusJamaah } from "@/lib/absensi/laporan-hitung";
import { turunan } from "@/lib/matematika/kalkulus";
import { aturanAsosiasi } from "@/lib/matematika/logika";
import { regresi } from "@/lib/matematika/matriks";
import { desimal, rataRata, ringkas, simpanganBaku } from "@/lib/matematika/statistik";
import type { BagianCatatan, Temuan } from "./catatan";
import type { Saran } from "./hitung";

const LABEL_STATUS: Record<StatusJamaah, string> = {
  rajin: "rajin",
  biasa: "biasa",
  mulai_jarang: "mulai jarang",
  menurun: "menurun",
  jarang: "jarang",
  perlu_disapa: "perlu disapa",
};
const RENDAH = new Set<StatusJamaah>(["perlu_disapa", "jarang", "mulai_jarang", "menurun"]);

export type TrenKehadiran = {
  /** Kemiringan garis tren (poin per bulan), dari regresi kuadrat terkecil. */
  laju: number;
  /** Laju di bulan terakhir (turunan numerik, poin per bulan). */
  lajuAkhir: number;
  /** Perkiraan bulan depan, dibatasi 0–100. */
  proyeksi: number;
  r2: number;
  n: number;
};

/** Garis tren persen hadir per bulan (minimal 3 bulan berisi). */
export function trenKehadiran(titik: { persen: number | null }[]): TrenKehadiran | null {
  const y = titik.map((t) => t.persen).filter((v): v is number => v != null);
  if (y.length < 3) return null;
  const hasil = regresi(
    y.map((_, i) => [i]),
    y,
  );
  if (!hasil) return null;
  const [a, b] = hasil.koef;
  const d = turunan(y);
  return {
    laju: b,
    lajuAkhir: d.at(-1)!,
    proyeksi: Math.max(0, Math.min(100, a + b * y.length)),
    r2: hasil.r2,
    n: y.length,
  };
}

export type KelompokMenyimpang = { id: string; nama: string; persen: number; rata: number; z: number };

/** Kelompok yang kehadirannya jauh di bawah kelompok lain (skor-z ≤ −1 dan ≥ 10 poin di bawah rata-rata). */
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
  return aturanAsosiasi(transaksi, { minJumlah: 3, minConfidence: 0.5, minLift: 1.3 })
    .filter((r) => r.maka === "Kehadiran: rendah" && !r.jika.startsWith("Kehadiran"))
    .slice(0, 3);
}

const tandaLaju = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${desimal(Math.abs(v), 1)}`;

/** Kartu Asisten tambahan dari analisis kehadiran (Beranda admin). */
export function saranAnalitik(l: Laporan): Saran[] {
  const hasil: Saran[] = [];

  // Kalkulus & regresi: arah kehadiran total. Hanya bila belum tertangkap
  // aturan "turun dua bulan berturut-turut" (penurunan tidak beruntun).
  const t = trenKehadiran(l.tren);
  const isi = l.tren.filter((x) => x.persen != null);
  const beruntun =
    isi.length >= 3 && isi.at(-3)!.persen! > isi.at(-2)!.persen! && isi.at(-2)!.persen! > isi.at(-1)!.persen!;
  if (t && t.laju <= -3 && t.r2 >= 0.5 && !beruntun) {
    hasil.push({
      kode: `proyeksi-turun:${l.bulan.at(-1)}`,
      jenis: "peringatan",
      judul: "Kehadiran cenderung menurun",
      isi: `Garis tren ${t.n} bulan terakhir turun sekitar ${desimal(-t.laju, 1)} poin per bulan. Bila berlanjut, bulan depan diperkirakan sekitar ${Math.round(t.proyeksi)}%. Mungkin baik dibahas lebih awal bersama pengurus.`,
      href: "/absensi/laporan",
    });
  }

  // Statistika: kelompok yang tertinggal jauh dari kelompok lain.
  for (const k of kelompokMenyimpang(l).slice(0, 2)) {
    hasil.push({
      kode: `menyimpang:${k.id}:${l.bulan.at(-1)}`,
      jenis: "saran",
      judul: `Kehadiran ${k.nama} di bawah kelompok lain`,
      isi: `${k.persen}% dibanding rata-rata ${Math.round(k.rata)}% (skor-z ${desimal(k.z, 1)}). Mungkin ada kendala khusus di kelompok ini (jadwal, tempat, atau pengajar) yang perlu ditanyakan.`,
      href: "/absensi/laporan",
    });
  }

  // Logika: pola kategori/kelompok dengan kehadiran rendah.
  const sudah = new Set(kelompokMenyimpang(l).slice(0, 2).map((k) => `Kelompok: ${k.nama}`));
  const pola = polaKehadiranRendah(l).find((p) => !sudah.has(p.jika));
  if (pola) {
    const nama = pola.jika.replace(/^(Kategori|Kelompok): /, "");
    hasil.push({
      kode: `pola-rendah:${pola.jika}:${l.bulan.at(-1)}`,
      jenis: "saran",
      judul: `Pola: kehadiran ${nama} lebih sering rendah`,
      isi: `${Math.round(pola.confidence * 100)}% jamaah ${nama} (${pola.jumlah} orang) berstatus jarang, mulai jarang, menurun, atau perlu disapa; ${desimal(pola.lift, 1)}× lebih sering dibanding rata-rata. Mungkin perlu pendekatan khusus.`,
      href: "/absensi/laporan",
    });
  }
  return hasil;
}

/** "Catatan Asisten KawanKu" untuk laporan bulanan (angka gabungan saja). */
export function catatanKehadiran(l: Laporan): BagianCatatan[] {
  const dipantau = l.jamaah.filter((b) => b.kesempatan > 0);
  const kurang = (perlu: string): Temuan[] => [{ judul: "Menunggu data", isi: `Belum cukup data (${perlu}).` }];

  // Struktur data: peta status → jumlah.
  const peta = new Map<StatusJamaah, number>();
  for (const b of dipantau) peta.set(b.status, (peta.get(b.status) ?? 0) + 1);
  const strukturData: Temuan[] = dipantau.length
    ? [
        {
          judul: "Sebaran status jamaah",
          isi:
            `Dari ${dipantau.length} jamaah yang dipantau: ` +
            (["rajin", "biasa", "mulai_jarang", "menurun", "jarang", "perlu_disapa"] as StatusJamaah[])
              .filter((s) => peta.get(s))
              .map((s) => `${LABEL_STATUS[s]} ${peta.get(s)}`)
              .join(", ") +
            ".",
        },
      ]
    : kurang("belum ada jamaah dengan pertemuan berabsensi");

  // Algoritma: urutan prioritas tindak lanjut per kelompok.
  const perKelompok = new Map<string, number>();
  for (const b of dipantau) if (b.status === "perlu_disapa" || b.status === "mulai_jarang") perKelompok.set(b.kelompok, (perKelompok.get(b.kelompok) ?? 0) + 1);
  const prioritas = [...perKelompok.entries()].sort((a, b) => b[1] - a[1]);
  const kegiatanRendah = [...l.perKegiatan].filter((k) => k.persen != null).sort((a, b) => a.persen! - b.persen!)[0];
  const algoritma: Temuan[] = [];
  if (prioritas.length) {
    algoritma.push({
      judul: "Urutan prioritas sapaan",
      isi: prioritas.slice(0, 3).map(([k, j], i) => `${i + 1}. ${k} (${j} jamaah)`).join("; ") + ".",
    });
  }
  if (kegiatanRendah && l.perKegiatan.length > 1) {
    algoritma.push({
      judul: "Kegiatan dengan kehadiran terendah",
      isi: `${kegiatanRendah.nama} (${kegiatanRendah.persen}% dari ${kegiatanRendah.pertemuan} pertemuan).`,
    });
  }
  if (!algoritma.length) algoritma.push({ judul: "Tidak ada prioritas khusus", isi: "Belum ada jamaah yang perlu disapa." });

  // Statistika dasar: sebaran persen per jamaah & antarkelompok.
  const statistika: Temuan[] = [];
  const r = ringkas(dipantau.map((b) => b.persen).filter((v): v is number => v != null));
  if (r.n >= 3) {
    statistika.push({
      judul: "Kehadiran per jamaah",
      isi: `Median ${r.median}%, separuh jamaah di antara ${desimal(r.q1!, 0)}% dan ${desimal(r.q3!, 0)}% (kuartil 1–3)${r.simpangan != null ? `, simpangan baku ${desimal(r.simpangan, 1)} poin` : ""}.`,
    });
  }
  const menyimpang = kelompokMenyimpang(l);
  if (l.seri.length >= 3) {
    statistika.push({
      judul: "Antarkelompok",
      isi: menyimpang.length
        ? menyimpang.map((k) => `${k.nama} ${k.persen}% (skor-z ${desimal(k.z, 1)})`).join("; ") + `, jauh di bawah rata-rata kelompok ${Math.round(menyimpang[0].rata)}%.`
        : "Tidak ada kelompok yang tertinggal jauh (semua dalam 1 simpangan baku dari rata-rata).",
    });
  }
  if (!statistika.length) statistika.push(...kurang("minimal 3 jamaah dipantau"));

  // Logika
  const pola = polaKehadiranRendah(l);
  const logika: Temuan[] = pola.length
    ? pola.map((p) => ({
        judul: `Jika ${p.jika.replace(/^Kelompok: /, "jamaah dari ").replace(/^Kategori: /, "jamaah kategori ")}, maka kehadiran cenderung rendah`,
        isi: `Berlaku pada ${Math.round(p.confidence * 100)}% (${p.jumlah} jamaah); ${desimal(p.lift, 1)}× rata-rata.`,
      }))
    : dipantau.length >= 10
      ? [{ judul: "Tidak ada pola kuat", isi: "Kehadiran rendah tidak terpusat pada kategori atau kelompok tertentu." }]
      : kurang("minimal 10 jamaah dipantau");

  // Aljabar linear & kalkulus: garis tren lewat persamaan normal, laju & proyeksi.
  const t = trenKehadiran(l.tren);
  const isiTren = l.tren.filter((x) => x.persen != null);
  const aljabar: Temuan[] = t
    ? [
        {
          judul: "Garis tren kehadiran",
          isi: `Kuadrat terkecil pada ${t.n} bulan: ${tandaLaju(t.laju)} poin per bulan (R² = ${desimal(t.r2, 2)}; makin dekat 1, makin konsisten arahnya).`,
        },
      ]
    : kurang("minimal 3 bulan berisi; ubah rentang laporan menjadi 3 bulan atau lebih");
  const kalkulus: Temuan[] = t
    ? [
        {
          judul: "Laju perubahan (dP/dt)",
          isi: `Bulan terakhir (${namaBulan(isiTren.at(-1)!.bulan)}): ${tandaLaju(t.lajuAkhir)} poin per bulan. Bila arah tren berlanjut, bulan depan sekitar ${Math.round(t.proyeksi)}%.`,
        },
      ]
    : kurang("minimal 3 bulan berisi");

  return [
    { kode: "struktur-data", judul: "Struktur data", metode: "Peta status → jumlah jamaah.", temuan: strukturData },
    { kode: "algoritma", judul: "Algoritma", metode: "Pengurutan prioritas tindak lanjut.", temuan: algoritma },
    { kode: "statistika", judul: "Statistika dasar", metode: "Median, kuartil, simpangan baku, skor-z.", temuan: statistika },
    { kode: "logika", judul: "Logika", metode: "Aturan asosiasi “jika A maka B” (confidence & lift).", temuan: logika },
    { kode: "aljabar-linear", judul: "Aljabar linear", metode: "Regresi linear β = (XᵀX)⁻¹Xᵀy.", temuan: aljabar },
    { kode: "kalkulus", judul: "Kalkulus", metode: "Turunan numerik (selisih terpusat) & ekstrapolasi.", temuan: kalkulus },
  ];
}
