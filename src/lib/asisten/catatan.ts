/**
 * Bentuk "Catatan Asisten KawanKu" di dokumen cetak (laporan bulanan &
 * laporan kuesioner). Dikelompokkan menurut makna supaya mudah dibaca
 * pengurus: perlu perhatian, sudah baik, saran langkah.
 *
 * `cara` mencatat cara menghitungnya (ditampilkan kecil), dari empat cara
 * yang dipakai Asisten: struktur data, algoritma, statistika, aturan.
 */
export type NadaCatatan = "perhatian" | "baik" | "saran";
export type CaraHitung = "struktur data" | "algoritma" | "statistika" | "aturan";
export type Temuan = {
  nada: NadaCatatan;
  judul: string;
  isi: string;
  cara: CaraHitung;
  /** Angka teknis pendukung (rentang perkiraan, keterkaitan, uji); hanya untuk laporan lengkap. */
  teknis?: string;
};
