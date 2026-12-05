/**
 * Aljabar linear kecil (murni): matriks sebagai number[][] (baris × kolom).
 * Cukup untuk regresi kuadrat terkecil beberapa variabel dan matriks
 * korelasi di Asisten KawanKu, tanpa pustaka luar.
 */
import { korelasi } from "./statistik";

export type Matriks = number[][];
export type Vektor = number[];

export function transpos(a: Matriks): Matriks {
  return a.length ? a[0].map((_, j) => a.map((baris) => baris[j])) : [];
}

export function kali(a: Matriks, b: Matriks): Matriks {
  const bt = transpos(b);
  return a.map((baris) => bt.map((kolom) => baris.reduce((s, v, k) => s + v * kolom[k], 0)));
}

export function kaliVektor(a: Matriks, v: Vektor): Vektor {
  return a.map((baris) => baris.reduce((s, x, k) => s + x * v[k], 0));
}

export function identitas(n: number): Matriks {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
}

/** Invers lewat eliminasi Gauss-Jordan dengan pivot parsial; null bila singular. */
export function invers(a: Matriks): Matriks | null {
  const n = a.length;
  const m = a.map((baris, i) => [...baris, ...identitas(n)[i]]);
  for (let k = 0; k < n; k++) {
    let pivot = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(m[i][k]) > Math.abs(m[pivot][k])) pivot = i;
    if (Math.abs(m[pivot][k]) < 1e-12) return null;
    [m[k], m[pivot]] = [m[pivot], m[k]];
    const p = m[k][k];
    for (let j = 0; j < 2 * n; j++) m[k][j] /= p;
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const f = m[i][k];
      if (f) for (let j = 0; j < 2 * n; j++) m[i][j] -= f * m[k][j];
    }
  }
  return m.map((baris) => baris.slice(n));
}

export type HasilRegresi = {
  /** Koefisien: [intersep, b1, b2, …]. */
  koef: Vektor;
  /** Koefisien determinasi (0..1): seberapa banyak variasi y yang dijelaskan. */
  r2: number;
  n: number;
};

/**
 * Regresi linear berganda kuadrat terkecil: β = (XᵀX + λI)⁻¹ Xᵀy, dengan
 * kolom 1 (intersep) ditambahkan otomatis. λ kecil (ridge) menjaga hasil
 * tetap stabil saat data sedikit atau antarvariabel mirip; intersep tidak
 * dikenai λ. Null bila data kurang (n ≤ jumlah variabel + 1) atau singular.
 */
export function regresi(x: Matriks, y: Vektor, lambda = 0): HasilRegresi | null {
  const n = Math.min(x.length, y.length);
  const p = x[0]?.length ?? 0;
  if (n <= p + 1) return null;
  const X = x.slice(0, n).map((baris) => [1, ...baris]);
  const Xt = transpos(X);
  const XtX = kali(Xt, X).map((baris, i) => baris.map((v, j) => (i === j && i > 0 ? v + lambda : v)));
  const inv = invers(XtX);
  if (!inv) return null;
  const koef = kaliVektor(inv, kaliVektor(Xt, y.slice(0, n)));
  const prediksi = kaliVektor(X, koef);
  const my = y.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const sst = y.slice(0, n).reduce((s, v) => s + (v - my) ** 2, 0);
  const sse = y.slice(0, n).reduce((s, v, i) => s + (v - prediksi[i]) ** 2, 0);
  return { koef, r2: sst ? Math.max(0, 1 - sse / sst) : 0, n };
}

/** Matriks korelasi Pearson antarkolom (kolom = satu variabel). */
export function matriksKorelasi(kolom: Vektor[]): (number | null)[][] {
  return kolom.map((a, i) => kolom.map((b, j) => (i === j ? 1 : korelasi(a, b))));
}

/** Kemiripan kosinus dua vektor (0..1 untuk vektor nonnegatif). */
export function kosinus(a: Vektor, b: Vektor): number | null {
  const dot = a.reduce((s, v, i) => s + v * (b[i] ?? 0), 0);
  const na = Math.hypot(...a);
  const nb = Math.hypot(...b);
  return na && nb ? dot / (na * nb) : null;
}
