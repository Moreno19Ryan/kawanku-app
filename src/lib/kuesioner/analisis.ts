/**
 * Analisis kuesioner untuk laporan PDF (/cetak/kuesioner/[slug]) beserta
 * "Catatan Asisten KawanKu". Murni (tanpa I/O) dan hanya menghasilkan
 * angka gabungan: nama, nomor WhatsApp, dan jawaban per orang tidak keluar
 * dari sini (teks bebas dikembalikan tanpa identitas).
 *
 * Cara yang dipakai (dihitung di server sendiri, tanpa layanan AI berbayar):
 * - struktur data: peta frekuensi, himpunan, kemunculan bersama;
 * - algoritma: pemilihan waktu rakus (greedy set cover), pengurutan;
 * - statistika dasar: proporsi + selang Wilson 95%, rata-rata, median,
 *   korelasi peringkat Spearman, uji eksak Fisher, koreksi
 *   Benjamini–Hochberg (pola kebetulan tersaring);
 * - Importance–Performance Analysis (Martilla & James) dengan kepentingan
 *   turunan: aspek yang paling berkaitan dengan kehadiran tapi nilainya
 *   rendah = prioritas perbaikan;
 * - segmentasi: yang "kadang-kadang hadir" dibandingkan dengan yang rutin
 *   (kelompok yang paling dekat untuk diajak lebih rutin);
 * - TURF (total unduplicated reach) rakus untuk waktu & format;
 * - analisis tematik jawaban terbuka berbasis kamus (`./tema`);
 * - aturan: "jika A maka B" (support, confidence, lift, q ≤ 0,1).
 */
import { DESA_BEKASI_TIMUR, TOTAL_KELOMPOK, kelompokDesa } from "@/config/wilayah-bekasi-timur";
import type { Temuan } from "@/lib/asisten/catatan";
import { aturanAsosiasi, cakupanRakus } from "@/lib/matematika/logika";
import { desimal, kekuatan, korelasiSpearman, kuantil, rataRata, ringkas, selangWilson, ujiFisher, type Ringkasan } from "@/lib/matematika/statistik";
import { adaKataKasar } from "@/lib/teks/kata-kasar";
import { daftarTeksBebas, hitungOpsi, namaDesa, namaKelompok, type BarisRespons } from "./rekap";
import { hitungTema } from "./tema";
import { LAINNYA, LANGKAH, TIDAK_ADA_KENDALA, jenjangDari, type Jawaban, type Jenjang } from "./usia-mandiri";

/** Di bawah jumlah ini, pola "jika … maka …" dan perbandingan tidak ditampilkan. */
export const MINIMAL_ANALISIS = 10;

const teks = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const daftar = (v: unknown): string[] => (Array.isArray(v) ? v.map(teks).filter(Boolean) : v ? [teks(v)] : []);
const persen = (v: number) => `${desimal(v * 100)}%`;
const pr = (v: number) => `${desimal(v)}%`;

export type BarisOpsi = { label: string; jumlah: number; persen: number; bawah: number | null; atas: number | null };
export type TabelPertanyaan = {
  no: string;
  key: string;
  label: string;
  jenis: "pilihan" | "banyak";
  petunjuk?: string;
  /** Jumlah responden yang menjawab pertanyaan ini. */
  n: number;
  baris: BarisOpsi[];
};
export type StatSkala = { key: string; label: string; ringkas: Ringkasan; sebaran: number[] };

export type AnalisisKuesioner = {
  n: number;
  pertama: string | null;
  terakhir: string | null;
  jumlahDesa: number;
  kelompokTerwakili: number;
  totalKelompok: number;
  /** Bagian responden yang hadir hampir selalu/sering (0..1), null bila kosong. */
  hadirRutin: number | null;
  profil: TabelPertanyaan[];
  pertanyaan: TabelPertanyaan[];
  kesiapan: StatSkala | null;
  penilaian: StatSkala[];
  wilayah: { desa: string; jumlah: number }[];
  /**
   * Bila semua responden dari satu desa: jumlah per kelompok (semua kelompok
   * desa itu, termasuk yang belum mengisi = 0). Null bila lebih dari satu desa.
   */
  perKelompok: { desa: string; kelompok: { kelompok: string; jumlah: number }[] } | null;
  /** Jumlah responden per jenjang (`jenjangDari`). */
  perJenjang: Record<Jenjang, number>;
  /** Jawaban terbuka tanpa nama; teks yang sama digabung; masukan tentang pengurus tidak ikut. */
  teksBebas: { label: string; isi: { teks: string; jumlah: number }[]; total: number }[];
  /** Keahlian per butir (sudah digabung) & jumlah responden yang mengisi. */
  keahlian: { isi: { teks: string; jumlah: number }[]; responden: number };
  /** Jumlah jawaban terbuka yang menyangkut pengurus (disaring dari teksBebas). */
  masukanPengurus: number;
  /** Jumlah jawaban terbuka yang memuat kata kasar (tidak dikutip). */
  isianKasar: number;
  catatan: Temuan[];
};

/** Frekuensi hadir → skor 5 (hampir selalu) s.d. 1 (hampir tidak pernah). */
export const SKOR_HADIR: Record<string, number> = {
  "Hampir selalu": 5,
  Sering: 4,
  "Kadang-kadang": 3,
  Jarang: 2,
  "Hampir tidak pernah": 1,
};

const PROFIL = new Set(["usia", "jenis_kelamin", "kegiatan"]);

type PertanyaanOpsi = { no: string; key: string; label: string; jenis: "pilihan" | "banyak"; petunjuk?: string; opsi: { nilai: string; untuk?: Jenjang; syarat?: unknown }[] };
type PertanyaanMatriks = { key: string; baris: { nilai: string; label: string }[] };

const semua = () => LANGKAH.flatMap((l) => l.pertanyaan);

function pertanyaanOpsi(): PertanyaanOpsi[] {
  return semua().flatMap((p) => (p.jenis === "pilihan" || p.jenis === "banyak" ? [p] : []));
}

function matriksPenilaian(): PertanyaanMatriks | null {
  return semua().flatMap((p) => (p.jenis === "matriks" ? [p] : []))[0] ?? null;
}

function nilaiSkala(v: unknown): number | null {
  return Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5 ? (v as number) : null;
}

/** "Kegiatan: Kerja shift" → "kegiatan Kerja shift". */
const frasa = (s: string) => s.replace(/^([^:]+): /, (_, a: string) => `${a.toLowerCase()} `);

const urutan = (opsi: string[], label: string) => (opsi.includes(label) ? opsi.indexOf(label) : opsi.length);

/** Isian teks bebas yang direkap seperti pilihan (ejaan berbeda digabung). */
const TEKS_TABEL = new Set(["gelar", "jurusan"]);

/** Kunci penggabung: huruf kecil, tanpa spasi & titik ("s.kom" = "S. Kom."). */
const kunciTeks = (t: string) => t.toLowerCase().replace(/[\s.,]/g, "");

function tabelTeks(
  baris: BarisRespons[],
  p: { no: string; key: string; label: string; baku?: (t: string) => string },
): TabelPertanyaan {
  const kelompok = new Map<string, Map<string, number>>();
  for (const b of baris) {
    const asli = teks(b.answers[p.key]);
    if (!asli) continue;
    // Bentuk baku (daftar gelar/jurusan) dulu, lalu sisa beda ejaan digabung lewat kunci.
    const t = p.baku ? p.baku(asli) : asli;
    const k = kunciTeks(t);
    const m = kelompok.get(k) ?? new Map<string, number>();
    m.set(t, (m.get(t) ?? 0) + 1);
    kelompok.set(k, m);
  }
  const n = [...kelompok.values()].reduce((x, m) => x + [...m.values()].reduce((a, c) => a + c, 0), 0);
  const isi = [...kelompok.values()]
    .map((m) => {
      // Bentuk yang paling sering dipakai menjadi label.
      const [label] = [...m].sort((a, b) => b[1] - a[1])[0];
      const jumlah = [...m.values()].reduce((a, c) => a + c, 0);
      const ci = selangWilson(jumlah, n);
      return { label, jumlah, persen: n ? Math.round((jumlah / n) * 1000) / 10 : 0, bawah: ci?.bawah ?? null, atas: ci?.atas ?? null };
    })
    .sort((a, b) => b.jumlah - a.jumlah || a.label.localeCompare(b.label));
  return { no: p.no, key: p.key, label: p.label, jenis: "pilihan", petunjuk: "Diisi sendiri; ejaan yang sama digabung", n, baris: isi };
}

function tabel(baris: BarisRespons[], p: PertanyaanOpsi): TabelPertanyaan {
  const menjawab = baris.filter((b) => daftar(b.answers[p.key]).length > 0);
  const n = menjawab.length;
  // Opsi khusus satu jenjang hanya ditampilkan bila ada responden jenjang itu.
  const jenjang = new Set(menjawab.map((b) => jenjangDari(b.answers)));
  const opsi = p.opsi.filter((o) => !o.untuk || jenjang.has(o.untuk)).map((o) => o.nilai);
  // Opsi bersyarat (mis. khusus laki-laki/perempuan) hanya ditampilkan bila ada yang memilih.
  const bersyarat = new Set(p.opsi.filter((o) => o.syarat).map((o) => o.nilai));
  return {
    no: p.no,
    key: p.key,
    label: p.label,
    jenis: p.jenis,
    petunjuk: p.petunjuk,
    n,
    baris: hitungOpsi(menjawab, p.key, opsi)
      .filter((h) => (opsi.includes(h.label) && !bersyarat.has(h.label)) || h.jumlah > 0)
      // Pilihan tunggal sering berurutan (usia, frekuensi): ikuti urutan
      // opsi. Pilihan ganda tetap urut terbanyak.
      .sort((x, y) => (p.jenis === "pilihan" ? urutan(opsi, x.label) - urutan(opsi, y.label) : 0))
      .map((h) => {
        const ci = selangWilson(h.jumlah, n);
        return { ...h, bawah: ci?.bawah ?? null, atas: ci?.atas ?? null };
      }),
  };
}

function statSkala(key: string, label: string, nilai: (number | null)[]): StatSkala {
  const sah = nilai.filter((v): v is number => v != null);
  return { key, label, ringkas: ringkas(sah), sebaran: [1, 2, 3, 4, 5].map((s) => sah.filter((v) => v === s).length) };
}

const WIB = "Asia/Jakarta";
const hariWib = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: WIB });
const jamWib = (iso: string) => Number(new Date(iso).toLocaleString("en-GB", { timeZone: WIB, hour: "2-digit", hour12: false })) % 24;

// Kata umum yang tidak bermakna untuk peta kata kunci teks bebas.
const KATA_UMUM = new Set(
  (
    "yang dan di ke dari untuk dengan ini itu ada lebih agar supaya biar juga atau karena jadi bisa akan sudah " +
    "belum tidak tak ga gak nggak enggak sih aja saja lagi kalau kalo pada para dalam oleh sama serta namun tapi " +
    "tetapi saya aku kita kami kamu mereka nya dong deh ya iya mau ingin pengen banget sangat sekali kurang " +
    "hal semua setiap tiap masih harus perlu bikin buat dia an kak mas mbak"
  ).split(" "),
);

/** Peta frekuensi kata (≥ 4 huruf, tanpa kata umum) yang muncul di ≥ 2 jawaban. */
export function kataKunci(isi: string[], batas = 8): { kata: string; jumlah: number }[] {
  const peta = new Map<string, number>();
  for (const t of isi) {
    const kata = new Set(
      t
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z\s]/g, " ")
        .split(/\s+/)
        .filter((k) => k.length >= 4 && !KATA_UMUM.has(k)),
    );
    for (const k of kata) peta.set(k, (peta.get(k) ?? 0) + 1);
  }
  return [...peta.entries()]
    .filter(([, j]) => j >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, batas)
    .map(([kata, jumlah]) => ({ kata, jumlah }));
}

/** Gabungkan teks yang sama (huruf kecil, spasi & tanda baca akhir dirapikan); urut terbanyak. */
export function gabungTeks(isi: string[]): { teks: string; jumlah: number }[] {
  const peta = new Map<string, { teks: string; jumlah: number }>();
  for (const t of isi) {
    const k = t.toLowerCase().replace(/\s+/g, " ").replace(/[.!?,\s]+$/, "").trim();
    if (!k) continue;
    const ada = peta.get(k);
    if (ada) ada.jumlah++;
    else peta.set(k, { teks: t.trim(), jumlah: 1 });
  }
  return [...peta.values()].sort((a, b) => b.jumlah - a.jumlah || a.teks.localeCompare(b.teks));
}

/**
 * Keahlian yang diketik responden, dipecah per butir (koma, titik koma,
 * garis miring, "&", "dan") lalu digabung yang sama (huruf kecil).
 */
export function daftarKeahlian(baris: BarisRespons[]): { teks: string; jumlah: number }[] {
  const butir = baris.flatMap((b) =>
    teks(b.answers.keahlian)
      .split(/[,;/&\n]+|\s+dan\s+/i)
      .map((x) => x.trim().replace(/[.!]+$/, ""))
      .filter((x) => x.length >= 2 && !BUKAN_KEAHLIAN.test(x) && !adaKataKasar(x))
      .map((x) => SAMA_KEAHLIAN[x.toLowerCase()] ?? x),
  );
  return gabungTeks(butir.map((x) => x.charAt(0).toUpperCase() + x.slice(1)));
}

/** Ejaan berbeda untuk keahlian yang sama (huruf kecil → bentuk baku). */
const SAMA_KEAHLIAN: Record<string, string> = {
  memasak: "Masak",
  design: "Desain",
  "design grafis": "Desain grafis",
  "edit video": "Editing video",
  "video editing": "Editing video",
  "editing video": "Editing video",
  english: "Bahasa Inggris",
  "bahasa inggris": "Bahasa Inggris",
  photography: "Fotografi",
  fotografer: "Fotografi",
  "master of ceremony": "MC",
};
/** Isian kosong/candaan yang bukan keahlian. */
const BUKAN_KEAHLIAN = /^(-+|tidak ada|belum ada|tidak tahu|gak tau|ga tau|makan|tidur|rebahan)$/i;

/**
 * Jawaban terbuka yang menyangkut pengurus/dapukan (mis. usul mengganti
 * ketua). Laporan ini juga diolah pengurus desa & kelompok, jadi jawaban
 * seperti ini tidak dikutip di slide maupun laporan desa/kelompok; hanya
 * laporan lengkap tingkat daerah yang memuatnya (tanpa kelompok). Sengaja
 * condong menyaring berlebih.
 */
export function menyangkutPengurus(t: string): boolean {
  return /\b(ketua|ketum|kadep|pengurus|kepengurusan|dewan|penerobos|pembina|koordinator|korda|wakil|sekretaris|bendahara|dapukan)\b/i.test(t);
}

/** Sapaan yang biasanya diikuti nama orang. */
const SAPAAN = "mas|mbak|mba|kak|ka|bang|abang|teh|aa|akh|ukh|ukhti|akhi|pak|bapak|bu|ibu|ust|ustadz|ustaz|ustadzah|ustazah|om|tante|dek|adik"
  .split("|")
  .map((s) => `[${s[0].toUpperCase()}${s[0]}]${s.slice(1)}`)
  .join("|");
/** Bagian nama yang juga nama wilayah/kata umum: tidak disamarkan sendirian. */
const BUKAN_NAMA = new Set(
  [...DESA_BEKASI_TIMUR.flatMap((d) => d.nama.toLowerCase().split(" ")), "desa", "kelompok", "yang", "dan", "untuk", "dengan", "muda", "mudi"],
);
/**
 * Kata umum (sering di jawaban) yang juga dipakai sebagai nama orang: hanya
 * disamarkan bila ditulis berhuruf kapital ("Faqih"), supaya "alim, faqih,
 * rukun" tidak ikut menjadi "(nama)".
 */
const KATA_UMUM_NAMA = new Set(
  (
    "alim faqih faham paham sholih sholihah soleh saleh amanah amin rukun kompak budi luhur jujur sabar ikhlas " +
    "syukur rahmat hidayah iman ilmu nur cahaya putra putri indah bahagia mulia fajar bintang lestari wahyu " +
    "berkah barokah damai setia cinta sehat adil bijak teguh tegar kuat ayu bagus gagah harapan mutiara embun " +
    "pelangi surya intan permata mega langit bumi salam aman rizki rezeki sejahtera makmur"
  ).split(" "),
);
/** Huruf pembentuk kata (termasuk huruf beraksen & apostrof dalam nama). */
const HURUF = "A-Za-zÀ-ÖØ-öø-ÿ'";

/**
 * Penyamar nama di jawaban terbuka: kata yang sama dengan bagian nama
 * responden (≥ 3 huruf) dan kata sesudah sapaan ("Mas Budi") diganti
 * "(nama)". Sengaja condong menyamarkan berlebih daripada membocorkan;
 * pengecualiannya kata umum (`KATA_UMUM_NAMA`) yang ditulis huruf kecil.
 */
export function penyamarNama(nama: string[]): (t: string) => string {
  const kata = new Set<string>();
  for (const n of nama) {
    for (const k of n.toLowerCase().split(/[^a-zà-öø-ÿ']+/)) if (k.length >= 3 && !BUKAN_NAMA.has(k)) kata.add(k);
  }
  const daftarKata = [...kata].sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const reNama = daftarKata.length ? new RegExp(`(?<![${HURUF}])(?:${daftarKata.join("|")})(?![${HURUF}])`, "giu") : null;
  const reSapaan = new RegExp(`(?<![${HURUF}])(${SAPAAN})\\.?\\s+[A-ZÀ-Ö][${HURUF}]+`, "gu");
  return (t) => {
    let h = t.replace(reSapaan, (_, s: string) => `${s} (nama)`);
    if (reNama) {
      h = h.replace(reNama, (k) => (KATA_UMUM_NAMA.has(k.toLowerCase()) && k[0] === k[0].toLowerCase() ? k : "(nama)"));
    }
    return h.replace(/\(nama\)(\s+\(nama\))+/g, "(nama)");
  };
}

/** Pasangan opsi yang paling sering dipilih bersama (kemunculan bersama). */
export function pasanganTeratas(pilihan: string[][], batas = 3): { a: string; b: string; jumlah: number }[] {
  const peta = new Map<string, number>();
  for (const p of pilihan) {
    const u = [...new Set(p)].sort();
    for (let i = 0; i < u.length; i++) {
      for (let j = i + 1; j < u.length; j++) {
        const k = `${u[i]}\u0000${u[j]}`;
        peta.set(k, (peta.get(k) ?? 0) + 1);
      }
    }
  }
  return [...peta.entries()]
    .filter(([, j]) => j >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, batas)
    .map(([k, jumlah]) => {
      const [a, b] = k.split("\u0000");
      return { a, b, jumlah };
    });
}

// ---------------------------------------------------------------------
// Analisis utama
// ---------------------------------------------------------------------

export type OpsiAnalisis = {
  /** Jumlah kelompok dalam cakupan laporan (bawaan: seluruh daerah). */
  totalKelompok?: number;
  /** Nama responden yang disamarkan bila muncul di jawaban terbuka (bawaan: nama di `baris`). */
  namaDikenal?: string[];
};

export function analisisKuesioner(baris: BarisRespons[], opsi: OpsiAnalisis = {}): AnalisisKuesioner {
  const n = baris.length;
  const samar = penyamarNama(opsi.namaDikenal ?? baris.map((b) => teks(b.answers.nama)));
  const urut = [...baris].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const semuaOpsi = pertanyaanOpsi();
  const profil = semuaOpsi.filter((p) => PROFIL.has(p.key)).map((p) => tabel(baris, p));
  // Pertanyaan opsi + isian teks yang direkap (gelar, jurusan), berurutan seperti di form.
  const pertanyaan = semua()
    .flatMap((p) =>
      p.jenis === "teks" && TEKS_TABEL.has(p.key)
        ? [tabelTeks(baris, p)]
        : (p.jenis === "pilihan" || p.jenis === "banyak") && !PROFIL.has(p.key)
          ? [tabel(baris, p)]
          : [],
    );

  const perDesa = new Map<string, number>();
  const kelompok = new Set<string>();
  for (const b of baris) {
    const d = namaDesa(b.answers);
    perDesa.set(d, (perDesa.get(d) ?? 0) + 1);
    const k = namaKelompok(b.answers);
    if (k && k !== "-" && !d.endsWith("(lainnya)")) kelompok.add(`${d}|${k}`);
  }

  const kesiapanP = semua().find((p) => p.jenis === "skala");
  const kesiapan =
    kesiapanP && kesiapanP.jenis === "skala"
      ? statSkala(kesiapanP.key, kesiapanP.label, baris.map((b) => nilaiSkala(b.answers[kesiapanP.key])))
      : null;

  const mat = matriksPenilaian();
  const nilaiAspek = (a: Jawaban, k: string) => nilaiSkala((a[mat?.key ?? ""] as Record<string, unknown> | undefined)?.[k]);
  const penilaian = (mat?.baris ?? []).map((r) => statSkala(r.nilai, r.label, baris.map((b) => nilaiAspek(b.answers, r.nilai))));

  const semuaTeks = daftarTeksBebas(baris).filter((s) => s.isi.length);
  const masukanPengurus = semuaTeks.reduce((j, s) => j + s.isi.filter((x) => menyangkutPengurus(x.teks)).length, 0);
  const isianKasar = semuaTeks.reduce((j, s) => j + s.isi.filter((x) => adaKataKasar(x.teks)).length, 0);
  const teksMentah = semuaTeks
    .map((s) => ({ ...s, isi: s.isi.filter((x) => !menyangkutPengurus(x.teks) && !adaKataKasar(x.teks)) }))
    .filter((s) => s.isi.length);
  const keahlian = daftarKeahlian(baris);
  const skorHadir = baris.map((b) => SKOR_HADIR[teks(b.answers.frekuensi_hadir)]).filter((v): v is number => v != null);

  return {
    n,
    pertama: urut[0]?.created_at ?? null,
    terakhir: urut.at(-1)?.created_at ?? null,
    jumlahDesa: perDesa.size,
    kelompokTerwakili: kelompok.size,
    totalKelompok: opsi.totalKelompok ?? TOTAL_KELOMPOK,
    hadirRutin: skorHadir.length ? skorHadir.filter((s) => s >= 4).length / skorHadir.length : null,
    profil,
    pertanyaan,
    kesiapan,
    penilaian,
    wilayah: [...perDesa.entries()].map(([desa, jumlah]) => ({ desa, jumlah })).sort((a, b) => b.jumlah - a.jumlah),
    perJenjang: {
      pelajar: baris.filter((b) => jenjangDari(b.answers) === "pelajar").length,
      mandiri: baris.filter((b) => jenjangDari(b.answers) === "mandiri").length,
    },
    perKelompok: opsi.totalKelompok === 1 ? null : hitungPerKelompok(baris, perDesa),
    teksBebas: teksMentah.map((s) => ({ label: s.label, isi: gabungTeks(s.isi.map((x) => samar(x.teks))), total: s.isi.length })),
    keahlian: { isi: keahlian.map((k) => ({ ...k, teks: samar(k.teks) })), responden: baris.filter((b) => teks(b.answers.keahlian)).length },
    masukanPengurus,
    isianKasar,
    catatan: susunCatatan({
      baris,
      urut,
      pertanyaan,
      penilaian,
      kesiapan,
      // Keahlian tidak ikut kata kunci (dicatat tersendiri).
      teksBebas: teksMentah.filter((s) => !s.label.startsWith("Skill")).flatMap((s) => s.isi.map((x) => samar(x.teks))),
      keahlian,
      nilaiAspek,
      aspek: mat?.baris ?? [],
    }),
  };
}

/** Jumlah responden per kelompok bila semuanya dari satu desa terdaftar. */
function hitungPerKelompok(baris: BarisRespons[], perDesa: Map<string, number>): AnalisisKuesioner["perKelompok"] {
  if (perDesa.size !== 1) return null;
  const desa = [...perDesa.keys()][0];
  const daftar = kelompokDesa(desa);
  if (!daftar.length) return null;
  const jumlah = new Map(daftar.map((k) => [k, 0]));
  for (const b of baris) {
    const k = namaKelompok(b.answers) || "-";
    jumlah.set(k, (jumlah.get(k) ?? 0) + 1);
  }
  return {
    desa,
    kelompok: [...jumlah.entries()]
      .map(([kelompok, j]) => ({ kelompok: kelompok === "-" ? "Tanpa kelompok" : kelompok, jumlah: j }))
      .sort((a, b) => a.kelompok.localeCompare(b.kelompok, "id", { numeric: true })),
  };
}

// ---------------------------------------------------------------------
// Catatan Asisten KawanKu
// ---------------------------------------------------------------------

type Bahan = {
  baris: BarisRespons[];
  urut: BarisRespons[];
  pertanyaan: TabelPertanyaan[];
  penilaian: StatSkala[];
  kesiapan: StatSkala | null;
  teksBebas: string[];
  keahlian: { teks: string; jumlah: number }[];
  nilaiAspek: (a: Jawaban, k: string) => number | null;
  aspek: { nilai: string; label: string }[];
};

function susunCatatan(b: Bahan): Temuan[] {
  const hasil: Temuan[] = [];
  const n = b.baris.length;
  if (!n) return hasil;
  const cari = (key: string) => b.pertanyaan.find((p) => p.key === key);
  const pilihan = (key: string, buang: string[] = []) => b.baris.map((r) => daftar(r.answers[key]).filter((x) => !buang.includes(x)));
  const skor = (r: BarisRespons) => SKOR_HADIR[teks(r.answers.frekuensi_hadir)];

  // Statistika: kehadiran rutin.
  const hadir = cari("frekuensi_hadir");
  if (hadir?.n) {
    const rutin = hadir.baris.filter((r) => r.label === "Hampir selalu" || r.label === "Sering").reduce((s, r) => s + r.jumlah, 0);
    const p = rutin / hadir.n;
    const ci = selangWilson(rutin, hadir.n);
    hasil.push({
      nada: p >= 0.5 ? "baik" : "perhatian",
      judul: `${persen(p)} hadir rutin`,
      isi:
        `${rutin} dari ${hadir.n} responden hadir hampir selalu atau sering dalam 3 bulan terakhir` +
        (ci && hadir.n >= 5 ? ` (perkiraan untuk seluruh muda-mudi: ${persen(ci.bawah)}–${persen(ci.atas)}).` : "."),
      cara: "statistika",
    });
  }

  // Statistika: kendala terbesar.
  const kendala = cari("kendala_hadir");
  const kendalaAtas = kendala?.baris.find((r) => r.jumlah && r.label !== LAINNYA);
  if (kendala?.n && kendalaAtas) {
    hasil.push({
      nada: "perhatian",
      judul: `Kendala terbesar: ${kendalaAtas.label.toLowerCase()}`,
      isi:
        `Dipilih ${pr(kendalaAtas.persen)} responden` +
        (kendalaAtas.bawah != null && kendala.n >= 5 ? ` (perkiraan ${persen(kendalaAtas.bawah)}–${persen(kendalaAtas.atas!)}).` : "."),
      cara: "statistika",
    });
  }

  // Struktur data: kendala yang sering bersamaan.
  const pasKendala = pasanganTeratas(pilihan("kendala_hadir", [LAINNYA]), 2);
  if (pasKendala.length) {
    hasil.push({
      nada: "perhatian",
      judul: "Kendala yang sering datang bersamaan",
      isi: pasKendala.map((p) => `“${p.a}” dengan “${p.b}” (${p.jumlah} responden)`).join("; ") + ". Menangani satu bisa ikut meringankan yang lain.",
      cara: "struktur data",
    });
  }

  // Importance–Performance Analysis. Kinerja = rata-rata nilai aspek;
  // kepentingan = keterkaitan (Spearman) nilai aspek dengan kehadiran,
  // diturunkan dari data, bukan ditanyakan. Kuadran dibagi median:
  // keterkaitan tinggi & nilai rendah = prioritas perbaikan; keterkaitan
  // tinggi & nilai tinggi = pertahankan.
  const ipa =
    n >= MINIMAL_ANALISIS
      ? b.aspek
          .map((a) => {
            const pas = b.baris
              .map((r) => [b.nilaiAspek(r.answers, a.nilai), skor(r) ?? null] as const)
              .filter((x): x is readonly [number, number] => x[0] != null && x[1] != null);
            const rutin = (xs: (readonly [number, number])[]) => (xs.length >= 3 ? xs.filter((x) => x[1] >= 4).length / xs.length : null);
            return {
              label: a.label,
              r: korelasiSpearman(
                pas.map((x) => x[0]),
                pas.map((x) => x[1]),
              ),
              kinerja: rataRata(pas.map((x) => x[0])),
              rutinTinggi: rutin(pas.filter((x) => x[0] >= 4)),
              rutinRendah: rutin(pas.filter((x) => x[0] <= 2)),
            };
          })
          .filter((x): x is typeof x & { r: number; kinerja: number } => x.r != null && x.kinerja != null)
      : [];
  if (ipa.length >= 2) {
    const medR = kuantil(ipa.map((x) => x.r), 0.5)!;
    const medK = kuantil(ipa.map((x) => x.kinerja), 0.5)!;
    const bandingRutin = (x: (typeof ipa)[number]) =>
      x.rutinTinggi != null && x.rutinRendah != null
        ? ` Yang menilainya baik (4–5): ${persen(x.rutinTinggi)} hadir rutin; yang menilainya kurang (1–2): ${persen(x.rutinRendah)}.`
        : "";
    const prioritas = ipa.filter((x) => x.r >= medR && x.kinerja <= medK && x.r >= 0.1).sort((x, y) => y.r - x.r || x.kinerja - y.kinerja)[0];
    if (prioritas) {
      hasil.push({
        nada: "saran",
        judul: `Prioritas perbaikan: “${prioritas.label}”`,
        isi: `Keterkaitannya dengan kehadiran ${kekuatan(prioritas.r)}, tetapi nilainya ${desimal(prioritas.kinerja, 2)} dari 5 (di bawah aspek lain).${bandingRutin(prioritas)} Memperbaiki aspek ini paling berpeluang menaikkan kehadiran.`,
        cara: "statistika",
      });
    }
    const pertahankan = ipa.filter((x) => x.r >= medR && x.kinerja > medK && x !== prioritas).sort((x, y) => y.kinerja - x.kinerja)[0];
    if (pertahankan) {
      hasil.push({
        nada: "baik",
        judul: `Pertahankan: “${pertahankan.label}”`,
        isi: `Nilainya ${desimal(pertahankan.kinerja, 2)} dari 5, termasuk yang tertinggi${pertahankan.r >= 0.3 ? `, dan keterkaitannya dengan kehadiran ${kekuatan(pertahankan.r)}` : ""}. Kekuatan yang sudah dirasakan; layak dipertahankan.`,
        cara: "statistika",
      });
    }
  } else {
    const aspek = b.penilaian.filter((p) => p.ringkas.rataRata != null).sort((x, y) => x.ringkas.rataRata! - y.ringkas.rataRata!);
    if (aspek.length && aspek[0].ringkas.rataRata! < 3.5) {
      hasil.push({
        nada: "perhatian",
        judul: `Nilai terendah: “${aspek[0].label}”`,
        isi: `Rata-rata ${desimal(aspek[0].ringkas.rataRata!, 2)} dari 5. Ini prioritas perbaikan pengajian kelompok.`,
        cara: "statistika",
      });
    }
  }

  // Segmentasi: yang kadang-kadang hadir adalah kelompok yang paling dekat
  // untuk diajak lebih rutin. Bandingkan dengan yang sudah rutin (uji
  // Fisher), lalu cari waktu yang paling menjangkau mereka (TURF rakus).
  const kadang = b.baris.filter((r) => skor(r) === 3);
  const sudahRutin = b.baris.filter((r) => (skor(r) ?? 0) >= 4);
  if (n >= MINIMAL_ANALISIS && kadang.length >= 5 && sudahRutin.length >= 5) {
    const bagian = (rs: BarisRespons[], key: string, o: string) => rs.filter((r) => daftar(r.answers[key]).includes(o)).length;
    const khas = (key: string) => {
      const opsi = [...new Set(kadang.flatMap((r) => daftar(r.answers[key])))].filter((o) => o !== LAINNYA);
      return opsi
        .map((o) => {
          const a = bagian(kadang, key, o);
          const c = bagian(sudahRutin, key, o);
          return { o, pk: a / kadang.length, pr: c / sudahRutin.length, p: ujiFisher(a, kadang.length - a, c, sudahRutin.length - c) };
        })
        .filter((x) => x.pk - x.pr >= 0.1 && x.p <= 0.1)
        .sort((x, y) => x.p - y.p)[0];
    };
    const kendalaKhas = khas("kendala_hadir");
    const waktuK = cakupanRakus(
      kadang.map((r) => daftar(r.answers.waktu_memungkinkan)),
      2,
    );
    const jawabWaktu = kadang.filter((r) => daftar(r.answers.waktu_memungkinkan).length).length;
    const formatK = [...new Set(kadang.flatMap((r) => daftar(r.answers.format_diminati)))]
      .map((o) => ({ o, j: bagian(kadang, "format_diminati", o) }))
      .sort((x, y) => y.j - x.j)[0];
    const bagianIsi = [
      kendalaKhas
        ? `Dibanding yang sudah rutin, lebih banyak terkendala “${kendalaKhas.o.toLowerCase()}” (${persen(kendalaKhas.pk)} berbanding ${persen(kendalaKhas.pr)}).`
        : "",
      waktuK.length >= 2 && jawabWaktu
        ? `Waktu “${waktuK[0].opsi}” dan “${waktuK[1].opsi}” menjangkau ${persen(waktuK[1].total / jawabWaktu)} dari mereka.`
        : "",
      formatK ? `Format yang paling mereka minati: “${formatK.o}” (${persen(formatK.j / kadang.length)}).` : "",
    ].filter(Boolean);
    hasil.push({
      nada: "saran",
      judul: `Sasaran utama: ${kadang.length} responden yang kadang-kadang hadir`,
      isi: `Kelompok ini paling dekat untuk diajak lebih rutin. ${bagianIsi.join(" ")}`.trim(),
      cara: "statistika",
    });
  }

  // Algoritma: kombinasi waktu terbaik.
  const waktu = pilihan("waktu_memungkinkan");
  const menjawabWaktu = waktu.filter((w) => w.length).length;
  const cakup = cakupanRakus(waktu, 3);
  if (cakup.length >= 2 && menjawabWaktu) {
    const dua = cakup[1];
    hasil.push({
      nada: "saran",
      judul: `Pilih waktu “${cakup[0].opsi}” dan “${dua.opsi}”`,
      isi:
        `Dua waktu ini bersama-sama menjangkau ${dua.total} dari ${menjawabWaktu} responden (${persen(dua.total / menjawabWaktu)}).` +
        (cakup[2] ? ` Menambah “${cakup[2].opsi}” menjangkau ${persen(cakup[2].total / menjawabWaktu)}.` : ""),
      cara: "algoritma",
    });
  }

  // Algoritma: format & dukungan prioritas.
  const format = cari("format_diminati")?.baris.filter((r) => r.jumlah).slice(0, 3) ?? [];
  if (format.length) {
    const pilihFormat = pilihan("format_diminati");
    const jawabFormat = pilihFormat.filter((f) => f.length).length;
    const duaFormat = cakupanRakus(pilihFormat, 2);
    hasil.push({
      nada: "saran",
      judul: "Format yang paling diminati",
      isi:
        format.map((r, i) => `${i + 1}. ${r.label} (${pr(r.persen)})`).join("; ") +
        "." +
        (duaFormat.length === 2 && jawabFormat
          ? ` Menggabungkan “${duaFormat[0].opsi}” dan “${duaFormat[1].opsi}” dalam satu rangkaian kegiatan sudah menjangkau ${persen(duaFormat[1].total / jawabFormat)} responden.`
          : ""),
      cara: "algoritma",
    });
  }
  const dukungan = cari("dukungan_dibutuhkan")?.baris.filter((r) => r.jumlah).slice(0, 2) ?? [];
  if (dukungan.length) {
    hasil.push({
      nada: "saran",
      judul: "Dukungan menuju pernikahan yang paling dibutuhkan",
      isi: dukungan.map((r) => `${r.label} (${pr(r.persen)})`).join(" dan ") + ".",
      cara: "algoritma",
    });
  }

  // Statistika: kesiapan & kenyamanan UNIK/PNKB.
  if (b.kesiapan?.ringkas.n) {
    const r = b.kesiapan.ringkas;
    const siap = b.kesiapan.sebaran[3] + b.kesiapan.sebaran[4];
    hasil.push({
      nada: siap / r.n >= 0.5 ? "baik" : "saran",
      judul: `${persen(siap / r.n)} merasa siap menikah`,
      isi: `Rata-rata kesiapan ${desimal(r.rataRata!, 2)} dari 5. ${siap} responden memberi nilai 4–5.`,
      cara: "statistika",
    });
  }
  // Segmentasi: yang merasa belum siap menikah (nilai 1–2): tantangan &
  // dukungan yang paling mereka butuhkan.
  const belumSiap = b.baris.filter((r) => {
    const v = nilaiSkala(r.answers.kesiapan_diri);
    return v != null && v <= 2;
  });
  if (belumSiap.length >= 5) {
    const teratas = (key: string) =>
      [...new Set(belumSiap.flatMap((r) => daftar(r.answers[key])))]
        .filter((o) => o !== LAINNYA && !o.startsWith("Tidak ada"))
        .map((o) => ({ o, j: belumSiap.filter((r) => daftar(r.answers[key]).includes(o)).length }))
        .sort((x, y) => y.j - x.j)[0];
    const tantangan = teratas("tantangan_menikah");
    const butuh = teratas("dukungan_dibutuhkan");
    if (tantangan && butuh) {
      hasil.push({
        nada: "saran",
        judul: `${belumSiap.length} responden merasa belum siap menikah`,
        isi: `Tantangan utama mereka: ${tantangan.o.toLowerCase()} (${persen(tantangan.j / belumSiap.length)}); dukungan yang paling dibutuhkan: ${butuh.o.toLowerCase()} (${persen(butuh.j / belumSiap.length)}). Bisa menjadi tema pembekalan berikutnya.`,
        cara: "statistika",
      });
    }
  }

  const unik = cari("kenyamanan_unik_pnkb");
  if (unik?.n) {
    const jml = (l: string[]) => unik.baris.filter((r) => l.includes(r.label)).reduce((s, r) => s + r.jumlah, 0);
    const pernah = unik.n - jml(["Belum pernah ikut"]);
    const kurang = jml(["Kurang nyaman", "Tidak nyaman"]);
    const nyaman = jml(["Sangat nyaman", "Nyaman"]);
    if (pernah >= 3) {
      hasil.push(
        kurang / pernah >= 0.3
          ? {
              nada: "perhatian",
              judul: `${persen(kurang / pernah)} kurang nyaman dengan acara UNIK/PNKB`,
              isi: `Dari ${pernah} responden yang pernah ikut. Pendekatannya mungkin perlu dievaluasi.`,
              cara: "statistika",
            }
          : { nada: "baik", judul: `${persen(nyaman / pernah)} nyaman dengan acara UNIK/PNKB`, isi: `Dari ${pernah} responden yang pernah ikut.`, cara: "statistika" },
      );
    }
  }

  // Struktur data: kesediaan terlibat & kata kunci.
  const terlibat = cari("kesediaan_terlibat");
  if (terlibat?.n) {
    const mau = terlibat.baris.filter((r) => r.label !== "Belum dulu").reduce((s, r) => s + r.jumlah, 0);
    if (mau) {
      hasil.push({
        nada: "baik",
        judul: `${mau} responden bersedia terlibat`,
        isi: `Mau jadi panitia event muda-mudi atau menyumbang ide (${persen(mau / terlibat.n)}).`,
        cara: "struktur data",
      });
    }
  }
  const ahli = b.keahlian.slice(0, 5);
  if (ahli.length >= 2) {
    hasil.push({
      nada: "baik",
      judul: "Keahlian yang paling banyak dikuasai",
      isi: ahli.map((k) => `${k.teks} (${k.jumlah})`).join(", ") + ". Bisa jadi bahan menyusun panitia event muda-mudi.",
      cara: "struktur data",
    });
  }
  const tema = hitungTema(b.teksBebas);
  if (tema.tema.length) {
    hasil.push({
      nada: "saran",
      judul: "Tema masukan terbanyak di jawaban terbuka",
      isi:
        tema.tema
          .slice(0, 4)
          .map((t, i) => `${i + 1}. ${t.label} (${t.jumlah} jawaban)`)
          .join("; ") + ".",
      cara: "struktur data",
    });
  } else {
    const kata = kataKunci(b.teksBebas, 6);
    if (kata.length) {
      hasil.push({
        nada: "saran",
        judul: "Kata yang paling sering muncul di jawaban terbuka",
        isi: kata.map((k) => `${k.kata} (${k.jumlah})`).join(", ") + ".",
        cara: "struktur data",
      });
    }
  }

  // Aturan: pola "jika … maka …".
  if (n >= MINIMAL_ANALISIS) {
    const transaksi = b.baris.map((r) => {
      const a = r.answers;
      const t: string[] = [];
      if (a.kegiatan) t.push(`Kegiatan: ${teks(a.kegiatan)}`);
      if (a.usia) t.push(`Usia: ${teks(a.usia)}`);
      for (const k of daftar(a.kendala_hadir)) if (k !== LAINNYA) t.push(`Kendala: ${k}`);
      const s = skor(r);
      if (s) t.push(s >= 4 ? "Kehadiran: rutin" : s <= 2 ? "Kehadiran: jarang" : "Kehadiran: kadang-kadang");
      for (const w of daftar(a.waktu_memungkinkan)) t.push(`Waktu: ${w}`);
      return t;
    });
    const awalan = (s: string) => s.split(":")[0];
    const terpakai = new Set<string>();
    const aturan = aturanAsosiasi(transaksi, { minJumlah: 3, minConfidence: 0.6, minLift: 1.2, maksQ: 0.1 })
      .filter((r) => awalan(r.jika) !== awalan(r.maka))
      .filter((r) => !["Waktu", "Kehadiran"].includes(awalan(r.jika)) && !["Kegiatan", "Usia"].includes(awalan(r.maka)))
      .filter((r) => {
        const k = [r.jika, r.maka].sort().join("|");
        if (terpakai.has(k)) return false;
        terpakai.add(k);
        return true;
      })
      .slice(0, 3);
    for (const r of aturan) {
      hasil.push({
        nada: r.maka === "Kehadiran: jarang" || awalan(r.maka) === "Kendala" ? "perhatian" : "saran",
        judul: `Jika ${frasa(r.jika)}, maka ${frasa(r.maka)}`,
        isi: `Berlaku pada ${persen(r.confidence)} (${r.jumlah} responden), ${desimal(r.lift)}× lebih sering dibanding rata-rata.`,
        cara: "aturan",
      });
    }
  }

  // Statistika: jam ramai & laju jawaban harian. Hanya bila pengisian
  // tersebar ≥ 2 hari; bila semua diisi di hari acara, jam ramai hanya
  // mencerminkan jadwal acara, bukan kebiasaan membuka pesan.
  const hariIsi = new Set(b.urut.map((r) => hariWib(r.created_at)));
  if (b.urut.length >= 5 && hariIsi.size >= 2) {
    const jam = Array.from({ length: 24 }, () => 0);
    for (const r of b.baris) jam[jamWib(r.created_at)]++;
    const ramai = jam.indexOf(Math.max(...jam));
    const hari = new Map<string, number>();
    for (const r of b.urut) hari.set(hariWib(r.created_at), (hari.get(hariWib(r.created_at)) ?? 0) + 1);
    const harian = [...hari.values()];
    const puncak = Math.max(...harian);
    const akhir = harian.at(-1)!;
    const melandai = harian.length >= 3 && akhir <= puncak / 3;
    hasil.push({
      nada: "saran",
      judul: `Kirim pengumuman sekitar pukul ${String(ramai).padStart(2, "0")}.00 WIB`,
      isi:
        `Jam paling ramai pengisian (${jam[ramai]} jawaban).` +
        (melandai ? ` Jawaban harian sudah melandai (${akhir} di hari terakhir, puncak ${puncak}); pengingat ulang bisa membantu.` : ""),
      cara: "statistika",
    });
  }

  // Statistika (temuan FGD): teman sebaya & kehadiran. Dibandingkan bila
  // kedua kelompok cukup (≥ 5 orang) supaya selisihnya tidak kebetulan.
  const rutinDari = (rs: BarisRespons[]) => {
    const ada = rs.filter((r) => skor(r) != null);
    return ada.length ? ada.filter((r) => skor(r)! >= 4).length / ada.length : null;
  };
  const punyaTeman = b.baris.filter((r) => teks(r.answers.teman_sebaya).startsWith("Ada"));
  const tanpaTeman = b.baris.filter((r) => teks(r.answers.teman_sebaya) === "Tidak ada");
  if (punyaTeman.length >= 5 && tanpaTeman.length >= 5) {
    const pa = rutinDari(punyaTeman);
    const pb = rutinDari(tanpaTeman);
    if (pa != null && pb != null && pa - pb >= 0.15) {
      hasil.push({
        nada: "saran",
        judul: "Teman sebaya membuat lebih rajin hadir",
        isi: `Yang punya teman berangkat/hadir bareng ${persen(pa)} hadir rutin, yang tidak punya ${persen(pb)}. ${tanpaTeman.length} responden belum punya teman sebaya di pengajian; ajakan berangkat bareng dan acara keakraban bisa membantu.`,
        cara: "statistika",
      });
    }
  } else if (tanpaTeman.length >= 3) {
    hasil.push({
      nada: "perhatian",
      judul: `${tanpaTeman.length} responden tanpa teman sebaya di pengajian`,
      isi: "Mereka belum punya teman yang biasa berangkat atau hadir bareng. Ajakan berangkat bareng dan acara keakraban bisa membantu.",
      cara: "statistika",
    });
  }

  // Statistika (usia pelajar): waktu HP/gim di luar keperluan sekolah.
  const hp = b.baris.filter((r) => teks(r.answers.waktu_hp));
  if (hp.length >= 5) {
    const lama = hp.filter((r) => ["3–5 jam", "Lebih dari 5 jam"].includes(teks(r.answers.waktu_hp)));
    if (lama.length / hp.length >= 0.3) {
      hasil.push({
        nada: "perhatian",
        judul: `${persen(lama.length / hp.length)} pelajar main HP/gim lebih dari 3 jam sehari`,
        isi: `${lama.length} dari ${hp.length} pelajar. Bimbingan mengatur waktu & HP bersama orang tua bisa dibahas di musyawarah.`,
        cara: "statistika",
      });
    }
  }

  // Aturan (versi 4): tebengan. Yang butuh barengan dibandingkan dengan yang
  // siap memberi tebengan, supaya pengurus bisa memasangkan.
  const kendaraan = b.baris.filter((r) => teks(r.answers.kendaraan));
  if (kendaraan.length >= 3) {
    const butuh = kendaraan.filter((r) => teks(r.answers.kendaraan) === "Tidak ada kendaraan, butuh barengan").length;
    const siap = kendaraan.filter((r) => teks(r.answers.kendaraan) === "Punya kendaraan & siap memberi tebengan teman").length;
    if (butuh > 0) {
      hasil.push({
        nada: siap >= butuh ? "saran" : "perhatian",
        judul: `${butuh} responden butuh barengan untuk berangkat mengaji`,
        isi:
          siap > 0
            ? `${siap} responden siap memberi tebengan. Keduanya bisa dipasangkan per kelompok (lihat laporan lengkap).`
            : "Belum ada yang menyatakan siap memberi tebengan; perlu dicarikan barengan oleh pengurus.",
        cara: "aturan",
      });
    }
  }

  // Statistika (Boarding): kendala asrama terbanyak.
  const asrama = cari("kendala_asrama");
  const asramaAtas = asrama?.baris.find((r) => r.jumlah && r.label !== LAINNYA && r.label !== TIDAK_ADA_KENDALA);
  if (asrama?.n && asramaAtas) {
    hasil.push({
      nada: "perhatian",
      judul: `Kendala asrama terbanyak: ${asramaAtas.label.toLowerCase()}`,
      isi: `Dipilih ${asramaAtas.jumlah} dari ${asrama.n} santri yang menjawab.`,
      cara: "statistika",
    });
  }
  return hasil;
}
