/**
 * Bentuk "Catatan Asisten KawanKu" di dokumen cetak (laporan bulanan &
 * laporan kuesioner): enam bagian, satu per cara berpikir.
 */
export type Temuan = { judul: string; isi: string };
export type BagianCatatan = { kode: string; judul: string; metode: string; temuan: Temuan[] };
