/**
 * Pendeteksi isian ganda kuesioner (murni, tanpa I/O).
 *
 * Satu orang bisa mengisi lebih dari sekali, kadang dengan nama berbeda
 * (nama panggilan, salah ketik, nama lengkap vs singkat). Sejak 14 Des 2026
 * (Reno) yang dibaca hanya penanda identitas: nama, desa, kelompok,
 * perangkat, dan nomor HP. Kemiripan jawaban kuesioner tidak dipakai lagi,
 * karena jawaban yang "kebetulan" sama bukan bukti orang yang sama.
 *
 * 1. Pasangan hanya dibandingkan bila sekelompok atau nomor HP-nya sama.
 * 2. Setiap aturan memberi poin (lihat `POIN`); nama mendukung pembanding
 *    token, singkatan/terkandung, nama panggilan, dan Jaro–Winkler.
 * 3. Pasangan di atas ambang dikumpulkan menjadi gugus dengan union-find
 *    (A~B dan B~C → satu gugus A, B, C).
 *
 * Setiap pasangan membawa alasan yang bisa dibaca, supaya keputusan
 * menggabungkan tetap di tangan pengembang.
 */
import { namaDesa, namaKelompok, type BarisRespons } from "./rekap";
import { BERSEDIA_TERLIBAT, langkahTampil, opsiTampil, pertanyaanTampil, semuaPertanyaan, type Jawaban } from "./usia-mandiri";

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
  // Dibandingkan tanpa "Muhammad" (dan variannya): awalan yang sama itu
  // membuat "Muhammad Hasbi" dan "Muhammad Bhustan" terlihat mirip.
  const ka = ta.join(" ");
  const kb = tb.join(" ");
  if (ka && ka === kb) return { skor: 0.97, jenis: "mirip" };
  const utuh = ka && kb ? jaroWinkler(ka, kb) : jaroWinkler(a, b);
  // Rata-rata pencocokan terbaik per kata (simetris).
  const terbaik = (dari: string[], ke: string[]) => (dari.length ? dari.reduce((s, t) => s + Math.max(0, ...ke.map((u) => jaroWinkler(t, u))), 0) / dari.length : 0);
  const perKata = (terbaik(ta, tb) + terbaik(tb, ta)) / 2;
  const [pendek, panjang] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const terkandung =
    pendek.length > 0 && pendek.join("").length >= 3 && pendek.every((t) => panjang.some((u) => u === t || (t.length >= 4 && jaroWinkler(t, u) >= 0.93)));
  // Nama banyak kata dinilai per kata: Jaro–Winkler utuh terlalu memihak awalan yang sama ("Maulana …").
  const skor = ta.length > 1 || tb.length > 1 ? perKata : Math.max(utuh, perKata);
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
// Aturan identitas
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
 * Poin per aturan (Reno, 14 Des 2026). Hanya lima penanda identitas yang
 * dibaca: nama, desa, kelompok, perangkat, dan nomor HP. Jawaban kuesioner
 * TIDAK dipakai: dua orang berbeda bisa saja menjawab sama, dan orang yang
 * sama bisa mengubah jawabannya.
 *
 *   nama sama persis +4 · sangat mirip/terkandung +3 · panggilan +2 · beda −3
 *   desa & kelompok sama +2 · berbeda −2
 *   perangkat & browser sama +2 (tidak dihitung bila perangkat itu dipakai
 *   lebih dari 3 nama berbeda)
 *   nomor HP sama +5 · berbeda (keduanya terisi) −4
 *
 * Contoh: nama sama + sekelompok = 6 (mungkin); ditambah perangkat sama = 8
 * (sangat mungkin). Nama sama + sekelompok tetapi nomor HP berbeda = 2
 * (dianggap dua orang yang namanya sama).
 */
export const POIN = {
  namaSama: 4,
  namaMirip: 3,
  namaPanggilan: 2,
  namaBeda: -3,
  wilayahSama: 2,
  wilayahBeda: -2,
  perangkatSama: 2,
  hpSama: 5,
  hpBeda: -4,
} as const;
export const AMBANG_MUNGKIN = 5;
export const AMBANG_SANGAT = 8;

/** Penanda identitas satu respons yang sudah dirapikan (dihitung sekali). */
type Fitur = {
  baris: BarisRespons;
  nama: string;
  token: string[];
  wilayah: string;
  hp: string;
  perangkat: string;
  /** Perangkat yang dipakai banyak orang (HP panitia, atau jenis HP & browser yang sangat umum). */
  perangkatUmum: boolean;
};

/**
 * Sidik perangkat hanya jenis HP + browser (bukan nomor unik perangkat),
 * jadi banyak orang bisa sama, apalagi saat mengisi bergantian di satu HP.
 * Perangkat yang dipakai lebih dari `BATAS_PERANGKAT_UMUM` nama berbeda
 * tidak dihitung sebagai bukti.
 */
export const BATAS_PERANGKAT_UMUM = 3;

/** Nomor HP dirapikan ke bentuk 8xxxxxxxxx (tanpa 0/62/+62 di depan). */
export function rapikanHp(v: unknown): string {
  const d = teks(v).replace(/\D/g, "");
  const inti = d.startsWith("62") ? d.slice(2) : d.startsWith("0") ? d.slice(1) : d;
  return inti.length >= 8 ? inti : "";
}

function kunciWilayah(a: Jawaban): string {
  const r = (v: string) => v.toLowerCase().replace(/\s+/g, " ").trim();
  return `${r(namaDesa(a))}|${r(namaKelompok(a))}`;
}

function siapkanFitur(b: BarisRespons): Fitur {
  const nama = rapikanNama(b.answers.nama);
  return { baris: b, nama, token: tokenNama(nama), wilayah: kunciWilayah(b.answers), hp: rapikanHp(b.answers.whatsapp), perangkat: b.user_agent_hash ?? "", perangkatUmum: false };
}

function skorFitur(x: Fitur, y: Fitur): { skor: number; alasan: string[] } {
  let skor = 0;
  const alasan: string[] = [];

  const nama = miripNamaRapi(x.nama, y.nama, x.token, y.token);
  if (nama.jenis === "sama") {
    skor += POIN.namaSama;
    alasan.push("nama sama");
  } else if (nama.jenis === "mirip") {
    skor += POIN.namaMirip;
    alasan.push("nama sangat mirip (kemungkinan salah ketik)");
  } else if (nama.jenis === "terkandung") {
    skor += POIN.namaMirip;
    alasan.push("nama yang satu terkandung di nama yang lain");
  } else if (nama.jenis === "panggilan") {
    skor += POIN.namaPanggilan;
    alasan.push("kemungkinan nama panggilan");
  } else if (x.nama && y.nama) {
    skor += POIN.namaBeda;
    alasan.push("nama berbeda");
  }

  if (x.wilayah === y.wilayah) {
    skor += POIN.wilayahSama;
    alasan.push("desa & kelompok sama");
  } else {
    skor += POIN.wilayahBeda;
    alasan.push("desa/kelompok berbeda");
  }

  if (x.perangkat && x.perangkat === y.perangkat) {
    if (x.perangkatUmum) alasan.push("perangkat sama, tetapi dipakai banyak responden (tidak dihitung)");
    else {
      skor += POIN.perangkatSama;
      alasan.push("perangkat & browser sama");
    }
  }

  if (x.hp && y.hp) {
    if (x.hp === y.hp) {
      skor += POIN.hpSama;
      alasan.push("nomor HP sama");
    } else {
      skor += POIN.hpBeda;
      alasan.push("nomor HP berbeda");
    }
  }
  return { skor, alasan };
}

/** Tandai perangkat yang dipakai lebih dari `BATAS_PERANGKAT_UMUM` nama berbeda. */
function tandaiPerangkatUmum(fitur: Fitur[]) {
  const nama = new Map<string, Set<string>>();
  for (const f of fitur) if (f.perangkat) nama.set(f.perangkat, (nama.get(f.perangkat) ?? new Set()).add(f.nama));
  for (const f of fitur) f.perangkatUmum = (nama.get(f.perangkat)?.size ?? 0) > BATAS_PERANGKAT_UMUM;
}

/** Skor & alasan untuk satu pasangan respons; `semua` = seluruh respons (untuk menilai perangkat umum). */
export function nilaiPasangan(x: BarisRespons, y: BarisRespons, semua: readonly BarisRespons[] = [x, y]): { skor: number; alasan: string[] } {
  const fitur = semua.map(siapkanFitur);
  tandaiPerangkatUmum(fitur);
  const cari = (b: BarisRespons) => fitur.find((f) => f.baris.id === b.id) ?? siapkanFitur(b);
  return skorFitur(cari(x), cari(y));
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

/** Kunci satu pasangan isian (urut, sama dengan event_bukan_ganda: respons_a < respons_b). */
export function kunciPasangan(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Cari gugus kemungkinan isian ganda. Pasangan di `bukanGanda` (kunci dari
 * `kunciPasangan`, sudah ditandai pengembang "bukan orang yang sama")
 * dilewati. Supaya ringan, pasangan hanya dibandingkan bila sekelompok (desa + kelompok sama) atau nomor HP-nya
 * sama (mis. salah memilih desa); tidak semua respons saling dibandingkan.
 */
export function cariGanda(baris: readonly BarisRespons[], bukanGanda: ReadonlySet<string> = new Set()): GugusGanda[] {
  const fitur = baris.map(siapkanFitur);
  tandaiPerangkatUmum(fitur);
  const blok = new Map<string, Fitur[]>();
  const masuk = (k: string, f: Fitur) => blok.set(k, [...(blok.get(k) ?? []), f]);
  for (const f of fitur) {
    masuk(`w:${f.wilayah}`, f);
    if (f.hp) masuk(`hp:${f.hp}`, f);
  }

  const sudah = new Set<string>();
  const pasangan: PasanganGanda[] = [];
  for (const isi of blok.values()) {
    for (let i = 0; i < isi.length; i++) {
      for (let j = i + 1; j < isi.length; j++) {
        const [x, y] = [isi[i], isi[j]];
        const kunci = kunciPasangan(x.baris.id, y.baris.id);
        if (sudah.has(kunci) || bukanGanda.has(kunci)) continue;
        sudah.add(kunci);
        const { skor, alasan } = skorFitur(x, y);
        if (skor < AMBANG_MUNGKIN) continue;
        pasangan.push({ a: x.baris.id, b: y.baris.id, skor, tingkat: skor >= AMBANG_SANGAT ? "sangat mungkin" : "mungkin", alasan });
      }
    }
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

/** Cara setiap jawaban yang berbeda disatukan (untuk ditampilkan sebelum menggabungkan). */
export type CaraGabung = "terbaru" | "keduanya" | "lebih lengkap";

const PEMISAH_TEKS = " | ";
/** Keahlian dipisah koma, supaya tetap terhitung per butir di daftar keahlian. */
const pemisahTeks = (k: string) => (k === "keahlian" ? ", " : PEMISAH_TEKS);

/** Pertanyaan teks bebas yang isinya disimpan keduanya (bukan data tunggal seperti gelar/jurusan). */
function teksDisimpanKeduanya(k: string): boolean {
  if (k.endsWith("_lainnya")) return true;
  const p = semuaPertanyaan().find((q) => q.key === k);
  return p?.jenis === "teks" && p.max >= 200;
}

function pertanyaanBanyak(k: string) {
  const p = semuaPertanyaan().find((q) => q.key === k);
  return p?.jenis === "banyak" ? p : null;
}

/** Cara kunci `k` disatukan bila isinya berbeda. */
export function caraGabung(k: string, a: Jawaban, b: Jawaban): CaraGabung {
  if (k === "nama") return "lebih lengkap";
  if (Array.isArray(a[k]) && Array.isArray(b[k])) return "keduanya";
  if (typeof a[k] === "string" && typeof b[k] === "string" && teksDisimpanKeduanya(k)) return "keduanya";
  return "terbaru";
}

/**
 * Gabungkan seluruh isian orang yang sama tanpa membuang isinya (Reno,
 * 14 Des 2026). `isian` diurutkan dari yang terlama; isian terbaru menjadi
 * dasar.
 *   - Bagian yang kosong di isian terbaru diisi dari isian lain.
 *   - Pilihan ganda: semua pilihan dari semua isian (opsi eksklusif seperti
 *     "Tidak ada" dibuang bila ada pilihan lain).
 *   - Teks bebas (masukan, keahlian, isian "lainnya"): semua isi disimpan,
 *     dipisah " | ".
 *   - Pilihan tunggal, skala, matriks, gelar, jurusan: isian terbaru yang
 *     dihitung.
 *   - Nama: yang paling lengkap.
 * Isian aslinya tetap tersimpan utuh di database (arsip), jadi tidak ada
 * jawaban yang hilang.
 */
export function gabungJawaban(isian: readonly Jawaban[]): Jawaban {
  if (!isian.length) return {};
  const terbaru = isian[isian.length - 1];
  const hasil: Jawaban = { ...terbaru };
  /** Kunci yang diisi dari isian lama (bukan dari isian terbaru). */
  const dariLama = new Set<string>();
  for (const lain of isian.slice(0, -1).reverse()) {
    for (const [k, v] of Object.entries(lain)) {
      if (kosong(v)) continue;
      const kini = hasil[k];
      if (kosong(kini)) {
        hasil[k] = v;
        dariLama.add(k);
        continue;
      }
      if (k === "nama") {
        if (rapikanNama(v).length > rapikanNama(kini).length) hasil.nama = v;
        continue;
      }
      if (k === "penilaian_pengajian" && typeof kini === "object" && typeof v === "object" && !Array.isArray(v)) {
        hasil[k] = { ...(v as object), ...(kini as object) };
        continue;
      }
      const cara = caraGabung(k, hasil, lain);
      if (cara !== "keduanya") continue;
      if (Array.isArray(kini) && Array.isArray(v)) {
        let semua = [...new Set([...(v as unknown[]), ...(kini as unknown[])])];
        const eksklusif = pertanyaanBanyak(k)?.eksklusif;
        if (eksklusif && semua.length > 1) semua = semua.filter((o) => o !== eksklusif);
        hasil[k] = semua;
      } else if (typeof kini === "string" && typeof v === "string") {
        const pisah = pemisahTeks(k);
        const bagian = [...v.split(pisah.trim()), ...kini.split(pisah.trim())].map((t) => t.trim()).filter(Boolean);
        hasil[k] = [...new Map(bagian.map((t) => [t.toLowerCase(), t])).values()].join(pisah);
      }
    }
  }
  rapikanSesuaiJenjang(hasil, terbaru, dariLama);
  // Nomor WhatsApp hanya disimpan bila bersedia terlibat (sama dengan validasi isian).
  if (!BERSEDIA_TERLIBAT.includes(teks(hasil.kesediaan_terlibat))) hasil.whatsapp = null;
  return hasil;
}

/**
 * Supaya jawaban gabungan tidak "bingung": bila isian lama berasal dari
 * jenjang atau jenis kelamin yang berbeda (mis. dulu pelajar, sekarang
 * kerja), pertanyaan & opsi yang tidak berlaku lagi untuk jawaban terbaru
 * tidak ikut dibawa dari isian lama, sehingga satu orang tidak terhitung
 * di bagian pelajar sekaligus usia mandiri. Yang berasal dari isian
 * terbaru, dan nilai lama yang tidak dikenal kuesioner versi ini, dibiarkan.
 * Isi aslinya tetap ada di arsip.
 */
function rapikanSesuaiJenjang(hasil: Jawaban, terbaru: Jawaban, dariLama: Set<string>) {
  const berlaku = new Set(
    langkahTampil(hasil)
      .flatMap((l) => pertanyaanTampil(l, hasil))
      .flatMap((p) => (p.jenis === "wilayah" ? [] : [p.key])),
  );
  for (const p of semuaPertanyaan()) {
    if (!berlaku.has(p.key)) {
      for (const k of [p.key, `${p.key}_lainnya`]) if (dariLama.has(k)) delete hasil[k];
      continue;
    }
    if (p.jenis !== "banyak" || !Array.isArray(hasil[p.key])) continue;
    const dikenal = new Set(p.opsi.map((o) => o.nilai));
    const sah = new Set(opsiTampil(p.opsi, hasil).map((o) => o.nilai));
    const milikTerbaru = new Set(Array.isArray(terbaru[p.key]) ? (terbaru[p.key] as unknown[]).map(teks) : []);
    const pilih = (hasil[p.key] as unknown[]).filter((o) => milikTerbaru.has(teks(o)) || !dikenal.has(teks(o)) || sah.has(teks(o)));
    hasil[p.key] = pilih;
    if (p.lainnya && !pilih.includes(p.lainnya) && dariLama.has(`${p.key}_lainnya`)) delete hasil[`${p.key}_lainnya`];
  }
}
