/**
 * Bahasa Asisten KawanKu: mengubah hasil hitungan menjadi kalimat sehari-hari
 * (Reno, 15 Des 2026: "lebih familiar dengan manusia, tapi tetap sopan").
 *
 * Pegangan (dirangkum dari panduan pelaporan survei & komunikasi statistik):
 * - Angka disebut sebagai "frekuensi alami" ("13 dari 26", "kira-kira 6 dari
 *   10", "separuh"), bukan persen berkoma; lebih mudah dibayangkan pembaca
 *   awam.
 * - Tanpa istilah teknis di kalimat utama. Angka teknis (rentang perkiraan,
 *   kekuatan keterkaitan, uji) dipisah ke `teknis` dan hanya tampil di
 *   laporan lengkap.
 * - Urutan: yang terlihat → artinya → langkah yang bisa dicoba.
 * - Beberapa susunan kalimat per temuan, dipilih tetap (deterministik) dari
 *   data, supaya laporan tidak terasa seperti cetakan yang sama, tetapi
 *   mencetak ulang data yang sama tetap menghasilkan kalimat yang sama.
 *
 * Murni (tanpa I/O), dipakai server & klien.
 */

/** Ungkapan "berapa bagian" yang mudah dibayangkan, dari proporsi 0–1. */
export function sebagian(p: number): string {
  if (!Number.isFinite(p) || p <= 0.005) return "belum ada";
  if (p >= 0.995) return "semua";
  if (p >= 0.9) return "hampir semua";
  if (p < 0.1) return "sebagian kecil";
  const dekat = (x: number) => Math.abs(p - x) <= 0.03;
  if (dekat(1 / 2)) return "separuh";
  if (dekat(3 / 4)) return "3 dari 4";
  if (dekat(2 / 3)) return "2 dari 3";
  if (dekat(1 / 3)) return "1 dari 3";
  if (dekat(1 / 4)) return "1 dari 4";
  if (p > 0.5 && p < 0.62) return "lebih dari separuh";
  if (p >= 0.4 && p < 0.5) return "hampir separuh";
  return `kira-kira ${Math.round(p * 10)} dari 10`;
}

/** Huruf besar di awal kalimat. */
export const kapital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Pilih satu susunan kalimat secara tetap dari `kunci` (hash FNV-1a). */
export function pilih<T>(kunci: string, varian: readonly T[]): T {
  let h = 0x811c9dc5;
  for (let i = 0; i < kunci.length; i++) {
    h ^= kunci.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return varian[(h >>> 0) % varian.length];
}

/** "a", "a dan b", "a, b, dan c". */
export function daftarKata(xs: string[]): string {
  if (xs.length <= 1) return xs.join("");
  if (xs.length === 2) return `${xs[0]} dan ${xs[1]}`;
  return `${xs.slice(0, -1).join(", ")}, dan ${xs.at(-1)}`;
}
