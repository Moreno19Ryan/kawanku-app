/**
 * Desa & kelompok Daerah Bekasi Timur, untuk kuesioner event publik
 * (/kuesioner/*). Sengaja file config statis, terpisah dari tabel
 * `kelompok` KawanKu (yang hanya berisi kelompok Desa Kartika Wanasari):
 * responden datang dari seluruh daerah. Kelompok tidak bernama, cukup
 * nomor urut ("Kelompok 1" s.d. jumlah kelompok desa itu).
 *
 * Ubah di sini bila ada desa/kelompok baru; kuesioner & rekap ikut.
 */
export const DESA_BEKASI_TIMUR = [
  { nama: "Aren Jaya", jumlahKelompok: 7 },
  { nama: "Duren Jaya", jumlahKelompok: 5 },
  { nama: "Sumberjaya", jumlahKelompok: 7 },
  { nama: "Satria Jaya", jumlahKelompok: 3 },
  { nama: "Jatimulya", jumlahKelompok: 5 },
  { nama: "Karang Satria", jumlahKelompok: 4 },
  { nama: "Walibarokah", jumlahKelompok: 6 },
  { nama: "Perwira", jumlahKelompok: 4 },
  { nama: "Teluk Pucung", jumlahKelompok: 5 },
  { nama: "Kartika Wanasari", jumlahKelompok: 4 },
] as const;

/** Pilihan tambahan di luar 10 desa. */
export const DESA_BOARDING = "Boarding/Pondok/KCM";
export const DESA_LAINNYA = "Lainnya";

export const PILIHAN_DESA: string[] = [...DESA_BEKASI_TIMUR.map((d) => d.nama), DESA_BOARDING, DESA_LAINNYA];

/** Daftar "Kelompok N" untuk desa terdaftar; kosong untuk Boarding/Lainnya. */
export function kelompokDesa(desa: string): string[] {
  const d = DESA_BEKASI_TIMUR.find((x) => x.nama === desa);
  return d ? Array.from({ length: d.jumlahKelompok }, (_, i) => `Kelompok ${i + 1}`) : [];
}

/** Total kelompok terdaftar (untuk rekap "kelompok yang belum mengisi"). */
export const TOTAL_KELOMPOK = DESA_BEKASI_TIMUR.reduce((n, d) => n + d.jumlahKelompok, 0);
