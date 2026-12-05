/**
 * Kalkulus numerik kecil (murni): laju perubahan (turunan) deret waktu,
 * luas di bawah kurva (integral trapesium), dan garis tren kuadrat
 * terkecil sebagai turunan rata-rata.
 */
import { regresi } from "./matriks";

/**
 * Turunan numerik deret berjarak sama (beda tengah; ujung memakai beda
 * maju/mundur). Satuan: perubahan per satu langkah (mis. per bulan).
 */
export function turunan(y: readonly number[], h = 1): number[] {
  const n = y.length;
  if (n < 2) return [];
  return y.map((_, i) =>
    i === 0 ? (y[1] - y[0]) / h : i === n - 1 ? (y[n - 1] - y[n - 2]) / h : (y[i + 1] - y[i - 1]) / (2 * h),
  );
}

/** Luas di bawah kurva (aturan trapesium). */
export function integralTrapesium(y: readonly number[], h = 1): number {
  let s = 0;
  for (let i = 1; i < y.length; i++) s += ((y[i - 1] + y[i]) / 2) * h;
  return s;
}

export type Tren = {
  /** Kemiringan garis tren: perubahan per langkah (dy/dx). */
  laju: number;
  /** Nilai garis tren di langkah terakhir. */
  akhir: number;
  /** Proyeksi satu langkah ke depan (ekstrapolasi linear). */
  proyeksi: number;
  r2: number;
  n: number;
};

/** Garis tren y = a + b·t (t = 0, 1, …) lewat kuadrat terkecil; null bila < 3 titik. */
export function trenLinear(y: readonly number[]): Tren | null {
  if (y.length < 3) return null;
  const hasil = regresi(
    y.map((_, t) => [t]),
    [...y],
  );
  if (!hasil) return null;
  const [a, b] = hasil.koef;
  const t = y.length - 1;
  return { laju: b, akhir: a + b * t, proyeksi: a + b * (t + 1), r2: hasil.r2, n: y.length };
}
