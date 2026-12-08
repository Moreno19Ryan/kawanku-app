/**
 * Pendeteksi isian ganda kuesioner (murni, tanpa I/O).
 *
 * Masalahnya: satu orang bisa mengisi dua kali dengan nama berbeda (nama
 * panggilan, salah ketik, nama lengkap vs singkat). Kunci "nama + desa +
 * kelompok sama persis" tidak menangkapnya. Pendekatan di sini mengikuti
 * "record linkage" sederhana (gaya Fellegi–Sunter, tanpa pembelajaran mesin):
 *
 * 1. Blocking: hanya respons dengan desa + kelompok sama (dan jenis kelamin
 *    sama) yang dibandingkan. Dengan begitu kerja tetap mendekati O(n), karena
 *    perbandingan berpasangan hanya terjadi di dalam satu kelompok, bukan
 *    antar semua respons. Ribuan respons tetap ringan.
 * 2. Skor bukti per pasangan: kemiripan nama (token, singkatan/terkandung,
 *    Jaro–Winkler), nomor WhatsApp sama, perangkat/browser sama, kemiripan
 *    jawaban (pilihan tunggal, skala, matriks, Jaccard pilihan ganda), dan
 *    jarak waktu pengisian. Bukti yang bertentangan (usia beda, WhatsApp beda)
 *    mengurangi skor.
 * 3. Pasangan di atas ambang dikumpulkan menjadi gugus dengan union-find
 *    (A~B dan B~C → satu gugus A, B, C).
 *
 * Setiap pasangan membawa alasan yang bisa dibaca admin, supaya keputusan
 * menggabungkan tetap di tangan manusia.
 */
import { namaDesa, namaKelompok, type BarisRespons } from "./rekap";
import { BERSEDIA_TERLIBAT, type Jawaban } from "./usia-mandiri";

// ---------------------------------------------------------------------
// Pembanding teks
// ---------------------------------------------------------------------

const teks = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

/** Huruf kecil, tanpa tanda baca/gelar umum, spasi tunggal. */
export function rapikanNama(v: unknown): string {
  return teks(v)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\b(m|muh|moch|mochamad|mochammad|moh|mohammad|mohamad|muhamad|muhammad|muhammmad)\b/g, "muhammad")
    .replace(/\s+/g, " ")
    .trim();
}

/** Jaro–Winkler (0..1): tahan salah ketik & beda ejaan pendek. */
export function jaroWinkler(a: string, b: string): number {
  if (a === b) return a ? 1 : 0;
  if (!a || !b) return 0;
  const jarak = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const cocokA = new Array<boolean>(a.length).fill(false);
  const cocokB = new Array<boolean>(b.length).fill(false);
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    const awal = Math.max(0, i - jarak);
    const akhir = Math.min(i + jarak + 1, b.length);
    for (let j = awal; j < akhir; j++) {
      if (cocokB[j] || a[i] !== b[j]) continue;
      cocokA[i] = cocokB[j] = true;
      m++;
      break;
    }
  }
  if (!m) return 0;
  let t = 0;
  for (let i = 0, k = 0; i < a.length; i++) {
    if (!cocokA[i]) continue;
    while (!cocokB[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const jaro = (m / a.length + m / b.length + (m - t / 2) / m) / 3;
  let awalan = 0;
  while (awalan < 4 && a[awalan] && a[awalan] === b[awalan]) awalan++;
  return jaro + awalan * 0.1 * (1 - jaro);
}

export type MiripNama = { skor: number; jenis: "sama" | "mirip" | "terkandung" | "panggilan" | "beda" };

/**
 * Kemiripan dua nama. "terkandung" = semua kata nama yang lebih pendek ada
 * (atau sangat mirip) di nama yang lebih panjang, mis. "Maxal" dan "Muhammad
 * Maxal Ramadhan".
 */
export function miripNama(x: unknown, y: unknown): MiripNama {
  const a = rapikanNama(x);
  const b = rapikanNama(y);
  return miripNamaRapi(a, b, tokenNama(a), tokenNama(b));
}

const tokenNama = (rapi: string) => rapi.split(" ").filter((t) => t.length > 1 && t !== "muhammad");

function miripNamaRapi(a: string, b: string, ta: string[], tb: string[]): MiripNama {
  if (!a || !b) return { skor: 0, jenis: "beda" };
  if (a === b) return { skor: 1, jenis: "sama" };
  const utuh = jaroWinkler(a, b);
  // Rata-rata pencocokan terbaik per kata (simetris).
  const terbaik = (dari: string[], ke: string[]) => (dari.length ? dari.reduce((s, t) => s + Math.max(0, ...ke.map((u) => jaroWinkler(t, u))), 0) / dari.length : 0);
  const perKata = (terbaik(ta, tb) + terbaik(tb, ta)) / 2;
  const [pendek, panjang] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const terkandung =
    pendek.length > 0 && pendek.join("").length >= 3 && pendek.every((t) => panjang.some((u) => u === t || (t.length >= 4 && jaroWinkler(t, u) >= 0.93)));
  const skor = Math.max(utuh, perKata);
  if (skor >= 0.93) return { skor, jenis: "mirip" };
  if (terkandung) return { skor: Math.max(skor, 0.85), jenis: "terkandung" };
  if (skor >= 0.85) return { skor, jenis: "mirip" };
  // Nama panggilan: setiap kata nama yang lebih pendek cocok dengan salah satu
  // kata nama yang lain, minimal satu lewat bentuk panggilan ("Iky" ~ "Rizky").
  const cocokKata = (t: string) => panjang.some((u) => u === t || jaroWinkler(t, u) >= 0.93);
  if (pendek.length > 0 && pendek.some((t) => panjang.some((u) => panggilanDari(t, u))) && pendek.every((t) => cocokKata(t) || panjang.some((u) => panggilanDari(t, u))))
    return { skor: Math.max(skor, 0.8), jenis: "panggilan" };
  return { skor, jenis: "beda" };
}

/**
 * Apakah `t` mungkin nama panggilan dari kata `u`: minimal 3 huruf, lebih
 * pendek, hurufnya muncul berurutan di `u`, dan berbagi awal (3 huruf) atau
 * akhir (2 huruf). Contoh: "dim"/"dimas", "jar"/"fajar", "iky"/"rizky",
 * "andi"/"andriansyah".
 */
export function panggilanDari(t: string, u: string): boolean {
  if (t.length < 3 || t.length >= u.length) return false;
  if (!(u.startsWith(t.slice(0, 3)) || u.endsWith(t.slice(-2)))) return false;
  let i = 0;
  for (const c of u) if (c === t[i]) i++;
  return i === t.length;
}

// ---------------------------------------------------------------------
// Pembanding jawaban
// ---------------------------------------------------------------------

/** Pertanyaan pilihan tunggal yang dibandingkan (usia diperlakukan khusus). */
const TUNGGAL = [
  "kegiatan",
  "frekuensi_hadir",
  "teman_sebaya",
  "kendaraan",
  "status_muballigh",
  "pernah_tugas",
  "status_sarjana",
  "dukungan_orang_tua",
  "shalat_tepat_waktu",
  "waktu_hp",
  "target_menikah",
  "kenyamanan_unik_pnkb",
  "kesediaan_terlibat",
] as const;
/** Pertanyaan pilihan ganda: dibandingkan dengan indeks Jaccard. */
const GANDA = [
  "kendala_hadir",
  "waktu_memungkinkan",
  "format_diminati",
  "tantangan_pelajar",
  "dukungan_pelajar",
  "kendala_asrama",
  "tantangan_menikah",
  "dukungan_dibutuhkan",
] as const;

const himpunan = (v: unknown) => new Set((Array.isArray(v) ? v : v == null ? [] : [v]).map(teks).filter(Boolean));

export function jaccard(a: Set<string>, b: Set<string>): number | null {
  if (!a.size && !b.size) return null;
  let iris = 0;
  for (const x of a) if (b.has(x)) iris++;
  return iris / (a.size + b.size - iris);
}

/**
 * Kemiripan jawaban 0..1 (rata-rata bagian yang sama-sama diisi). Pilihan
 * tunggal: sama = 1. Skala 1–5: 1 − selisih/4. Matriks: rata-rata baris.
 * Pilihan ganda: Jaccard.
 */
export function miripJawaban(a: Jawaban, b: Jawaban): { skor: number; n: number } {
  let jumlah = 0;
  let n = 0;
  const tambah = (s: number | null) => {
    if (s == null) return;
    jumlah += s;
    n++;
  };
  for (const k of TUNGGAL) {
    const x = teks(a[k]);
    const y = teks(b[k]);
    if (x && y) tambah(x === y ? 1 : 0);
  }
  for (const k of GANDA) tambah(jaccard(himpunan(a[k]), himpunan(b[k])));
  const ka = Number(a.kesiapan_diri);
  const kb = Number(b.kesiapan_diri);
  if (ka && kb) tambah(1 - Math.abs(ka - kb) / 4);
  const ma = (a.penilaian_pengajian ?? {}) as Record<string, unknown>;
  const mb = (b.penilaian_pengajian ?? {}) as Record<string, unknown>;
  const selisih: number[] = [];
  for (const r of Object.keys(ma)) {
    const x = Number(ma[r]);
    const y = Number(mb[r]);
    if (x && y) selisih.push(1 - Math.abs(x - y) / 4);
  }
  if (selisih.length) tambah(selisih.reduce((s, v) => s + v, 0) / selisih.length);
  return { skor: n ? jumlah / n : 0, n };
}

// ---------------------------------------------------------------------
// Skor pasangan & gugus
// ---------------------------------------------------------------------

export type TingkatGanda = "sangat mungkin" | "mungkin";

export type PasanganGanda = {
  a: string;
  b: string;
  skor: number;
  tingkat: TingkatGanda;
  alasan: string[];
};

export type GugusGanda = {
  /** id respons dalam gugus, urut waktu pengisian (terlama dulu). */
  ids: string[];
  tingkat: TingkatGanda;
  pasangan: PasanganGanda[];
};

/**
 * Ambang skor dalam "bit bukti" (log2 rasio peluang). Dikalibrasi 7 Des 2026
 * dengan 166 respons nyata: dari 226 pasangan sekelompok, bobot jawaban
 * median −20 dan hanya 3 pasangan di atas 8 (kandidat ganda sungguhan);
 * simulasi isian ulang orang yang sama (sebagian jawaban berubah) median 17.
 * Dengan nama berbeda (−2), ambang 6 menangkap ±91% isian ulang simulasi.
 */
export const AMBANG_MUNGKIN = 6;
export const AMBANG_SANGAT = 14;

/** Kunci blocking: desa + kelompok + jenis kelamin. */
function kunciBlok(a: Jawaban): string {
  const r = (v: string) => v.toLowerCase().replace(/\s+/g, " ").trim();
  return [r(namaDesa(a)), r(namaKelompok(a)), r(teks(a.jenis_kelamin))].join("|");
}

/**
 * Model bobot dari sebaran jawaban seluruh respons: dasar bobot kelangkaan.
 * Sama-sama memilih jawaban yang jarang dipilih orang lain adalah bukti kuat;
 * sama-sama memilih jawaban yang dipilih hampir semua orang hampir tidak
 * berarti. Semua bobot dihitung sekali (O(n)), lalu tiap pasangan hanya
 * menjumlahkan angka yang sudah jadi.
 *
 * Fellegi–Sunter: bobot = log2(peluang sama bila orang yang sama ÷ peluang
 * sama secara kebetulan). Peluang konsisten orang yang sama sengaja tidak 1,
 * karena orang yang mengisi ulang sering mengubah sebagian jawaban.
 */
export type ModelBobot = {
  tunggalSama: Map<string, Map<string, number>>;
  tunggalBeda: Map<string, number>;
  gandaSama: Map<string, Map<string, number>>;
  gandaBeda: Map<string, Map<string, number>>;
  skalaSama: Map<string, Map<number, number>>;
  skalaJauh: Map<string, number>;
};

const BIDANG_TUNGGAL = ["usia", ...TUNGGAL];

function bidangSkala(a: Jawaban): Map<string, number> {
  const hasil = new Map<string, number>();
  const k = Number(a.kesiapan_diri);
  if (k) hasil.set("kesiapan_diri", k);
  const m = (a.penilaian_pengajian ?? {}) as Record<string, unknown>;
  for (const [r, v] of Object.entries(m)) if (Number(v)) hasil.set(`penilaian:${r}`, Number(v));
  return hasil;
}

const batasi = (p: number) => Math.min(0.98, Math.max(0.02, p));
const log2 = Math.log2;

function proporsi<K>(m: Map<K, number>): Map<K, number> {
  const total = [...m.values()].reduce((x, y) => x + y, 0) || 1;
  return new Map([...m].map(([k, c]) => [k, c / total]));
}

export function modelBobot(baris: readonly BarisRespons[]): ModelBobot {
  const hitT = new Map<string, Map<string, number>>();
  const hitG = new Map<string, Map<string, number>>();
  const hitS = new Map<string, Map<number, number>>();
  const naik = <K,>(peta: Map<string, Map<K, number>>, bidang: string, nilai: K) => {
    const m = peta.get(bidang) ?? new Map<K, number>();
    m.set(nilai, (m.get(nilai) ?? 0) + 1);
    peta.set(bidang, m);
  };
  for (const { answers: a } of baris) {
    for (const k of BIDANG_TUNGGAL) if (teks(a[k])) naik(hitT, k, teks(a[k]));
    for (const k of GANDA) for (const o of himpunan(a[k])) naik(hitG, k, o);
    for (const [k, v] of bidangSkala(a)) naik(hitS, k, v);
  }
  const model: ModelBobot = { tunggalSama: new Map(), tunggalBeda: new Map(), gandaSama: new Map(), gandaBeda: new Map(), skalaSama: new Map(), skalaJauh: new Map() };
  for (const [k, hit] of hitT) {
    const f = proporsi(hit);
    const m = k === "usia" ? 0.95 : 0.8;
    model.tunggalSama.set(k, new Map([...f].map(([v, p]) => [v, log2(m / batasi(p))])));
    model.tunggalBeda.set(k, log2((1 - m) / batasi(1 - [...f.values()].reduce((t, p) => t + p * p, 0))));
  }
  const n = Math.max(1, baris.length);
  for (const [k, hit] of hitG) {
    const sama = new Map<string, number>();
    const beda = new Map<string, number>();
    for (const [o, c] of hit) {
      const p = batasi(c / n);
      sama.set(o, log2(0.85 / p));
      beda.set(o, log2(0.15 / batasi(2 * p * (1 - p))));
    }
    model.gandaSama.set(k, sama);
    model.gandaBeda.set(k, beda);
  }
  for (const [k, hit] of hitS) {
    const f = [...proporsi(hit)];
    model.skalaSama.set(k, new Map(f.map(([v, p]) => [v, log2(0.6 / batasi(p))])));
    let jauh = 0;
    for (const [v, p] of f) for (const [u, q] of f) if (Math.abs(u - v) >= 2) jauh += p * q;
    model.skalaJauh.set(k, log2(0.08 / batasi(jauh)));
  }
  return model;
}

/** Fitur satu respons yang sudah dirapikan (dihitung sekali). */
type Fitur = {
  baris: BarisRespons;
  nama: string;
  token: string[];
  wa: string;
  tunggal: Map<string, string>;
  ganda: Map<string, Set<string>>;
  skala: Map<string, number>;
};

function siapkanFitur(b: BarisRespons): Fitur {
  const a = b.answers;
  const nama = rapikanNama(a.nama);
  const tunggal = new Map<string, string>();
  for (const k of BIDANG_TUNGGAL) if (teks(a[k])) tunggal.set(k, teks(a[k]));
  return {
    baris: b,
    nama,
    token: tokenNama(nama),
    wa: teks(a.whatsapp),
    tunggal,
    ganda: new Map(GANDA.map((k) => [k, himpunan(a[k])])),
    skala: bidangSkala(a),
  };
}

function bobotFitur(x: Fitur, y: Fitur, m: ModelBobot): number {
  let w = 0;
  for (const [k, v] of x.tunggal) {
    const u = y.tunggal.get(k);
    if (u == null) continue;
    w += v === u ? (m.tunggalSama.get(k)?.get(v) ?? 0) : (m.tunggalBeda.get(k) ?? 0);
  }
  for (const k of GANDA) {
    const ha = x.ganda.get(k)!;
    const hb = y.ganda.get(k)!;
    const sama = m.gandaSama.get(k);
    const beda = m.gandaBeda.get(k);
    if (!sama || !beda) continue;
    // Pertanyaan yang tidak dijawab salah satu (jenjang/versi berbeda) bukan bukti beda orang.
    if (!ha.size || !hb.size) continue;
    // Sama-sama tidak memilih: bukti lemah, diabaikan supaya opsi yang banyak tidak menggelembungkan skor.
    for (const o of ha) w += hb.has(o) ? (sama.get(o) ?? 0) : (beda.get(o) ?? 0);
    for (const o of hb) if (!ha.has(o)) w += beda.get(o) ?? 0;
  }
  for (const [k, v] of x.skala) {
    const u = y.skala.get(k);
    if (u == null) continue;
    const d = Math.abs(v - u);
    if (d === 0) w += m.skalaSama.get(k)?.get(v) ?? 0;
    else if (d >= 2) w += m.skalaJauh.get(k) ?? 0;
  }
  return w;
}

/** Bobot bukti dari jawaban saja (untuk kalibrasi & uji). */
export function bobotJawaban(a: Jawaban, b: Jawaban, m: ModelBobot): number {
  const dummy = (answers: Jawaban): BarisRespons => ({ id: "", answers, created_at: "", user_agent_hash: null });
  return bobotFitur(siapkanFitur(dummy(a)), siapkanFitur(dummy(b)), m);
}

/** Bonus terbesar di luar jawaban: nama sama (8) + WhatsApp sama (12) + perangkat sama (2). */
const BONUS_MAKS = 22;

/** Skor bukti (bit); alasan hanya disusun bila diminta (pasangan yang lolos ambang). */
function skorFitur(x: Fitur, y: Fitur, m: ModelBobot, susunAlasan: boolean): { skor: number; alasan: string[] } {
  const bobot = bobotFitur(x, y, m);
  // Jalan pintas: bila bonus terbesar dari nama + WhatsApp + perangkat pun tidak cukup, lewati.
  if (!susunAlasan && bobot + BONUS_MAKS < AMBANG_MUNGKIN) return { skor: bobot, alasan: [] };
  let skor = 0;
  const alasan: string[] = [];
  const catat = (t: string) => susunAlasan && alasan.push(t);

  const nama = miripNamaRapi(x.nama, y.nama, x.token, y.token);
  if (nama.jenis === "sama") {
    skor += 8;
    catat("nama sama");
  } else if (nama.jenis === "mirip") {
    skor += nama.skor >= 0.96 ? 6 : 4;
    catat("nama sangat mirip (kemungkinan salah ketik)");
  } else if (nama.jenis === "terkandung") {
    skor += 5;
    catat("nama yang satu terkandung di nama yang lain (nama pendek)");
  } else if (nama.jenis === "panggilan") {
    skor += 3;
    catat("kemungkinan nama panggilan");
  } else if (nama.skor < 0.6 && x.nama && y.nama) {
    // Hukuman kecil saja: orang yang sama bisa memakai nama panggilan.
    skor -= 2;
    catat("nama berbeda");
  }

  if (x.wa && y.wa) {
    if (x.wa === y.wa) {
      skor += 12;
      catat("nomor WhatsApp sama");
    } else {
      skor -= 6;
      catat("nomor WhatsApp berbeda");
    }
  }

  if (x.baris.user_agent_hash && x.baris.user_agent_hash === y.baris.user_agent_hash) {
    skor += 2;
    catat("jenis perangkat & browser sama");
  }

  skor += bobot;
  if (susunAlasan) {
    const persen = Math.round(miripJawaban(x.baris.answers, y.baris.answers).skor * 100);
    if (bobot > 0) catat(`jawaban ${persen}% sama${bobot >= 12 ? ", termasuk pilihan yang jarang" : ""}`);
    const ua = x.tunggal.get("usia");
    const ub = y.tunggal.get("usia");
    if (ua && ub && ua !== ub) catat("rentang usia berbeda");
  }
  return { skor: Math.round(skor * 10) / 10, alasan };
}

/** Skor bukti (bit) untuk satu pasangan; `model` dari `modelBobot(semua)`. */
export function nilaiPasangan(x: BarisRespons, y: BarisRespons, model: ModelBobot): { skor: number; alasan: string[] } {
  return skorFitur(siapkanFitur(x), siapkanFitur(y), model, true);
}

/** Union-find sederhana (dengan pemadatan jalur). */
function buatUnionFind(ids: string[]) {
  const induk = new Map(ids.map((id) => [id, id]));
  const akar = (id: string): string => {
    let r = id;
    while (induk.get(r) !== r) r = induk.get(r)!;
    let c = id;
    while (c !== r) {
      const n = induk.get(c)!;
      induk.set(c, r);
      c = n;
    }
    return r;
  };
  return { akar, gabung: (p: string, q: string) => induk.set(akar(p), akar(q)) };
}

/**
 * Cari gugus kemungkinan isian ganda. Pasangan dibandingkan hanya di dalam
 * blok desa + kelompok + jenis kelamin. Blok yang sangat besar (> `maksBlok`)
 * dibandingkan per sub-blok huruf awal nama supaya tetap ringan.
 */
export function cariGanda(baris: readonly BarisRespons[], { maksBlok = 150 }: { maksBlok?: number } = {}): GugusGanda[] {
  const model = modelBobot(baris);
  const blok = new Map<string, Fitur[]>();
  for (const b of baris) {
    const k = kunciBlok(b.answers);
    const f = siapkanFitur(b);
    const isi = blok.get(k);
    if (isi) isi.push(f);
    else blok.set(k, [f]);
  }

  const pasangan: PasanganGanda[] = [];
  const bandingkan = (isi: Fitur[]) => {
    for (let i = 0; i < isi.length; i++) {
      for (let j = i + 1; j < isi.length; j++) {
        if (skorFitur(isi[i], isi[j], model, false).skor < AMBANG_MUNGKIN) continue;
        const { skor, alasan } = skorFitur(isi[i], isi[j], model, true);
        pasangan.push({ a: isi[i].baris.id, b: isi[j].baris.id, skor, tingkat: skor >= AMBANG_SANGAT ? "sangat mungkin" : "mungkin", alasan });
      }
    }
  };
  for (const isi of blok.values()) {
    if (isi.length < 2) continue;
    if (isi.length <= maksBlok) {
      bandingkan(isi);
      continue;
    }
    // Blok raksasa: pecah per rentang usia (usia jarang berubah antar isian orang yang sama).
    const sub = new Map<string, Fitur[]>();
    for (const f of isi) {
      const h = f.tunggal.get("usia") ?? "";
      sub.set(h, [...(sub.get(h) ?? []), f]);
    }
    for (const s of sub.values()) bandingkan(s);
  }

  const uf = buatUnionFind(pasangan.flatMap((p) => [p.a, p.b]));
  for (const p of pasangan) uf.gabung(p.a, p.b);
  const waktu = new Map(baris.map((b) => [b.id, b.created_at]));
  const gugus = new Map<string, GugusGanda>();
  for (const p of pasangan) {
    const r = uf.akar(p.a);
    const g = gugus.get(r) ?? { ids: [], tingkat: "mungkin" as TingkatGanda, pasangan: [] };
    g.pasangan.push(p);
    for (const id of [p.a, p.b]) if (!g.ids.includes(id)) g.ids.push(id);
    if (p.tingkat === "sangat mungkin") g.tingkat = "sangat mungkin";
    gugus.set(r, g);
  }
  return [...gugus.values()]
    .map((g) => ({ ...g, ids: g.ids.sort((p, q) => (waktu.get(p) ?? "").localeCompare(waktu.get(q) ?? "")), pasangan: g.pasangan.sort((p, q) => q.skor - p.skor) }))
    .sort((p, q) => Math.max(...q.pasangan.map((x) => x.skor)) - Math.max(...p.pasangan.map((x) => x.skor)));
}

/** id semua respons yang masuk gugus ganda. */
export function idGanda(gugus: readonly GugusGanda[]): Set<string> {
  return new Set(gugus.flatMap((g) => g.ids));
}

// ---------------------------------------------------------------------
// Penggabungan jawaban
// ---------------------------------------------------------------------

const kosong = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0) || (typeof v === "object" && !Array.isArray(v) && Object.keys(v as object).length === 0);

/** Kunci jawaban yang isinya berbeda di antara dua respons (keduanya terisi). */
export function kunciBerbeda(a: Jawaban, b: Jawaban): string[] {
  const kunci = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...kunci].filter((k) => k !== "versi" && !kosong(a[k]) && !kosong(b[k]) && JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort();
}

/**
 * Gabungkan jawaban: bawaannya jawaban `utama` (biasanya isian terbaru),
 * bagian yang kosong diisi dari `lain`, nama memakai yang lebih lengkap.
 * `pilihan[k] = "lain"` memakai jawaban `lain` untuk pertanyaan k;
 * `"keduanya"` (khusus pilihan ganda) = gabungan pilihan dari kedua isian.
 */
export type SumberJawaban = "utama" | "lain" | "keduanya";

export function gabungJawaban(utama: Jawaban, lain: Jawaban, pilihan: Record<string, SumberJawaban> = {}): Jawaban {
  const hasil: Jawaban = { ...utama };
  for (const [k, v] of Object.entries(lain)) {
    if (kosong(hasil[k]) && !kosong(v)) hasil[k] = v;
  }
  if (!pilihan.nama && rapikanNama(lain.nama).length > rapikanNama(utama.nama).length) hasil.nama = lain.nama;
  for (const [k, sumber] of Object.entries(pilihan)) {
    if (sumber === "lain" && k in lain) hasil[k] = lain[k];
    if (sumber === "utama" && k in utama) hasil[k] = utama[k];
    if (sumber === "keduanya" && Array.isArray(utama[k]) && Array.isArray(lain[k])) {
      hasil[k] = [...new Set([...(utama[k] as unknown[]), ...(lain[k] as unknown[])])];
    }
  }
  // Nomor WhatsApp hanya disimpan bila bersedia terlibat (sama dengan validasi isian).
  if (!BERSEDIA_TERLIBAT.includes(teks(hasil.kesediaan_terlibat))) hasil.whatsapp = null;
  return hasil;
}
