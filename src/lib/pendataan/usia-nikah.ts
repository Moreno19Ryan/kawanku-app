/**
 * Pendataan Muda-Mudi Usia Nikah (permintaan Tim PNKB lewat Reno, 21 Des
 * 2026). Satu sumber untuk:
 *   - formulir multi-langkah di /pendataan/usia-nikah (klien),
 *   - validasi kiriman di /api/kuesioner/[slug] (server),
 *   - rekap pengembang, CSV, dan laporan di /cetak/pendataan/usia-nikah.
 *
 * Disimpan di tabel event_responses (event_slug = SLUG_USIA_NIKAH) seperti
 * kuesioner; hanya pengembang yang bisa membacanya, lalu diserahkan ke Tim
 * PNKB. Semua isian wajib (Reno). Kontak yang bersangkutan sengaja tidak
 * diminta: lewat KI / Tim PNKB kelompok. Akhlaq hanya diisi pengurus.
 * Tinggi, berat, dan akhlaq tidak pernah tampil di laporan ringkas.
 *
 * Murni (tanpa I/O): aman dipakai di klien maupun server.
 */
import { DESA_BOARDING, DESA_LAINNYA, PILIHAN_DESA, kelompokDesa } from "@/config/wilayah-bekasi-timur";
import { normalisasiWhatsapp } from "@/lib/kuesioner/usia-mandiri";
import { PESAN_KATA_KASAR, adaKataKasar } from "@/lib/teks/kata-kasar";
import { rapikanNamaOrang } from "@/lib/teks/nama";
import { DAFTAR_HOBI, HOBI_LAINNYA } from "./hobi";

export const SLUG_USIA_NIKAH = "pendataan-usia-nikah-2026-12";
export const JALUR_USIA_NIKAH = "/pendataan/usia-nikah";
export const JUDUL_USIA_NIKAH = "Pendataan Muda-Mudi Usia Nikah";

export type Jawaban = Record<string, unknown>;

export const PENGISI = ["Diri sendiri", "Pengurus"] as const;
export const PENGISI_PENGURUS = "Pengurus";
export const JENIS_KELAMIN = ["Laki-laki", "Perempuan"] as const;
export const PENDIDIKAN = ["SD/sederajat", "SMP/sederajat", "SMA/SMK/sederajat", "D1–D3", "S1/D4", "S2", "S3"] as const;
/** Ru'yah = jamaah tanpa dapukan (Reno, 21 Des 2026). */
export const DAPUKAN = [
  "Pengurus kelompok",
  "Pengurus desa",
  "Pengurus daerah",
  "Pengurus muda-mudi kelompok",
  "Pengurus muda-mudi desa",
  "Pengurus muda-mudi daerah",
  "Ru'yah",
  "MT",
] as const;

export const USIA_MINIMAL = 18;
const USIA_MAKSIMAL = 70;
export const BATAS_TINGGI = [120, 220] as const;
export const BATAS_BERAT = [30, 200] as const;
const MAKS_HOBI = 10;

/** Pilihan status menyesuaikan jenis kelamin (Reno: Belum menikah / Duda / Janda). */
export function pilihanStatus(jenisKelamin: unknown): string[] {
  if (jenisKelamin === "Laki-laki") return ["Belum menikah", "Duda"];
  if (jenisKelamin === "Perempuan") return ["Belum menikah", "Janda"];
  return [];
}

export const olehPengurus = (j: Jawaban) => j.diisi_oleh === PENGISI_PENGURUS;
export const perluKelompok = (desa: unknown) => typeof desa === "string" && desa !== "" && desa !== DESA_BOARDING;

/** Tanggal hari ini menurut WIB (YYYY-MM-DD), tidak bergantung zona perangkat/server. */
export function hariIniWib(sekarang = new Date()): string {
  return new Date(sekarang.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

/** Usia penuh (tahun) dari tanggal lahir YYYY-MM-DD pada tanggal `pada` (YYYY-MM-DD); null bila tidak sah. */
export function usiaDari(tanggal: unknown, pada = hariIniWib()): number | null {
  if (typeof tanggal !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return null;
  const [y, m, d] = tanggal.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  const [py, pm, pd] = pada.split("-").map(Number);
  return py - y - (pm < m || (pm === m && pd < d) ? 1 : 0);
}

const teks = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const bulat = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.trim().replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : null;
};

function cekTeks(j: Jawaban, key: string, label: string, min = 2, max = 80): string | null {
  const t = teks(j[key]);
  if (t.length < min) return `Mohon isi ${label}.`;
  if (t.length > max) return `Mohon maaf, ${label} terlalu panjang (maks. ${max} huruf).`;
  if (adaKataKasar(t)) return PESAN_KATA_KASAR;
  return null;
}

function cekHp(j: Jawaban, key: string, label: string): string | null {
  if (!teks(j[key])) return `Mohon isi ${label}.`;
  return normalisasiWhatsapp(j[key]) ? null : `Mohon periksa kembali ${label} (contoh: 0812xxxxxxxx).`;
}

export type Langkah = { judul: string; galat: (j: Jawaban) => (string | null)[] };

/** Empat langkah formulir; galat ditampilkan satu per satu di bawah tombol Lanjut. */
export const LANGKAH: Langkah[] = [
  {
    judul: "Pengisi data",
    galat: (j) => [
      PENGISI.includes(j.diisi_oleh as never) ? null : "Mohon pilih siapa yang mengisi data ini.",
      olehPengurus(j) ? cekTeks(j, "nama_pengurus", "nama pengurus yang mengisi", 2, 60) : null,
      j.persetujuan === true ? null : "Mohon centang persetujuan yang bersangkutan.",
    ],
  },
  {
    judul: "Data diri",
    galat: (j) => {
      const usia = usiaDari(j.tanggal_lahir);
      const anak = bulat(j.anak_ke);
      const saudara = bulat(j.jumlah_saudara);
      const tinggi = bulat(j.tinggi_cm);
      const berat = bulat(j.berat_kg);
      return [
        cekTeks(j, "nama", "nama lengkap", 2, 60),
        JENIS_KELAMIN.includes(j.jenis_kelamin as never) ? null : "Mohon pilih jenis kelamin.",
        cekTeks(j, "tempat_lahir", "tempat lahir", 2, 60),
        usia === null
          ? "Mohon isi tanggal lahir."
          : usia < USIA_MINIMAL
            ? `Mohon maaf, pendataan ini untuk usia ${USIA_MINIMAL} tahun ke atas.`
            : usia > USIA_MAKSIMAL
              ? "Mohon periksa kembali tanggal lahir."
              : null,
        anak === null || saudara === null
          ? "Mohon isi anak ke berapa dan dari berapa bersaudara."
          : !Number.isInteger(anak) || !Number.isInteger(saudara) || anak < 1 || saudara < 1 || saudara > 30
            ? "Mohon periksa kembali urutan anak dan jumlah saudara."
            : anak > saudara
              ? "Mohon maaf, urutan anak tidak boleh lebih dari jumlah bersaudara."
              : null,
        cekTeks(j, "suku", "suku", 2, 60),
        tinggi === null
          ? "Mohon isi tinggi badan."
          : tinggi < BATAS_TINGGI[0] || tinggi > BATAS_TINGGI[1]
            ? `Mohon periksa kembali tinggi badan (${BATAS_TINGGI[0]}–${BATAS_TINGGI[1]} cm).`
            : null,
        berat === null
          ? "Mohon isi berat badan."
          : berat < BATAS_BERAT[0] || berat > BATAS_BERAT[1]
            ? `Mohon periksa kembali berat badan (${BATAS_BERAT[0]}–${BATAS_BERAT[1]} kg).`
            : null,
        pilihanStatus(j.jenis_kelamin).includes(String(j.status)) ? null : "Mohon pilih status.",
      ];
    },
  },
  {
    judul: "Pendidikan, kegiatan & dapukan",
    galat: (j) => {
      const hobi = Array.isArray(j.hobi) ? j.hobi : [];
      return [
        PENDIDIKAN.includes(j.pendidikan as never) ? null : "Mohon pilih pendidikan terakhir.",
        cekTeks(j, "pekerjaan", "pekerjaan", 2, 80),
        hobi.length === 0
          ? "Mohon pilih minimal satu hobi."
          : hobi.length > MAKS_HOBI
            ? `Mohon pilih paling banyak ${MAKS_HOBI} hobi.`
            : null,
        hobi.includes(HOBI_LAINNYA) ? cekTeks(j, "hobi_lainnya", "hobi lainnya", 2, 100) : null,
        DAPUKAN.includes(j.dapukan as never) ? null : "Mohon pilih dapukan.",
        olehPengurus(j) ? cekTeks(j, "akhlaq", "keterangan akhlaq", 3, 300) : null,
      ];
    },
  },
  {
    judul: "Wilayah & kontak",
    galat: (j) => [
      PILIHAN_DESA.includes(String(j.desa)) ? null : "Mohon pilih desa.",
      j.desa === DESA_LAINNYA ? cekTeks(j, "desa_lainnya", "nama desa", 2, 60) : null,
      !perluKelompok(j.desa)
        ? null
        : j.desa === DESA_LAINNYA
          ? cekTeks(j, "kelompok", "kelompok", 1, 60)
          : kelompokDesa(String(j.desa)).includes(String(j.kelompok))
            ? null
            : "Mohon pilih kelompok.",
      cekTeks(j, "nama_ki", "nama KI kelompok", 2, 60),
      cekHp(j, "hp_ki", "No. HP KI kelompok"),
      cekTeks(j, "nama_pnkb", "nama Tim PNKB kelompok", 2, 60),
      cekHp(j, "hp_pnkb", "No. HP Tim PNKB kelompok"),
    ],
  },
];

export const galatLangkah = (i: number, j: Jawaban): string[] =>
  (LANGKAH[i]?.galat(j) ?? []).filter((g): g is string => g !== null);

/**
 * Validasi & rapikan kiriman (server). Hanya key yang dikenal disimpan;
 * isian bersyarat yang tidak berlaku dibuang (mis. akhlaq bila diisi
 * sendiri). Nama dirapikan kapitalisasinya, nomor HP disimpan seragam.
 */
export function validasiUsiaNikah(masuk: unknown): { ok: true; answers: Jawaban } | { ok: false; galat: string } {
  if (!masuk || typeof masuk !== "object" || Array.isArray(masuk)) return { ok: false, galat: "Mohon maaf, data tidak terbaca." };
  const j = masuk as Jawaban;
  for (let i = 0; i < LANGKAH.length; i++) {
    const g = galatLangkah(i, j);
    if (g.length) return { ok: false, galat: g[0] };
  }

  const pengurus = olehPengurus(j);
  const hobi = Array.from(new Set((j.hobi as unknown[]).map(teks).filter((h) => DAFTAR_HOBI.includes(h))));
  if (!hobi.length) return { ok: false, galat: "Mohon pilih minimal satu hobi." };

  const a: Jawaban = {
    versi: 1,
    diisi_oleh: j.diisi_oleh,
    ...(pengurus ? { nama_pengurus: rapikanNamaOrang(j.nama_pengurus) } : {}),
    persetujuan: true,
    nama: rapikanNamaOrang(j.nama),
    jenis_kelamin: j.jenis_kelamin,
    tempat_lahir: rapikanNamaOrang(j.tempat_lahir),
    tanggal_lahir: j.tanggal_lahir,
    anak_ke: bulat(j.anak_ke),
    jumlah_saudara: bulat(j.jumlah_saudara),
    suku: teks(j.suku),
    tinggi_cm: bulat(j.tinggi_cm),
    berat_kg: bulat(j.berat_kg),
    status: j.status,
    pendidikan: j.pendidikan,
    pekerjaan: teks(j.pekerjaan),
    hobi,
    ...(hobi.includes(HOBI_LAINNYA) ? { hobi_lainnya: teks(j.hobi_lainnya) } : {}),
    dapukan: j.dapukan,
    ...(pengurus ? { akhlaq: teks(j.akhlaq) } : {}),
    desa: j.desa,
    ...(j.desa === DESA_LAINNYA ? { desa_lainnya: teks(j.desa_lainnya) } : {}),
    ...(perluKelompok(j.desa) ? { kelompok: teks(j.kelompok) } : {}),
    nama_ki: rapikanNamaOrang(j.nama_ki),
    hp_ki: normalisasiWhatsapp(j.hp_ki),
    nama_pnkb: rapikanNamaOrang(j.nama_pnkb),
    hp_pnkb: normalisasiWhatsapp(j.hp_pnkb),
  };
  return { ok: true, answers: a };
}

/** Kolom laporan lengkap & CSV (urut isian formulir). `rahasia` = tidak pernah tampil di laporan ringkas. */
export const KOLOM: readonly { key: string; label: string; rahasia?: boolean }[] = [
  { key: "nama", label: "Nama lengkap" },
  { key: "jenis_kelamin", label: "Jenis kelamin" },
  { key: "tempat_lahir", label: "Tempat lahir" },
  { key: "tanggal_lahir", label: "Tanggal lahir" },
  { key: "usia", label: "Usia" },
  { key: "anak_ke", label: "Anak ke-" },
  { key: "jumlah_saudara", label: "Dari … bersaudara" },
  { key: "suku", label: "Suku" },
  { key: "tinggi_cm", label: "Tinggi (cm)", rahasia: true },
  { key: "berat_kg", label: "Berat (kg)", rahasia: true },
  { key: "status", label: "Status" },
  { key: "pendidikan", label: "Pendidikan terakhir" },
  { key: "pekerjaan", label: "Pekerjaan" },
  { key: "hobi", label: "Hobi" },
  { key: "dapukan", label: "Dapukan" },
  { key: "akhlaq", label: "Akhlaq (dari pengurus)", rahasia: true },
  { key: "desa", label: "Desa" },
  { key: "kelompok", label: "Kelompok" },
  { key: "nama_ki", label: "Nama KI kelompok" },
  { key: "hp_ki", label: "No. HP KI kelompok" },
  { key: "nama_pnkb", label: "Nama Tim PNKB kelompok" },
  { key: "hp_pnkb", label: "No. HP Tim PNKB kelompok" },
  { key: "diisi_oleh", label: "Diisi oleh" },
  { key: "nama_pengurus", label: "Nama pengurus pengisi" },
];

/** Nilai satu kolom untuk tampilan/CSV (usia dihitung dari tanggal lahir saat laporan dibuat). */
export function nilaiKolom(a: Jawaban, key: string, pada = hariIniWib()): string {
  if (key === "usia") return String(usiaDari(a.tanggal_lahir, pada) ?? "");
  if (key === "desa") return a.desa === DESA_LAINNYA ? teks(a.desa_lainnya) || DESA_LAINNYA : teks(a.desa);
  if (key === "hobi") {
    const h = Array.isArray(a.hobi) ? (a.hobi as string[]) : [];
    return h.map((x) => (x === HOBI_LAINNYA && a.hobi_lainnya ? `Lainnya: ${teks(a.hobi_lainnya)}` : x)).join(", ");
  }
  const v = a[key];
  return v === null || v === undefined ? "" : String(v);
}

/** Kelompok usia untuk laporan ringkas. */
export function kelompokUsia(usia: number | null): string {
  if (usia === null) return "Tidak diketahui";
  if (usia <= 20) return "18–20";
  if (usia <= 24) return "21–24";
  if (usia <= 29) return "25–29";
  if (usia <= 34) return "30–34";
  return "35+";
}
export const URUT_KELOMPOK_USIA = ["18–20", "21–24", "25–29", "30–34", "35+"];
