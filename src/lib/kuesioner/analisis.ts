/**
 * Analisis kuesioner untuk laporan PDF (/cetak/kuesioner/[slug]) beserta
 * "Catatan Asisten KawanKu". Murni (tanpa I/O) dan hanya menghasilkan
 * angka gabungan: tidak ada nama, nomor WhatsApp, atau jawaban per orang
 * yang keluar dari sini (teks bebas dikembalikan tanpa identitas).
 *
 * Metode (semuanya dihitung di server sendiri, tanpa layanan AI berbayar):
 * - struktur data: peta frekuensi, himpunan, matriks kemunculan bersama;
 * - algoritma: pemilihan waktu rakus (greedy set cover), pengurutan;
 * - statistika dasar: proporsi + selang kepercayaan Wilson 95%, rata-rata,
 *   median, simpangan baku;
 * - logika: aturan asosiasi "jika A maka B" (support, confidence, lift);
 * - aljabar linear: matriks korelasi & regresi ridge (XᵀX + λI)⁻¹Xᵀy;
 * - kalkulus: efek marginal ∂ŷ/∂xᵢ dan laju respons (turunan numerik).
 */
import type { BagianCatatan, Temuan } from "@/lib/asisten/catatan";
import { TOTAL_KELOMPOK } from "@/config/wilayah-bekasi-timur";
import { turunan } from "@/lib/matematika/kalkulus";
import { aturanAsosiasi, cakupanRakus } from "@/lib/matematika/logika";
import { matriksKorelasi, regresi } from "@/lib/matematika/matriks";
import {
  desimal,
  korelasi,
  ringkas,
  selangWilson,
  type Ringkasan,
} from "@/lib/matematika/statistik";
import {
  daftarTeksBebas,
  hitungOpsi,
  namaDesa,
  namaKelompok,
  tandaGanda,
  type BarisRespons,
} from "./rekap";
import {
  LAINNYA,
  LANGKAH,
  TIDAK_ADA_KENDALA,
  type Jawaban,
} from "./usia-mandiri";

/** Di bawah jumlah ini, analisis lanjutan (korelasi, regresi, aturan) tidak ditampilkan. */
export const MINIMAL_ANALISIS = 10;

const teks = (v: unknown) =>
  typeof v === "string" ? v : v == null ? "" : String(v);
const daftar = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(teks).filter(Boolean) : v ? [teks(v)] : [];
const persen = (v: number) => `${desimal(v * 100)}%`;
const pr = (v: number) => `${desimal(v)}%`;

export type BarisOpsi = {
  label: string;
  jumlah: number;
  persen: number;
  bawah: number | null;
  atas: number | null;
};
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
export type StatSkala = {
  key: string;
  label: string;
  ringkas: Ringkasan;
  sebaran: number[];
};

export type AnalisisKuesioner = {
  n: number;
  pertama: string | null;
  terakhir: string | null;
  jumlahDesa: number;
  kelompokTerwakili: number;
  totalKelompok: number;
  kemungkinanGanda: number;
  profil: TabelPertanyaan[];
  pertanyaan: TabelPertanyaan[];
  kesiapan: StatSkala | null;
  penilaian: StatSkala[];
  wilayah: { desa: string; jumlah: number }[];
  /** Jawaban terbuka tanpa nama; teks yang sama (abaikan huruf besar/spasi) digabung. */
  teksBebas: {
    label: string;
    isi: { teks: string; jumlah: number }[];
    total: number;
  }[];
  /** Matriks korelasi (aspek penilaian + frekuensi hadir), null bila data kurang. */
  korelasi: { label: string[]; nilai: (number | null)[][] } | null;
  catatan: BagianCatatan[];
};

// ---------------------------------------------------------------------
// Penyandian
// ---------------------------------------------------------------------

/** Frekuensi hadir → skor 5 (hampir selalu) s.d. 1 (hampir tidak pernah). */
export const SKOR_HADIR: Record<string, number> = {
  "Hampir selalu": 5,
  Sering: 4,
  "Kadang-kadang": 3,
  Jarang: 2,
  "Hampir tidak pernah": 1,
};

const PROFIL = new Set(["usia", "jenis_kelamin", "kegiatan"]);

type PertanyaanOpsi = {
  no: string;
  key: string;
  label: string;
  jenis: "pilihan" | "banyak";
  petunjuk?: string;
  opsi: { nilai: string }[];
};
type PertanyaanMatriks = {
  key: string;
  baris: { nilai: string; label: string }[];
};

function pertanyaanOpsi(): PertanyaanOpsi[] {
  return LANGKAH.flatMap((l) => l.pertanyaan).filter(
    (
      p,
    ): p is Extract<
      (typeof LANGKAH)[number]["pertanyaan"][number],
      { jenis: "pilihan" | "banyak" }
    > => p.jenis === "pilihan" || p.jenis === "banyak",
  );
}

function matriksPenilaian(): PertanyaanMatriks | null {
  const p = LANGKAH.flatMap((l) => l.pertanyaan).find(
    (x) => x.jenis === "matriks",
  );
  return p && p.jenis === "matriks" ? p : null;
}

function nilaiSkala(v: unknown): number | null {
  return Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5
    ? (v as number)
    : null;
}

/** "Kegiatan: Kerja shift" → "kegiatan = Kerja shift". */
const frasa = (s: string) => s.replace(/^([^:]+): /, (_, a: string) => `${a.toLowerCase()} = `);

const urutan = (opsi: string[], label: string) =>
  opsi.includes(label) ? opsi.indexOf(label) : opsi.length;

function tabel(baris: BarisRespons[], p: PertanyaanOpsi): TabelPertanyaan {
  const menjawab = baris.filter((b) => daftar(b.answers[p.key]).length > 0);
  const n = menjawab.length;
  const opsi = p.opsi.map((o) => o.nilai);
  return {
    no: p.no,
    key: p.key,
    label: p.label,
    jenis: p.jenis,
    petunjuk: p.petunjuk,
    n,
    baris: hitungOpsi(menjawab, p.key, opsi)
      .filter((h) => opsi.includes(h.label) || h.jumlah > 0)
      // Pilihan tunggal sering berurutan (usia, frekuensi): ikuti urutan
      // opsi. Pilihan ganda diurutkan dari yang terbanyak.
      .sort((x, y) =>
        p.jenis === "pilihan"
          ? urutan(opsi, x.label) - urutan(opsi, y.label)
          : 0,
      )
      .map((h) => {
        const ci = selangWilson(h.jumlah, n);
        return { ...h, bawah: ci?.bawah ?? null, atas: ci?.atas ?? null };
      }),
  };
}

function statSkala(
  key: string,
  label: string,
  nilai: (number | null)[],
): StatSkala {
  const sah = nilai.filter((v): v is number => v != null);
  return {
    key,
    label,
    ringkas: ringkas(sah),
    sebaran: [1, 2, 3, 4, 5].map((s) => sah.filter((v) => v === s).length),
  };
}

const WIB = "Asia/Jakarta";
const hariWib = (iso: string) =>
  new Date(iso).toLocaleDateString("sv-SE", { timeZone: WIB });
const jamWib = (iso: string) =>
  Number(
    new Date(iso).toLocaleString("en-GB", {
      timeZone: WIB,
      hour: "2-digit",
      hour12: false,
    }),
  ) % 24;

// Kata umum yang tidak bermakna untuk peta kata kunci teks bebas.
const KATA_UMUM = new Set(
  (
    "yang dan di ke dari untuk dengan ini itu ada lebih agar supaya biar juga atau karena jadi bisa akan sudah " +
    "belum tidak tak ga gak nggak enggak sih aja saja lagi kalau kalo pada para dalam oleh sama serta namun tapi " +
    "tetapi saya aku kita kami kamu mereka nya dong deh ya iya mau ingin pengen banget sangat sekali kurang " +
    "hal semua setiap tiap masih harus perlu bikin buat dia an kak mas mbak"
  ).split(" "),
);

/** Peta frekuensi kata (huruf kecil, ≥ 4 huruf, tanpa kata umum), muncul di ≥ 2 jawaban. */
export function kataKunci(
  teksBebas: string[],
  batas = 8,
): { kata: string; jumlah: number }[] {
  const peta = new Map<string, number>();
  for (const t of teksBebas) {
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
    const k = t
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/[.!?,\s]+$/, "")
      .trim();
    if (!k) continue;
    const ada = peta.get(k);
    if (ada) ada.jumlah++;
    else peta.set(k, { teks: t.trim(), jumlah: 1 });
  }
  return [...peta.values()].sort(
    (a, b) => b.jumlah - a.jumlah || a.teks.localeCompare(b.teks),
  );
}

/** Pasangan opsi yang paling sering dipilih bersama (matriks kemunculan bersama, segitiga atas). */
export function pasanganTeratas(
  pilihan: string[][],
  batas = 3,
): { a: string; b: string; jumlah: number }[] {
  const peta = new Map<string, number>();
  for (const p of pilihan) {
    const u = [...new Set(p)].sort();
    for (let i = 0; i < u.length; i++)
      for (let j = i + 1; j < u.length; j++) {
        const k = `${u[i]}\u0000${u[j]}`;
        peta.set(k, (peta.get(k) ?? 0) + 1);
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

export function analisisKuesioner(baris: BarisRespons[]): AnalisisKuesioner {
  const n = baris.length;
  const urut = [...baris].sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );
  const semuaOpsi = pertanyaanOpsi();
  const profil = semuaOpsi
    .filter((p) => PROFIL.has(p.key))
    .map((p) => tabel(baris, p));
  const pertanyaan = semuaOpsi
    .filter((p) => !PROFIL.has(p.key))
    .map((p) => tabel(baris, p));

  // Wilayah: hanya hitungan per desa & jumlah kelompok terwakili.
  const perDesa = new Map<string, number>();
  const kelompok = new Set<string>();
  for (const b of baris) {
    const d = namaDesa(b.answers);
    perDesa.set(d, (perDesa.get(d) ?? 0) + 1);
    const k = namaKelompok(b.answers);
    if (k && k !== "-" && !d.endsWith("(lainnya)")) kelompok.add(`${d}|${k}`);
  }
  const wilayah = [...perDesa.entries()]
    .map(([desa, jumlah]) => ({ desa, jumlah }))
    .sort((a, b) => b.jumlah - a.jumlah);

  const kesiapanP = LANGKAH.flatMap((l) => l.pertanyaan).find(
    (p) => p.jenis === "skala",
  );
  const kesiapan =
    kesiapanP && kesiapanP.jenis === "skala"
      ? statSkala(
          kesiapanP.key,
          kesiapanP.label,
          baris.map((b) => nilaiSkala(b.answers[kesiapanP.key])),
        )
      : null;

  const mat = matriksPenilaian();
  const nilaiAspek = (a: Jawaban, k: string) =>
    nilaiSkala((a[mat?.key ?? ""] as Record<string, unknown> | undefined)?.[k]);
  const penilaian = (mat?.baris ?? []).map((r) =>
    statSkala(
      r.nilai,
      r.label,
      baris.map((b) => nilaiAspek(b.answers, r.nilai)),
    ),
  );

  const teksMentah = daftarTeksBebas(baris).filter((s) => s.isi.length);
  const teksBebas = teksMentah.map((s) => ({
    label: s.label,
    isi: gabungTeks(s.isi.map((x) => x.teks)),
    total: s.isi.length,
  }));

  // Baris lengkap untuk aljabar linear: 4 aspek + skor hadir.
  const lengkap = baris
    .map((b) => {
      const x = (mat?.baris ?? []).map((r) => nilaiAspek(b.answers, r.nilai));
      const y = SKOR_HADIR[teks(b.answers.frekuensi_hadir)] ?? null;
      return x.every((v) => v != null) && y != null
        ? { x: x as number[], y }
        : null;
    })
    .filter((v): v is { x: number[]; y: number } => v != null);
  const labelAspek = (mat?.baris ?? []).map((r) => r.label);
  const kor =
    lengkap.length >= 5 && labelAspek.length
      ? {
          label: [...labelAspek, "Frekuensi hadir"],
          nilai: matriksKorelasi([
            ...labelAspek.map((_, i) => lengkap.map((r) => r.x[i])),
            lengkap.map((r) => r.y),
          ]),
        }
      : null;

  const catatan = susunCatatan({
    baris,
    urut,
    n,
    pertanyaan,
    penilaian,
    kesiapan,
    lengkap,
    labelAspek,
    teksBebas: teksMentah.map((s) => ({
      label: s.label,
      isi: s.isi.map((x) => x.teks),
    })),
  });

  return {
    n,
    pertama: urut[0]?.created_at ?? null,
    terakhir: urut.at(-1)?.created_at ?? null,
    jumlahDesa: perDesa.size,
    kelompokTerwakili: kelompok.size,
    totalKelompok: TOTAL_KELOMPOK,
    kemungkinanGanda: tandaGanda(baris).size,
    profil,
    pertanyaan,
    kesiapan,
    penilaian,
    wilayah,
    teksBebas,
    korelasi: kor,
    catatan,
  };
}

// ---------------------------------------------------------------------
// Catatan Asisten KawanKu
// ---------------------------------------------------------------------

type Bahan = {
  baris: BarisRespons[];
  urut: BarisRespons[];
  n: number;
  pertanyaan: TabelPertanyaan[];
  penilaian: StatSkala[];
  kesiapan: StatSkala | null;
  teksBebas: { label: string; isi: string[] }[];
  lengkap: { x: number[]; y: number }[];
  labelAspek: string[];
};

const kurang = (n: number, perlu: number) =>
  `Data belum cukup (${n} dari minimal ${perlu} jawaban). Bagian ini akan terisi otomatis saat jawaban bertambah.`;

function susunCatatan(b: Bahan): BagianCatatan[] {
  const cari = (key: string) => b.pertanyaan.find((p) => p.key === key);
  const pilihan = (key: string, buang: string[] = []) =>
    b.baris.map((r) =>
      daftar(r.answers[key]).filter((x) => !buang.includes(x)),
    );

  // 1. Struktur data
  const strukturData: Temuan[] = [];
  const pasKendala = pasanganTeratas(pilihan("kendala_hadir", [LAINNYA]));
  if (pasKendala.length) {
    strukturData.push({
      judul: "Kendala yang sering datang bersamaan",
      isi:
        pasKendala
          .map((p) => `"${p.a}" + "${p.b}" (${p.jumlah} responden)`)
          .join("; ") + ".",
    });
  }
  const pasTantangan = pasanganTeratas(
    pilihan("tantangan_menikah", [LAINNYA, TIDAK_ADA_KENDALA]),
    2,
  );
  if (pasTantangan.length) {
    strukturData.push({
      judul: "Tantangan menikah yang sering dipilih bersamaan",
      isi:
        pasTantangan
          .map((p) => `"${p.a}" + "${p.b}" (${p.jumlah})`)
          .join("; ") + ".",
    });
  }
  const kata = kataKunci(b.teksBebas.flatMap((s) => s.isi));
  if (kata.length) {
    strukturData.push({
      judul: "Kata kunci terbanyak di jawaban terbuka",
      isi: kata.map((k) => `${k.kata} (${k.jumlah})`).join(", ") + ".",
    });
  }
  const jam = Array.from({ length: 24 }, () => 0);
  for (const r of b.baris) jam[jamWib(r.created_at)]++;
  const jamRamai = jam.map((j, i) => ({ j, i })).sort((x, y) => y.j - x.j)[0];
  if (b.n >= 5 && jamRamai.j > 0) {
    strukturData.push({
      judul: "Jam pengisian paling ramai",
      isi: `Pukul ${String(jamRamai.i).padStart(2, "0")}.00–${String(jamRamai.i).padStart(2, "0")}.59 WIB (${jamRamai.j} jawaban). Waktu ini cocok untuk mengirim pengumuman atau pengingat.`,
    });
  }

  // 2. Algoritma
  const algoritma: Temuan[] = [];
  const waktu = pilihan("waktu_memungkinkan");
  const menjawabWaktu = waktu.filter((w) => w.length).length;
  const cakup = cakupanRakus(waktu, 3);
  if (cakup.length && menjawabWaktu) {
    const dua = cakup.slice(0, 2);
    algoritma.push({
      judul: "Kombinasi waktu yang menjangkau paling banyak",
      isi:
        `Bila hanya bisa memilih dua waktu: ${dua.map((c) => `"${c.opsi}"`).join(" dan ")} menjangkau ` +
        `${dua.at(-1)!.total} dari ${menjawabWaktu} responden (${persen(dua.at(-1)!.total / menjawabWaktu)}).` +
        (cakup[2]
          ? ` Menambah "${cakup[2].opsi}" menjangkau ${persen(cakup[2].total / menjawabWaktu)}.`
          : ""),
    });
  }
  const format = cari("format_diminati");
  if (format?.n) {
    algoritma.push({
      judul: "Urutan format yang paling diminati",
      isi:
        format.baris
          .filter((r) => r.jumlah)
          .slice(0, 3)
          .map((r, i) => `${i + 1}. ${r.label} (${pr(r.persen)})`)
          .join("; ") + ".",
    });
  }
  const dukungan = cari("dukungan_dibutuhkan");
  if (dukungan?.n) {
    const atas = dukungan.baris.filter((r) => r.jumlah).slice(0, 2);
    if (atas.length) {
      algoritma.push({
        judul: "Prioritas dukungan menuju pernikahan",
        isi:
          atas.map((r) => `${r.label} (${pr(r.persen)})`).join(" dan ") +
          " paling dibutuhkan.",
      });
    }
  }

  // 3. Statistika dasar
  const statistika: Temuan[] = [];
  const kendala = cari("kendala_hadir");
  const kendalaAtas = kendala?.baris.find(
    (r) => r.jumlah && r.label !== LAINNYA,
  );
  if (kendala?.n && kendalaAtas) {
    statistika.push({
      judul: "Kendala hadir terbesar",
      isi:
        `"${kendalaAtas.label}" dipilih ${pr(kendalaAtas.persen)} responden` +
        (kendalaAtas.bawah != null && kendala.n >= 5
          ? ` (perkiraan untuk seluruh muda-mudi: ${persen(kendalaAtas.bawah)}–${persen(kendalaAtas.atas!)}, selang kepercayaan 95%).`
          : "."),
    });
  }
  const aspek = b.penilaian
    .filter((p) => p.ringkas.n)
    .sort((x, y) => (x.ringkas.rataRata ?? 0) - (y.ringkas.rataRata ?? 0));
  if (aspek.length) {
    const rendah = aspek[0];
    const tinggi = aspek.at(-1)!;
    statistika.push({
      judul: "Penilaian pengajian",
      isi:
        `Aspek terendah: "${rendah.label}" (rata-rata ${desimal(rendah.ringkas.rataRata!, 2)} dari 5, median ${rendah.ringkas.median}). ` +
        `Aspek tertinggi: "${tinggi.label}" (${desimal(tinggi.ringkas.rataRata!, 2)}). Aspek terendah menjadi prioritas perbaikan.`,
    });
  }
  if (b.kesiapan?.ringkas.n) {
    const r = b.kesiapan.ringkas;
    const siap = b.kesiapan.sebaran[3] + b.kesiapan.sebaran[4];
    statistika.push({
      judul: "Kesiapan menikah",
      isi:
        `Rata-rata ${desimal(r.rataRata!, 2)} dari 5 (median ${r.median}` +
        (r.simpangan != null
          ? `, simpangan baku ${desimal(r.simpangan, 2)}`
          : "") +
        `). ${siap} responden (${persen(siap / r.n)}) merasa siap atau sangat siap (nilai 4–5).`,
    });
  }
  const hadir = cari("frekuensi_hadir");
  if (hadir?.n) {
    const rutin = hadir.baris
      .filter((r) => r.label === "Hampir selalu" || r.label === "Sering")
      .reduce((s, r) => s + r.jumlah, 0);
    const ci = selangWilson(rutin, hadir.n);
    statistika.push({
      judul: "Kehadiran rutin",
      isi:
        `${rutin} dari ${hadir.n} responden (${persen(rutin / hadir.n)}) hadir hampir selalu atau sering` +
        (ci && hadir.n >= 5
          ? ` (selang 95%: ${persen(ci.bawah)}–${persen(ci.atas)}).`
          : "."),
    });
  }

  // 4. Logika
  const logika: Temuan[] = [];
  if (b.n >= MINIMAL_ANALISIS) {
    const transaksi = b.baris.map((r) => {
      const a = r.answers;
      const t: string[] = [];
      if (a.kegiatan) t.push(`Kegiatan: ${teks(a.kegiatan)}`);
      if (a.usia) t.push(`Usia: ${teks(a.usia)}`);
      for (const k of daftar(a.kendala_hadir))
        if (k !== LAINNYA) t.push(`Kendala: ${k}`);
      const s = SKOR_HADIR[teks(a.frekuensi_hadir)];
      if (s)
        t.push(
          s >= 4
            ? "Kehadiran: rutin"
            : s <= 2
              ? "Kehadiran: jarang"
              : "Kehadiran: kadang-kadang",
        );
      for (const w of daftar(a.waktu_memungkinkan)) t.push(`Waktu: ${w}`);
      return t;
    });
    const awalan = (s: string) => s.split(":")[0];
    // Akibat yang berguna: kendala, kehadiran, waktu (bukan profil). Pasangan
    // yang sama dalam urutan terbalik hanya diambil sekali.
    const terpakai = new Set<string>();
    const aturan = aturanAsosiasi(transaksi, {
      minJumlah: 3,
      minConfidence: 0.6,
      minLift: 1.2,
    })
      .filter((r) => awalan(r.jika) !== awalan(r.maka))
      .filter(
        (r) =>
          !["Waktu", "Kehadiran"].includes(awalan(r.jika)) &&
          !["Kegiatan", "Usia"].includes(awalan(r.maka)),
      )
      .filter((r) => {
        const k = [r.jika, r.maka].sort().join("|");
        if (terpakai.has(k)) return false;
        terpakai.add(k);
        return true;
      })
      .slice(0, 4);
    for (const r of aturan) {
      logika.push({
        judul: `Jika ${frasa(r.jika)}, maka ${frasa(r.maka)}`,
        isi: `Berlaku pada ${persen(r.confidence)} kasus (${r.jumlah} responden); ${desimal(r.lift, 2)}× lebih sering dibanding rata-rata.`,
      });
    }
    if (!aturan.length) {
      logika.push({
        judul: "Belum ada pola kuat",
        isi: "Tidak ada aturan “jika … maka …” yang memenuhi ambang (minimal 3 responden, berlaku ≥ 60%, lift ≥ 1,2).",
      });
    }
  } else {
    logika.push({ judul: "Menunggu data", isi: kurang(b.n, MINIMAL_ANALISIS) });
  }

  // 5. Aljabar linear & 6. Kalkulus (regresi dipakai bersama)
  const aljabar: Temuan[] = [];
  const kalkulus: Temuan[] = [];
  const reg =
    b.lengkap.length >= MINIMAL_ANALISIS
      ? regresi(
          b.lengkap.map((r) => r.x),
          b.lengkap.map((r) => r.y),
          0.1,
        )
      : null;
  if (b.lengkap.length >= 5) {
    const r = b.labelAspek
      .map((label, i) => ({
        label,
        r: korelasi(
          b.lengkap.map((x) => x.x[i]),
          b.lengkap.map((x) => x.y),
        ),
      }))
      .filter((x): x is { label: string; r: number } => x.r != null)
      .sort((x, y) => Math.abs(y.r) - Math.abs(x.r));
    if (r.length) {
      aljabar.push({
        judul: "Aspek yang paling sejalan dengan kehadiran",
        isi:
          `"${r[0].label}" (korelasi r = ${desimal(r[0].r, 2)}). ` +
          (r[0].r > 0.3
            ? "Responden yang menilai aspek ini lebih baik cenderung lebih rutin hadir."
            : "Hubungannya masih lemah; kehadiran lebih dipengaruhi hal lain (misalnya jadwal kerja)."),
      });
    }
  } else {
    aljabar.push({ judul: "Menunggu data", isi: kurang(b.lengkap.length, 5) });
  }
  if (reg) {
    aljabar.push({
      judul: "Model gabungan empat aspek",
      isi: `Regresi ridge (λ = 0,1) pada ${reg.n} jawaban lengkap menjelaskan ${persen(Math.max(0, reg.r2))} variasi frekuensi hadir (R²).`,
    });
    const efek = b.labelAspek
      .map((label, i) => ({ label, b: reg.koef[i + 1] }))
      .sort((x, y) => y.b - x.b);
    const terbesar = efek[0];
    kalkulus.push({
      judul: "Efek marginal (∂ kehadiran / ∂ aspek)",
      isi:
        terbesar.b > 0.05
          ? `Bila "${terbesar.label}" naik 1 poin (aspek lain tetap), skor kehadiran diperkirakan naik ${desimal(terbesar.b, 2)} poin pada skala 1–5. Ini aspek dengan daya ungkit terbesar.`
          : "Belum ada aspek dengan efek marginal berarti terhadap kehadiran.",
    });
  } else if (b.lengkap.length >= 5) {
    aljabar.push({
      judul: "Model gabungan",
      isi: kurang(b.lengkap.length, MINIMAL_ANALISIS),
    });
  }

  // Laju respons harian: turunan dari jumlah kumulatif.
  if (b.urut.length >= 2) {
    const awal = new Date(
      `${hariWib(b.urut[0].created_at)}T00:00:00+07:00`,
    ).getTime();
    const akhir = new Date(
      `${hariWib(b.urut.at(-1)!.created_at)}T00:00:00+07:00`,
    ).getTime();
    const hari = Math.round((akhir - awal) / 86_400_000) + 1;
    if (hari >= 3) {
      const harian = Array.from({ length: hari }, () => 0);
      for (const r of b.urut)
        harian[
          Math.round(
            (new Date(`${hariWib(r.created_at)}T00:00:00+07:00`).getTime() -
              awal) /
              86_400_000,
          )
        ]++;
      const kumulatif = harian.reduce<number[]>(
        (acc, v) => [...acc, (acc.at(-1) ?? 0) + v],
        [],
      );
      const laju = turunan(kumulatif);
      const puncak = laju.indexOf(Math.max(...laju));
      const tglPuncak = new Date(awal + puncak * 86_400_000).toLocaleDateString(
        "id-ID",
        { timeZone: WIB, day: "numeric", month: "long" },
      );
      const lajuAkhir = laju.at(-1)!;
      kalkulus.push({
        judul: "Laju jawaban masuk (dN/dt)",
        isi:
          `Puncak sekitar ${tglPuncak} (±${desimal(laju[puncak], 1)} jawaban/hari). Laju di hari terakhir ±${desimal(lajuAkhir, 1)} jawaban/hari` +
          (lajuAkhir < laju[puncak] / 3
            ? "; sudah melandai, pengingat ulang bisa membantu."
            : "."),
      });
    }
  }
  if (!kalkulus.length)
    kalkulus.push({
      judul: "Menunggu data",
      isi: kurang(b.lengkap.length, MINIMAL_ANALISIS),
    });

  return [
    {
      kode: "struktur-data",
      judul: "Struktur data",
      metode:
        "Peta frekuensi, himpunan pilihan, dan matriks kemunculan bersama.",
      temuan: strukturData,
    },
    {
      kode: "algoritma",
      judul: "Algoritma",
      metode: "Pemilihan rakus (greedy set cover) dan pengurutan prioritas.",
      temuan: algoritma,
    },
    {
      kode: "statistika",
      judul: "Statistika dasar",
      metode:
        "Proporsi dengan selang kepercayaan Wilson 95%, rata-rata, median, simpangan baku.",
      temuan: statistika,
    },
    {
      kode: "logika",
      judul: "Logika",
      metode:
        "Aturan asosiasi “jika A maka B” dengan ukuran support, confidence, dan lift.",
      temuan: logika,
    },
    {
      kode: "aljabar-linear",
      judul: "Aljabar linear",
      metode: "Matriks korelasi Pearson dan regresi ridge β = (XᵀX + λI)⁻¹Xᵀy.",
      temuan: aljabar,
    },
    {
      kode: "kalkulus",
      judul: "Kalkulus",
      metode:
        "Turunan parsial model (efek marginal) dan turunan numerik jumlah kumulatif.",
      temuan: kalkulus,
    },
  ].map((s) =>
    s.temuan.length
      ? s
      : { ...s, temuan: [{ judul: "Menunggu data", isi: kurang(b.n, 1) }] },
  );
}
