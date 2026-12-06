/**
 * Statistika dasar (murni, tanpa I/O, tanpa pustaka luar). Dipakai Asisten
 * KawanKu dan laporan. Semua fungsi menerima angka biasa; nilai kosong
 * (null/NaN) dibuang lebih dulu oleh pemanggil lewat `angka()`.
 */

/** Ambil angka sah saja (buang null, undefined, NaN, Infinity). */
export function angka(nilai: readonly unknown[]): number[] {
  return nilai.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
}

export function jumlah(x: readonly number[]): number {
  return x.reduce((a, b) => a + b, 0);
}

/** Rata-rata hitung; null bila kosong. */
export function rataRata(x: readonly number[]): number | null {
  return x.length ? jumlah(x) / x.length : null;
}

/** Kuantil (0..1) dengan interpolasi linear antar data terurut. */
export function kuantil(x: readonly number[], q: number): number | null {
  if (!x.length) return null;
  const urut = [...x].sort((a, b) => a - b);
  const posisi = (urut.length - 1) * Math.min(Math.max(q, 0), 1);
  const bawah = Math.floor(posisi);
  const atas = Math.ceil(posisi);
  return urut[bawah] + (urut[atas] - urut[bawah]) * (posisi - bawah);
}

export const median = (x: readonly number[]) => kuantil(x, 0.5);

/** Simpangan baku sampel (pembagi n − 1); null bila n < 2. */
export function simpanganBaku(x: readonly number[]): number | null {
  if (x.length < 2) return null;
  const m = jumlah(x) / x.length;
  return Math.sqrt(jumlah(x.map((v) => (v - m) ** 2)) / (x.length - 1));
}

/** Modus (nilai paling sering; seri → yang terkecil). */
export function modus(x: readonly number[]): number | null {
  if (!x.length) return null;
  const hitung = new Map<number, number>();
  for (const v of x) hitung.set(v, (hitung.get(v) ?? 0) + 1);
  return [...hitung.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

export type Ringkasan = {
  n: number;
  rataRata: number | null;
  median: number | null;
  simpangan: number | null;
  q1: number | null;
  q3: number | null;
  min: number | null;
  maks: number | null;
};

/** Ringkasan lima angka + rata-rata & simpangan baku. */
export function ringkas(x: readonly number[]): Ringkasan {
  return {
    n: x.length,
    rataRata: rataRata(x),
    median: median(x),
    simpangan: simpanganBaku(x),
    q1: kuantil(x, 0.25),
    q3: kuantil(x, 0.75),
    min: x.length ? Math.min(...x) : null,
    maks: x.length ? Math.max(...x) : null,
  };
}

/**
 * Selang kepercayaan Wilson untuk proporsi k/n (bawaan 95%). Lebih jujur
 * dari ±1,96·√(p(1−p)/n) untuk sampel kecil atau proporsi dekat 0/1.
 */
export function selangWilson(k: number, n: number, z = 1.96): { p: number; bawah: number; atas: number } | null {
  if (n <= 0) return null;
  const p = k / n;
  const z2 = z * z;
  const pusat = (p + z2 / (2 * n)) / (1 + z2 / n);
  const lebar = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { p, bawah: Math.max(0, pusat - lebar), atas: Math.min(1, pusat + lebar) };
}

/** Skor-z tiap nilai terhadap rata-rata & simpangan kelompoknya. */
export function skorZ(x: readonly number[]): (number | null)[] {
  const m = rataRata(x);
  const s = simpanganBaku(x);
  return x.map((v) => (m === null || !s ? null : (v - m) / s));
}

/** Bulatkan ke d desimal (untuk tampilan). */
export const bulat = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** Angka desimal gaya Indonesia (koma), mis. 3,45. */
export const desimal = (v: number, d = 1) => bulat(v, d).toLocaleString("id-ID", { maximumFractionDigits: d });

export type Tren = {
  /** Kemiringan garis tren: perubahan rata-rata per langkah (mis. poin per bulan). */
  laju: number;
  /** Perkiraan satu langkah ke depan bila arah berlanjut. */
  proyeksi: number;
  /** Seberapa lurus arahnya (0..1); dekat 1 = konsisten. */
  r2: number;
  n: number;
};

/**
 * Garis tren y = a + b·t (t = 0, 1, …) lewat kuadrat terkecil biasa;
 * null bila kurang dari 3 titik.
 */
export function trenLinear(y: readonly number[]): Tren | null {
  const n = y.length;
  if (n < 3) return null;
  const tRata = (n - 1) / 2;
  const yRata = jumlah(y) / n;
  let sxy = 0;
  let sxx = 0;
  for (let t = 0; t < n; t++) {
    sxy += (t - tRata) * (y[t] - yRata);
    sxx += (t - tRata) ** 2;
  }
  const b = sxy / sxx;
  const a = yRata - b * tRata;
  const sst = y.reduce((s, v) => s + (v - yRata) ** 2, 0);
  const sse = y.reduce((s, v, t) => s + (v - (a + b * t)) ** 2, 0);
  return { laju: b, proyeksi: a + b * n, r2: sst ? 1 - sse / sst : 1, n };
}

// ---------------------------------------------------------------------
// Keterkaitan & uji (statistika dasar, untuk menyaring temuan kebetulan)
// ---------------------------------------------------------------------

/** Peringkat (1..n), nilai kembar diberi rata-rata peringkatnya. */
export function peringkat(x: readonly number[]): number[] {
  const urut = x.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const hasil = new Array<number>(x.length);
  for (let i = 0; i < urut.length; ) {
    let j = i;
    while (j + 1 < urut.length && urut[j + 1].v === urut[i].v) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) hasil[urut[k].i] = r;
    i = j + 1;
  }
  return hasil;
}

/** Korelasi Pearson (−1..1); null bila kurang dari 3 pasang atau tanpa variasi. */
export function korelasi(x: readonly number[], y: readonly number[]): number | null {
  const n = Math.min(x.length, y.length);
  if (n < 3) return null;
  const mx = jumlah(x.slice(0, n)) / n;
  const my = jumlah(y.slice(0, n)) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/**
 * Korelasi peringkat Spearman: cocok untuk skala 1–5 (urutan bermakna,
 * jaraknya belum tentu sama). Tahan terhadap nilai ekstrem.
 */
export function korelasiSpearman(x: readonly number[], y: readonly number[]): number | null {
  return korelasi(peringkat(x), peringkat(y));
}

const logFaktorial = (() => {
  const tabel = [0];
  return (n: number) => {
    for (let i = tabel.length; i <= n; i++) tabel[i] = tabel[i - 1] + Math.log(i);
    return tabel[n];
  };
})();

/**
 * Uji eksak Fisher satu sisi untuk tabel 2×2
 *   [a b]   a = A dan B,  b = A tanpa B,
 *   [c d]   c = B tanpa A, d = bukan keduanya.
 * Peluang mendapat a sebesar ini atau lebih bila A dan B sebenarnya tidak
 * berkaitan (makin kecil, makin kecil kemungkinan hanya kebetulan). Eksak,
 * jadi tetap sah untuk jumlah kecil.
 */
export function ujiFisher(a: number, b: number, c: number, d: number): number {
  const baris1 = a + b;
  const kolom1 = a + c;
  const n = a + b + c + d;
  if (!n) return 1;
  const logP = (k: number) =>
    logFaktorial(baris1) + logFaktorial(n - baris1) + logFaktorial(kolom1) + logFaktorial(n - kolom1) -
    logFaktorial(n) - logFaktorial(k) - logFaktorial(baris1 - k) - logFaktorial(kolom1 - k) - logFaktorial(n - baris1 - kolom1 + k);
  let p = 0;
  for (let k = a; k <= Math.min(baris1, kolom1); k++) p += Math.exp(logP(k));
  return Math.min(1, p);
}

/** Koefisien phi tabel 2×2 (−1..1): ukuran kuat-lemahnya keterkaitan. */
export function koefisienPhi(a: number, b: number, c: number, d: number): number {
  const penyebut = Math.sqrt((a + b) * (c + d) * (a + c) * (b + d));
  return penyebut ? (a * d - b * c) / penyebut : 0;
}

/**
 * Koreksi Benjamini–Hochberg: dari banyak p sekaligus, hitung q (perkiraan
 * proporsi temuan keliru bila semua yang q-nya ≤ ambang diterima). Mencegah
 * "pola" yang muncul hanya karena terlalu banyak pasangan yang dicoba.
 */
export function koreksiBH(p: readonly number[]): number[] {
  const m = p.length;
  const urut = p.map((v, i) => ({ v, i })).sort((x, y) => x.v - y.v);
  const q = new Array<number>(m);
  let min = 1;
  for (let r = m; r >= 1; r--) {
    const { v, i } = urut[r - 1];
    min = Math.min(min, (v * m) / r);
    q[i] = min;
  }
  return q;
}

/** Kata untuk besarnya keterkaitan (|r| atau |phi|), patokan Cohen. */
export function kekuatan(r: number): "kuat" | "sedang" | "lemah" | "sangat lemah" {
  const a = Math.abs(r);
  return a >= 0.5 ? "kuat" : a >= 0.3 ? "sedang" : a >= 0.1 ? "lemah" : "sangat lemah";
}
