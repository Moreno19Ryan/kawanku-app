/**
 * Logika & algoritma kecil (murni) untuk Asisten KawanKu:
 * - aturan asosiasi "jika A maka B" (support, confidence, lift),
 * - pemilihan himpunan secara rakus (greedy set cover).
 */

export type Aturan = {
  jika: string;
  maka: string;
  /** Berapa responden memenuhi A dan B. */
  jumlah: number;
  /** P(A ∧ B). */
  support: number;
  /** P(B | A). */
  confidence: number;
  /** confidence / P(B): > 1 berarti A dan B cenderung muncul bersama. */
  lift: number;
};

/**
 * Aturan "jika A maka B" dari daftar transaksi (tiap transaksi = himpunan
 * label). Disaring minimal jumlah & confidence, urut lift lalu confidence.
 */
export function aturanAsosiasi(
  transaksi: readonly (readonly string[])[],
  opsi: { minJumlah?: number; minConfidence?: number; minLift?: number } = {},
): Aturan[] {
  const n = transaksi.length;
  if (!n) return [];
  const { minJumlah = 3, minConfidence = 0.6, minLift = 1.1 } = opsi;
  const satu = new Map<string, number>();
  const pasang = new Map<string, number>();
  for (const t of transaksi) {
    const unik = [...new Set(t)];
    for (const a of unik) satu.set(a, (satu.get(a) ?? 0) + 1);
    for (const a of unik) for (const b of unik) if (a !== b) pasang.set(`${a}\u0000${b}`, (pasang.get(`${a}\u0000${b}`) ?? 0) + 1);
  }
  const hasil: Aturan[] = [];
  for (const [kunci, ab] of pasang) {
    const [a, b] = kunci.split("\u0000");
    const confidence = ab / satu.get(a)!;
    const lift = confidence / (satu.get(b)! / n);
    if (ab >= minJumlah && confidence >= minConfidence && lift >= minLift) {
      hasil.push({ jika: a, maka: b, jumlah: ab, support: ab / n, confidence, lift });
    }
  }
  return hasil.sort((x, y) => y.lift - x.lift || y.confidence - x.confidence || y.jumlah - x.jumlah);
}

/**
 * Pilih paling banyak k opsi yang bersama-sama mencakup responden
 * terbanyak (greedy set cover: tiap langkah ambil opsi yang menambah
 * cakupan paling besar). Hasil rakus dijamin ≥ 63% dari optimum.
 */
export function cakupanRakus(
  pilihan: readonly (readonly string[])[],
  k: number,
): { opsi: string; tambahan: number; total: number }[] {
  const belum = new Set(pilihan.map((_, i) => i).filter((i) => pilihan[i].length));
  const langkah: { opsi: string; tambahan: number; total: number }[] = [];
  const dipakai = new Set<string>();
  let total = 0;
  for (let r = 0; r < k && belum.size; r++) {
    const hitung = new Map<string, number>();
    for (const i of belum) for (const o of pilihan[i]) if (!dipakai.has(o)) hitung.set(o, (hitung.get(o) ?? 0) + 1);
    const terbaik = [...hitung.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (!terbaik) break;
    dipakai.add(terbaik[0]);
    for (const i of [...belum]) if (pilihan[i].includes(terbaik[0])) belum.delete(i);
    total += terbaik[1];
    langkah.push({ opsi: terbaik[0], tambahan: terbaik[1], total });
  }
  return langkah;
}
