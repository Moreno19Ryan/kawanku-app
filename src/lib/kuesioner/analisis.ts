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
import { daftarKata, kapital, pilih, sebagian } from "@/lib/asisten/kalimat";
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

/**
 * Langkah kecil yang bisa dicoba per kendala hadir. Hanya cara/suasana,
 * bukan isi materi (isi keagamaan ditentukan pengurus/muballigh). Diadopsi
 * dari temuan penelitian partisipasi remaja di pengajian: motivasi dari
 * dalam, relevansi & cara penyampaian materi, jadwal, dan teman sebaya.
 */
const LANGKAH_KENDALA: Record<string, string> = {
  "Rasa malas/capek":
    "Ini wajar dan manusiawi. Suasana pengajian yang lebih segar, waktu yang tidak terlalu larut, dan saling mengajak antarteman biasanya membantu.",
  "Bentrok jam kerja/shift/kuliah": "Pilihan waktu yang lebih luwes bisa membantu mereka tetap bisa ikut.",
  "Pengajian terasa monoton":
    "Cara penyampaian yang lebih beragam, misalnya diskusi, tanya jawab, atau sesi sharing, bisa membuat suasana lebih hidup.",
  "Tidak ada teman sebaya/merasa minder":
    "Teman sebaya sangat berpengaruh; ajakan berangkat bareng dan acara keakraban bisa membuat mereka lebih nyaman.",
  "Jarak/kendaraan/ongkos": "Memasangkan yang butuh barengan dengan yang punya kendaraan bisa jadi langkah sederhana.",
  "Keasyikan main HP/gim": "Saling mengingatkan antarteman dan kesepakatan waktu HP bersama orang tua bisa membantu.",
  "Info jadwal mendadak": "Jadwal yang diumumkan jauh hari dan pengingat sehari sebelumnya bisa langsung mengurangi kendala ini.",
  "Kurang dukungan orang tua": "Silaturahim pengurus ke orang tua bisa membantu menumbuhkan dukungan.",
  "Minder digabung dengan adik-adik pelajar": "Sesi khusus usia mandiri bisa membuat mereka lebih nyaman.",
  "Jadwal sekolah/tugas menumpuk": "Waktu pengajian yang tidak berbenturan dengan hari padat sekolah bisa membantu.",
  "Bangun kesiangan/kurang tidur": "Saling membangunkan dan mengingatkan antarteman bisa membantu.",
};

/** "Kegiatan: Kuliah" → "yang kuliah"; untuk kalimat pola. */
function siapa(s: string): string {
  const [jenis, ...sisa] = s.split(": ");
  const isi = sisa.join(": ");
  if (jenis === "Kegiatan") return `yang ${isi.toLowerCase()}`;
  if (jenis === "Usia") return `yang berusia ${isi}${/tahun/i.test(isi) ? "" : " tahun"}`;
  if (jenis === "Kendala") return `yang terkendala “${isi.toLowerCase()}”`;
  return `dengan ${frasa(s)}`;
}

/** "Kehadiran: jarang" → "cenderung jarang hadir". */
function cenderung(s: string): string {
  const [jenis, ...sisa] = s.split(": ");
  const isi = sisa.join(": ");
  if (jenis === "Kehadiran") return isi === "rutin" ? "cenderung rajin hadir" : isi === "jarang" ? "cenderung jarang hadir" : "cenderung hanya kadang-kadang hadir";
  if (jenis === "Kendala") return `cenderung terkendala “${isi.toLowerCase()}”`;
  if (jenis === "Waktu") return `cenderung bisa hadir pada “${isi.toLowerCase()}”`;
  return `cenderung ${frasa(s)}`;
}

function susunCatatan(b: Bahan): Temuan[] {
  const hasil: Temuan[] = [];
  const n = b.baris.length;
  if (!n) return hasil;
  const cari = (key: string) => b.pertanyaan.find((p) => p.key === key);
  const pilihan = (key: string, buang: string[] = []) => b.baris.map((r) => daftar(r.answers[key]).filter((x) => !buang.includes(x)));
  const skor = (r: BarisRespons) => SKOR_HADIR[teks(r.answers.frekuensi_hadir)];
  /** Susunan kalimat tetap untuk data yang sama, berganti antarlaporan. */
  const ragam = <T,>(id: string, varian: readonly T[]) => pilih(`${id}|${n}`, varian);

  // Kehadiran rutin.
  const hadir = cari("frekuensi_hadir");
  if (hadir?.n) {
    const rutin = hadir.baris.filter((r) => r.label === "Hampir selalu" || r.label === "Sering").reduce((s, r) => s + r.jumlah, 0);
    const p = rutin / hadir.n;
    const ci = selangWilson(rutin, hadir.n);
    const bagian = sebagian(p);
    const fakta = `${rutin} dari ${hadir.n} muda-mudi yang mengisi hampir selalu atau sering datang dalam 3 bulan terakhir`;
    hasil.push({
      nada: p >= 0.5 ? "baik" : "perhatian",
      judul:
        p >= 0.75
          ? "Sebagian besar muda-mudi sudah rajin hadir"
          : p >= 0.5
            ? `${kapital(bagian === "separuh" ? "separuh" : "lebih dari separuh")} muda-mudi sudah rajin hadir`
            : `Baru ${bagian} muda-mudi yang rajin hadir`,
      isi:
        p >= 0.5
          ? ragam("hadir+", [
              `Alhamdulillah, ${fakta}. Ini modal yang baik.${p < 0.9 ? " Yang belum rutin perlu dirangkul pelan-pelan, bukan ditegur." : ""}`,
              `${fakta}. Alhamdulillah, semangat ini layak dijaga.${p < 0.9 ? " Sisanya belum rutin; ajakan yang hangat dari teman biasanya lebih mengena daripada teguran." : ""}`,
            ])
          : ragam("hadir-", [
              `${fakta}. Masih banyak yang belum rutin; mereka perlu dirangkul pelan-pelan, bukan ditegur.`,
              `${fakta}. Artinya lebih banyak yang belum rutin. Mencari tahu kendala mereka (lihat di bawah) bisa menjadi langkah pertama.`,
            ]),
      cara: "statistika",
      teknis: `${persen(p)}` + (ci && hadir.n >= 5 ? `; perkiraan untuk seluruh muda-mudi ${persen(ci.bawah)}–${persen(ci.atas)}` : ""),
    });
  }

  // Kendala terbesar.
  const kendala = cari("kendala_hadir");
  const kendalaAtas = kendala?.baris.find((r) => r.jumlah && r.label !== LAINNYA);
  if (kendala?.n && kendalaAtas) {
    const label = kendalaAtas.label.toLowerCase();
    hasil.push({
      nada: "perhatian",
      judul: ragam("kendala", [`Penghalang yang paling sering: ${label}`, `Yang paling banyak menghalangi hadir: ${label}`]),
      isi:
        `${kapital(sebagian(kendalaAtas.persen / 100))} muda-mudi (${kendalaAtas.jumlah} dari ${kendala.n}) menyebutnya. ` +
        (LANGKAH_KENDALA[kendalaAtas.label] ?? "Ini yang paling dulu perlu dicarikan jalan keluarnya bersama."),
      cara: "statistika",
      teknis:
        pr(kendalaAtas.persen) +
        (kendalaAtas.bawah != null && kendala.n >= 5 ? `; perkiraan ${persen(kendalaAtas.bawah)}–${persen(kendalaAtas.atas!)}` : ""),
    });
  }

  // Kendala yang sering bersamaan.
  const pasKendala = pasanganTeratas(pilihan("kendala_hadir", [LAINNYA]), 2);
  if (pasKendala.length) {
    const p0 = pasKendala[0];
    hasil.push({
      nada: "perhatian",
      judul: "Ada kendala yang sering datang bersamaan",
      isi:
        `${p0.jumlah} muda-mudi merasakan “${p0.a.toLowerCase()}” sekaligus “${p0.b.toLowerCase()}”` +
        (pasKendala[1] ? `, dan ${pasKendala[1].jumlah} merasakan “${pasKendala[1].a.toLowerCase()}” sekaligus “${pasKendala[1].b.toLowerCase()}”` : "") +
        ". " +
        ragam("pasangan", [
          "Membenahi salah satunya kemungkinan besar ikut meringankan yang lain.",
          "Karena saling berkaitan, keduanya bisa dicarikan jalan keluarnya sekaligus.",
        ]),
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
      x.rutinTinggi != null && x.rutinRendah != null && x.rutinTinggi > x.rutinRendah
        ? ` Yang menilainya baik, ${sebagian(x.rutinTinggi)} rajin hadir; yang menilainya kurang, ${x.rutinRendah > 0 ? `hanya ${sebagian(x.rutinRendah)}` : "belum ada yang rajin"}.`
        : "";
    const teknisIpa = (x: (typeof ipa)[number]) =>
      `nilai ${desimal(x.kinerja, 2)}/5; keterkaitan dengan kehadiran ${kekuatan(x.r)} (r = ${desimal(x.r, 2)})` +
      (x.rutinTinggi != null && x.rutinRendah != null ? `; hadir rutin ${persen(x.rutinTinggi)} vs ${persen(x.rutinRendah)}` : "");
    const prioritas = ipa.filter((x) => x.r >= medR && x.kinerja <= medK && x.r >= 0.1).sort((x, y) => y.r - x.r || x.kinerja - y.kinerja)[0];
    if (prioritas) {
      hasil.push({
        nada: "saran",
        judul: ragam("prioritas", [`Yang paling perlu dibenahi: “${prioritas.label}”`, `Mulai pembenahan dari “${prioritas.label}”`]),
        isi:
          `${prioritas.r >= 0.3 ? "Di antara hal yang dinilai, inilah yang paling berkaitan" : "Hal ini ada kaitannya"} dengan rajin-tidaknya muda-mudi datang, tetapi nilainya baru ${desimal(prioritas.kinerja, 1)} dari 5.` +
          bandingRutin(prioritas) +
          " " +
          ragam("prioritas-isi", [
            "Bila bagian ini dibenahi, InsyaAllah kehadiran ikut membaik.",
            "Membenahi bagian ini paling berpeluang menaikkan kehadiran.",
          ]),
        cara: "statistika",
        teknis: teknisIpa(prioritas),
      });
    }
    const pertahankan = ipa.filter((x) => x.r >= medR && x.kinerja > medK && x !== prioritas).sort((x, y) => y.kinerja - x.kinerja)[0];
    if (pertahankan) {
      hasil.push({
        nada: "baik",
        judul: ragam("pertahankan", [`Kekuatan yang perlu dijaga: “${pertahankan.label}”`, `Sudah dirasakan baik: “${pertahankan.label}”`]),
        isi: `Nilainya ${desimal(pertahankan.kinerja, 1)} dari 5, termasuk yang tertinggi${pertahankan.r >= 0.3 ? ", dan ikut membuat muda-mudi betah hadir" : ""}. Alhamdulillah, layak dipertahankan.`,
        cara: "statistika",
        teknis: teknisIpa(pertahankan),
      });
    }
  } else {
    const aspek = b.penilaian.filter((p) => p.ringkas.rataRata != null).sort((x, y) => x.ringkas.rataRata! - y.ringkas.rataRata!);
    if (aspek.length && aspek[0].ringkas.rataRata! < 3.5) {
      hasil.push({
        nada: "perhatian",
        judul: `Yang nilainya paling rendah: “${aspek[0].label}”`,
        isi: `Rata-rata baru ${desimal(aspek[0].ringkas.rataRata!, 1)} dari 5. Bagian ini layak dibenahi lebih dulu di pengajian kelompok.`,
        cara: "statistika",
        teknis: `rata-rata ${desimal(aspek[0].ringkas.rataRata!, 2)}/5`,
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
      kendalaKhas ? `Dibanding yang sudah rutin, mereka lebih sering terhalang “${kendalaKhas.o.toLowerCase()}”.` : "",
      waktuK.length >= 2 && jawabWaktu
        ? `Waktu “${waktuK[0].opsi.toLowerCase()}” dan “${waktuK[1].opsi.toLowerCase()}” cocok untuk ${sebagian(waktuK[1].total / jawabWaktu)} di antara mereka.`
        : "",
      formatK ? `Kegiatan yang paling mereka minati: “${formatK.o.toLowerCase()}”.` : "",
    ].filter(Boolean);
    hasil.push({
      nada: "saran",
      judul: `${kadang.length} muda-mudi yang kadang-kadang hadir paling dekat untuk dirangkul`,
      isi: `${ragam("kadang", [
        "Mereka sudah sesekali datang, jadi ajakan kecil bisa sangat berarti.",
        "Langkah mereka sudah setengah jalan; sedikit dorongan bisa membuat mereka lebih rutin.",
      ])} ${bagianIsi.join(" ")}`.trim(),
      cara: "statistika",
      teknis: kendalaKhas
        ? `terkendala “${kendalaKhas.o}” ${persen(kendalaKhas.pk)} vs ${persen(kendalaKhas.pr)} pada yang rutin (uji Fisher p = ${desimal(kendalaKhas.p, 2)})`
        : undefined,
    });
  }

  // Kombinasi waktu terbaik.
  const waktu = pilihan("waktu_memungkinkan");
  const menjawabWaktu = waktu.filter((w) => w.length).length;
  const cakup = cakupanRakus(waktu, 3);
  if (cakup.length >= 2 && menjawabWaktu) {
    const dua = cakup[1];
    const tiga = cakup[2];
    hasil.push({
      nada: "saran",
      judul: `Waktu yang paling pas: “${cakup[0].opsi.toLowerCase()}” dan “${dua.opsi.toLowerCase()}”`,
      isi:
        `Dengan dua pilihan waktu ini, ${dua.total} dari ${menjawabWaktu} muda-mudi bisa hadir.` +
        (tiga && tiga.total > dua.total ? ` Bila ditambah “${tiga.opsi.toLowerCase()}”, ${sebagian(tiga.total / menjawabWaktu)} terjangkau.` : ""),
      cara: "algoritma",
      teknis: `${persen(dua.total / menjawabWaktu)}` + (tiga ? `; dengan waktu ketiga ${persen(tiga.total / menjawabWaktu)}` : ""),
    });
  }

  // Format & dukungan prioritas.
  const format = cari("format_diminati")?.baris.filter((r) => r.jumlah).slice(0, 3) ?? [];
  if (format.length) {
    const pilihFormat = pilihan("format_diminati");
    const jawabFormat = pilihFormat.filter((f) => f.length).length;
    const duaFormat = cakupanRakus(pilihFormat, 2);
    const [atas, ...lain] = format;
    hasil.push({
      nada: "saran",
      judul: ragam("format", [`Kegiatan yang paling ditunggu: “${atas.label.toLowerCase()}”`, `Paling diminati: “${atas.label.toLowerCase()}”`]),
      isi:
        `${kapital(sebagian(atas.persen / 100))} muda-mudi memilihnya` +
        (lain.length ? `, disusul ${daftarKata(lain.map((r) => `“${r.label.toLowerCase()}”`))}` : "") +
        "." +
        (duaFormat.length === 2 && jawabFormat
          ? ` Memadukan “${duaFormat[0].opsi.toLowerCase()}” dan “${duaFormat[1].opsi.toLowerCase()}” dalam satu rangkaian sudah mencakup pilihan ${sebagian(duaFormat[1].total / jawabFormat)} muda-mudi.`
          : ""),
      cara: "algoritma",
      teknis: format.map((r) => `${r.label} ${pr(r.persen)}`).join("; "),
    });
  }
  const dukungan = cari("dukungan_dibutuhkan")?.baris.filter((r) => r.jumlah).slice(0, 2) ?? [];
  if (dukungan.length) {
    hasil.push({
      nada: "saran",
      judul: "Bekal menuju pernikahan yang paling dibutuhkan",
      isi: `Yang paling banyak diharapkan: ${daftarKata(dukungan.map((r) => `${r.label.toLowerCase()} (${r.jumlah} orang)`))}. Bisa menjadi tema pembekalan berikutnya.`,
      cara: "algoritma",
      teknis: dukungan.map((r) => `${r.label} ${pr(r.persen)}`).join("; "),
    });
  }

  // Kesiapan menikah & kenyamanan UNIK/PNKB.
  if (b.kesiapan?.ringkas.n) {
    const r = b.kesiapan.ringkas;
    const siap = b.kesiapan.sebaran[3] + b.kesiapan.sebaran[4];
    const p = siap / r.n;
    hasil.push({
      nada: p >= 0.5 ? "baik" : "saran",
      judul: p >= 0.5 ? `${kapital(sebagian(p))} muda-mudi merasa siap menikah` : `Baru ${sebagian(p)} muda-mudi yang merasa siap menikah`,
      isi:
        `${siap} dari ${r.n} memberi nilai 4 atau 5 untuk kesiapan dirinya.` +
        (p >= 0.5 ? " Alhamdulillah." : " Pembekalan yang menenangkan, bukan mendesak, bisa membantu menumbuhkan kesiapan."),
      cara: "statistika",
      teknis: `${persen(p)}; rata-rata ${desimal(r.rataRata!, 2)}/5`,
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
        judul: `${belumSiap.length} muda-mudi merasa belum siap menikah`,
        isi: `Yang paling terasa berat bagi mereka: ${tantangan.o.toLowerCase()} (${tantangan.j} orang). Yang paling mereka harapkan: ${butuh.o.toLowerCase()} (${butuh.j} orang). Bisa menjadi bahan pembekalan berikutnya, disampaikan sebagai pendampingan, bukan desakan.`,
        cara: "statistika",
        teknis: `${persen(tantangan.j / belumSiap.length)} dan ${persen(butuh.j / belumSiap.length)} dari yang belum siap`,
      });
    }
  }

  const unik = cari("kenyamanan_unik_pnkb");
  if (unik?.n) {
    const jml = (l: string[]) => unik.baris.filter((r) => l.includes(r.label)).reduce((s, r) => s + r.jumlah, 0);
    const pernah = unik.n - jml(["Belum pernah ikut"]);
    const kurang = jml(["Kurang nyaman", "Tidak nyaman"]);
    const nyaman = jml(["Sangat nyaman", "Nyaman"]);
    const biasa = pernah - kurang - nyaman;
    if (pernah >= 3) {
      hasil.push(
        kurang / pernah >= 0.3
          ? {
              nada: "perhatian",
              judul: "Sebagian merasa kurang nyaman di acara UNIK/PNKB",
              isi: `${kurang} dari ${pernah} muda-mudi yang pernah ikut merasa kurang atau tidak nyaman. Cara penyelenggaraannya mungkin perlu ditinjau bersama, misalnya dengan menanyakan langsung apa yang membuat mereka canggung.`,
              cara: "statistika",
              teknis: persen(kurang / pernah),
            }
          : nyaman / pernah >= 0.5
            ? {
                nada: "baik",
                judul: "Acara UNIK/PNKB terasa nyaman",
                isi: `Alhamdulillah, ${nyaman} dari ${pernah} muda-mudi yang pernah ikut merasa nyaman.`,
                cara: "statistika",
                teknis: persen(nyaman / pernah),
              }
            : {
                nada: "saran",
                judul: "Acara UNIK/PNKB belum terasa istimewa",
                isi: `Dari ${pernah} muda-mudi yang pernah ikut, ${biasa} merasa biasa saja dan ${nyaman} merasa nyaman. Suasana yang lebih akrab dan natural bisa membuat acara ini lebih dinanti.`,
                cara: "statistika",
                teknis: `nyaman ${persen(nyaman / pernah)}; biasa saja ${persen(biasa / pernah)}; kurang nyaman ${persen(kurang / pernah)}`,
              },
      );
    }
  }

  // Kesediaan terlibat, keahlian, & masukan terbuka.
  const terlibat = cari("kesediaan_terlibat");
  if (terlibat?.n) {
    const mau = terlibat.baris.filter((r) => r.label !== "Belum dulu").reduce((s, r) => s + r.jumlah, 0);
    if (mau) {
      hasil.push({
        nada: "baik",
        judul: `${mau} muda-mudi siap ikut bergerak`,
        isi: ragam("terlibat", [
          "Mereka bersedia menjadi panitia atau menyumbang ide. Libatkan sejak awal perencanaan; yang dilibatkan biasanya lebih rajin dan merasa ikut memiliki.",
          "Mereka mau menjadi panitia atau menyumbang ide. Memberi mereka peran nyata adalah cara yang baik untuk menjaga semangat.",
        ]),
        cara: "struktur data",
        teknis: persen(mau / terlibat.n),
      });
    }
  }
  const ahli = b.keahlian.slice(0, 5);
  if (ahli.length >= 2) {
    hasil.push({
      nada: "baik",
      judul: "Bakat yang bisa diberdayakan",
      isi: `Di antara muda-mudi ada yang menguasai ${daftarKata(ahli.map((k) => `${k.teks.toLowerCase()}${k.jumlah > 1 ? ` (${k.jumlah} orang)` : ""}`))}. Bakat ini bisa dipakai saat menyusun panitia acara.`,
      cara: "struktur data",
    });
  }
  const tema = hitungTema(b.teksBebas);
  if (tema.tema.length) {
    const [t0, ...tl] = tema.tema.slice(0, 4);
    hasil.push({
      nada: "saran",
      judul: "Yang paling banyak disampaikan lewat jawaban terbuka",
      isi:
        `Paling sering soal ${t0.label.toLowerCase()}${t0.jumlah >= 2 ? ` (${t0.jumlah} jawaban)` : ""}` +
        (tl.length ? `, lalu ${daftarKata(tl.map((t) => t.label.toLowerCase()))}` : "") +
        ". Suara ini layak dibaca utuh di bagian jawaban terbuka.",
      cara: "struktur data",
    });
  } else {
    const kata = kataKunci(b.teksBebas, 6);
    if (kata.length) {
      hasil.push({
        nada: "saran",
        judul: "Kata yang paling sering muncul di jawaban terbuka",
        isi: `${daftarKata(kata.map((k) => `“${k.kata}”`))}. Suara ini layak dibaca utuh di bagian jawaban terbuka.`,
        cara: "struktur data",
      });
    }
  }

  // Pola "jika … maka …".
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
        judul: `Muda-mudi ${siapa(r.jika)} ${cenderung(r.maka)}`,
        isi: `Pola ini terlihat pada ${r.jumlah} orang, lebih sering daripada muda-mudi pada umumnya. Bisa menjadi bahan pertimbangan saat menyiapkan pendekatan untuk mereka.`,
        cara: "aturan",
        teknis: `berlaku ${persen(r.confidence)}; ${desimal(r.lift)}× rata-rata`,
      });
    }
  }

  // Jam ramai & laju jawaban harian. Hanya bila pengisian tersebar ≥ 2 hari;
  // bila semua diisi di hari acara, jam ramai hanya mencerminkan jadwal acara,
  // bukan kebiasaan membuka pesan.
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
      judul: `Waktu yang baik untuk mengirim pengumuman: sekitar pukul ${String(ramai).padStart(2, "0")}.00 WIB`,
      isi:
        "Pada jam inilah paling banyak muda-mudi mengisi kuesioner, tanda banyak yang sedang memegang HP." +
        (melandai ? " Jawaban harian juga mulai berkurang; pengingat ulang bisa membantu." : ""),
      cara: "statistika",
      teknis: `${jam[ramai]} jawaban pada jam itu` + (melandai ? `; hari terakhir ${akhir}, puncak ${puncak}` : ""),
    });
  }

  // Temuan FGD: teman sebaya & kehadiran. Dibandingkan bila kedua kelompok
  // cukup (≥ 5 orang) supaya selisihnya tidak kebetulan.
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
        judul: "Punya teman berangkat bareng membuat lebih rajin",
        isi: `Yang punya teman hadir bareng, ${sebagian(pa)} rajin datang; yang belum punya, ${pb > 0 ? `hanya ${sebagian(pb)}` : "belum ada yang rajin"}. Ada ${tanpaTeman.length} muda-mudi yang belum punya teman di pengajian. Ajakan berangkat bareng dan acara keakraban bisa membantu mereka.`,
        cara: "statistika",
        teknis: `hadir rutin ${persen(pa)} vs ${persen(pb)}`,
      });
    }
  } else if (tanpaTeman.length >= 3) {
    hasil.push({
      nada: "perhatian",
      judul: `${tanpaTeman.length} muda-mudi belum punya teman sebaya di pengajian`,
      isi: "Mereka belum punya teman yang biasa berangkat atau hadir bareng. Ajakan berangkat bareng dan acara keakraban bisa membuat mereka lebih betah.",
      cara: "statistika",
    });
  }

  // Usia pelajar: waktu HP/gim di luar keperluan sekolah.
  const hp = b.baris.filter((r) => teks(r.answers.waktu_hp));
  if (hp.length >= 5) {
    const lama = hp.filter((r) => ["3–5 jam", "Lebih dari 5 jam"].includes(teks(r.answers.waktu_hp)));
    if (lama.length / hp.length >= 0.3) {
      hasil.push({
        nada: "perhatian",
        judul: "Banyak pelajar asyik dengan HP/gim",
        isi: `${lama.length} dari ${hp.length} pelajar memakai HP/gim lebih dari 3 jam sehari di luar keperluan sekolah. Pengaturan waktu HP bisa dibahas bersama orang tua di musyawarah, dengan cara mengajak, bukan melarang.`,
        cara: "statistika",
        teknis: persen(lama.length / hp.length),
      });
    }
  }

  // Tebengan: yang butuh barengan dibandingkan dengan yang siap memberi
  // tebengan, supaya pengurus bisa memasangkan.
  const kendaraan = b.baris.filter((r) => teks(r.answers.kendaraan));
  if (kendaraan.length >= 3) {
    const butuh = kendaraan.filter((r) => teks(r.answers.kendaraan) === "Tidak ada kendaraan, butuh barengan").length;
    const siap = kendaraan.filter((r) => teks(r.answers.kendaraan) === "Punya kendaraan & siap memberi tebengan teman").length;
    if (butuh > 0) {
      hasil.push({
        nada: siap >= butuh ? "saran" : "perhatian",
        judul: `${butuh} muda-mudi butuh barengan untuk berangkat mengaji`,
        isi:
          siap > 0
            ? `Alhamdulillah, ada ${siap} yang siap memberi tebengan. Keduanya bisa dipasangkan per kelompok (daftarnya ada di laporan lengkap).`
            : "Belum ada yang menyatakan siap memberi tebengan; pengurus perlu membantu mencarikan barengan.",
        cara: "aturan",
      });
    }
  }

  // Boarding: kendala asrama terbanyak.
  const asrama = cari("kendala_asrama");
  const asramaAtas = asrama?.baris.find((r) => r.jumlah && r.label !== LAINNYA && r.label !== TIDAK_ADA_KENDALA);
  if (asrama?.n && asramaAtas) {
    hasil.push({
      nada: "perhatian",
      judul: `Kendala terbesar di asrama: ${asramaAtas.label.toLowerCase()}`,
      isi: `${asramaAtas.jumlah} dari ${asrama.n} santri yang menjawab menyebutnya. Layak dibicarakan bersama pengurus asrama.`,
      cara: "statistika",
      teknis: pr(asramaAtas.persen),
    });
  }
  return hasil;
}
