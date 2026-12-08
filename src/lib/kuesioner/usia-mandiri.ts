/**
 * Kuesioner Generus: usia pelajar (SMP–SMA) hingga usia mandiri (tindak
 * lanjut FGD Penerobosan Muda-Mudi Pusat). Versi 2 (6 Des 2026) khusus usia
 * mandiri; versi 3 (8 Des 2026) menyesuaikan jenjang lewat `jenjangDari()`.
 * Versi 4 (Reno, 8 Des 2026): status muballigh/ot, status sarjana (gelar /
 * jurusan), dan kendaraan/tebengan.
 * Satu sumber untuk:
 *   - form multi-langkah di /kuesioner/generus (klien; alamat lama
 *     /kuesioner/usia-mandiri dialihkan ke sini),
 *   - validasi kiriman di route handler (server),
 *   - rekap pengembang di /dev/event/[slug].
 *
 * Murni (tanpa I/O), jadi aman dipakai di klien maupun server. Teks
 * pertanyaan mengikuti naskah dari Reno apa adanya; key jawaban snake_case.
 */
import { DESA_BOARDING, DESA_LAINNYA, PILIHAN_DESA, kelompokDesa } from "@/config/wilayah-bekasi-timur";
import { PESAN_KATA_KASAR, adaKataKasar } from "@/lib/teks/kata-kasar";
import { rapikanNamaOrang } from "@/lib/teks/nama";
import { DAFTAR_GELAR, gelarBaku } from "./gelar";
import { DAFTAR_JURUSAN, jurusanBaku, type SaranIsian } from "./jurusan";

export const SLUG_USIA_MANDIRI = "kuesioner-usia-mandiri-2026-12";
export const VERSI_KUESIONER = 4;
/** Kiriman yang selesai lebih cepat dari ini dianggap tidak wajar (bot). */
export const MINIMAL_DETIK_PENGISIAN = 40;

export type Jenjang = "pelajar" | "mandiri";
/**
 * `untuk`: opsi hanya ditampilkan untuk satu jenjang (kosong = semua).
 * `syarat`: opsi hanya ditampilkan bila syarat terpenuhi (mis. jenis kelamin).
 */
export type Opsi = { nilai: string; label: string; untuk?: Jenjang; syarat?: Syarat };
const opsi = (...label: string[]): Opsi[] => label.map((l) => ({ nilai: l, label: l }));
const hanya = (untuk: Jenjang, ...label: string[]): Opsi[] => label.map((l) => ({ nilai: l, label: l, untuk }));
const jika = (syarat: Syarat, ...label: string[]): Opsi[] => label.map((l) => ({ nilai: l, label: l, syarat }));

/** Syarat tampil pertanyaan/bagian (dihitung dari jawaban sebelumnya). */
export type Syarat = (j: Jawaban) => boolean;

type Dasar = { key: string; no: string; label: string; tampil?: Syarat };
export type Pertanyaan =
  | (Dasar & {
      jenis: "teks";
      wajib: boolean;
      min?: number;
      max: number;
      panjang?: boolean;
      placeholder?: string;
      /** Saran isian yang bisa dicari (boleh mengetik di luar daftar); `label` ikut dicari. */
      saran?: readonly SaranIsian[];
      /** Penyama ejaan saat disimpan (mis. "s.kom" → "S.Kom."), supaya rekap tidak pecah. */
      baku?: (t: string) => string;
    })
  | (Dasar & { jenis: "pilihan"; opsi: Opsi[] })
  | (Dasar & {
      jenis: "banyak";
      petunjuk: string;
      opsi: Opsi[];
      min: number;
      max: number;
      /** Opsi yang tidak boleh digabung dengan opsi lain. */
      eksklusif?: string;
      /** Opsi "Lainnya" yang membuka isian teks `${key}_lainnya`. */
      lainnya?: string;
    })
  | (Dasar & { jenis: "skala"; kiri: string; kanan: string })
  | (Dasar & { jenis: "matriks"; petunjuk: string; baris: Opsi[] })
  | { jenis: "wilayah"; no: string; tampil?: Syarat };

export type Langkah = {
  id: "A" | "B" | "C" | "D";
  judul: string;
  banner?: string;
  /** Bagian bersyarat (C pelajar / C mandiri). */
  tampil?: Syarat;
  pertanyaan: Pertanyaan[];
};

export const LAINNYA = "Lainnya";
export const TIDAK_ADA_KENDALA = "Tidak ada kendala berarti";

/** Kegiatan utama yang menandai usia pelajar (SMP–SMA). */
export const KEGIATAN_PELAJAR = ["Sekolah SMP/sederajat", "Sekolah SMA/SMK/sederajat"];

/**
 * Jenjang responden dari kegiatan utamanya: pelajar (SMP–SMA) atau mandiri
 * (kuliah/kerja/belum bekerja). Jawaban lama (sebelum versi 3) selalu mandiri.
 */
export function jenjangDari(j: Jawaban): Jenjang {
  return KEGIATAN_PELAJAR.includes(String(j.kegiatan ?? "")) ? "pelajar" : "mandiri";
}
const pelajar: Syarat = (j) => jenjangDari(j) === "pelajar";
const mandiri: Syarat = (j) => jenjangDari(j) === "mandiri";
const lakiLaki: Syarat = (j) => j.jenis_kelamin === "Laki-laki";
const perempuan: Syarat = (j) => j.jenis_kelamin === "Perempuan";

/** Status muballigh/ot "setempat" (memunculkan pertanyaan "Sudah pernah tugas?"). */
export const MUBALLIGH_SETEMPAT = ["Muballigh Setempat", "Muballighot Setempat"];
export const SARJANA_SUDAH = "Sudah";
export const SARJANA_KULIAH = "Sedang kuliah";

export const PEMBUKA = {
  judul: "Kuesioner Generus",
  sub: "Usia pelajar hingga usia mandiri · KMM Bekasi Timur",
  isi: "Jawabanmu membantu pengurus menyusun pengajian dan kegiatan yang benar-benar pas buat generus, dari usia pelajar (SMP–SMA) sampai usia mandiri. Pertanyaannya menyesuaikan jenjangmu dan butuh sekitar 5 menit. Jawabanmu dijaga kerahasiaannya: hanya dibaca tim evaluasi dan tidak ditampilkan ke publik.",
  tombol: "Mulai",
};

/**
 * Isi pertanyaan disusun dari kuesioner Usia Mandiri (versi 2) ditambah
 * temuan Laporan Hasil FGD Penerobosan Muda-Mudi Bekasi Timur (1 Nov 2026):
 * kehadiran & kendala, teman sebaya, dukungan orang tua, metode pengajian,
 * keseharian usia pelajar (waktu, HP, pergaulan), sarana asrama (Boarding),
 * dan kesiapan menikah usia mandiri. Key & opsi lama dipertahankan supaya
 * 166 jawaban versi 2 tetap terbaca di rekap yang sama.
 */
export const LANGKAH: Langkah[] = [
  {
    id: "A",
    judul: "Profil singkat",
    pertanyaan: [
      { jenis: "teks", key: "nama", no: "0", label: "Nama lengkap", wajib: true, min: 2, max: 60, placeholder: "Nama lengkap" },
      { jenis: "wilayah", no: "1" },
      { jenis: "pilihan", key: "usia", no: "2", label: "Rentang usia", opsi: opsi("12–14", "15–17", "18–20", "21–24", "25–29", "30+") },
      { jenis: "pilihan", key: "jenis_kelamin", no: "3", label: "Jenis kelamin", opsi: opsi("Laki-laki", "Perempuan") },
      {
        jenis: "pilihan",
        key: "kegiatan",
        no: "4",
        label: "Kegiatan utama saat ini",
        opsi: opsi(...KEGIATAN_PELAJAR, "Kuliah", "Kuliah sambil kerja", "Kerja shift", "Kerja non-shift", "Belum bekerja"),
      },
      {
        jenis: "pilihan",
        key: "status_muballigh",
        no: "5",
        label: "Status muballigh/muballighot",
        tampil: (j) => lakiLaki(j) || perempuan(j),
        opsi: [
          ...jika(lakiLaki, "Muballigh Tugasan", "Muballigh Setempat", "Belum menjadi muballigh"),
          ...jika(perempuan, "Muballighot Tugasan", "Muballighot Setempat", "Belum menjadi muballighot"),
        ],
      },
      {
        jenis: "pilihan",
        key: "pernah_tugas",
        no: "5a",
        label: "Sudah pernah tugas?",
        tampil: (j) => MUBALLIGH_SETEMPAT.includes(String(j.status_muballigh)),
        opsi: opsi("Sudah", "Belum"),
      },
      {
        jenis: "pilihan",
        key: "status_sarjana",
        no: "6",
        label: "Status sarjana",
        tampil: mandiri,
        opsi: opsi(SARJANA_SUDAH, SARJANA_KULIAH, "Belum"),
      },
      {
        jenis: "teks",
        key: "gelar",
        no: "6a",
        label: "Apa gelar terakhirmu?",
        wajib: true,
        min: 2,
        max: 40,
        placeholder: "Ketik untuk mencari, mis. S.Kom. atau Sarjana Komputer",
        saran: DAFTAR_GELAR.map((x) => ({ nilai: x.gelar, label: x.nama })),
        baku: gelarBaku,
        tampil: (j) => mandiri(j) && j.status_sarjana === SARJANA_SUDAH,
      },
      {
        jenis: "teks",
        key: "jurusan",
        no: "6a",
        label: "Apa jurusan kuliahmu?",
        wajib: true,
        min: 2,
        max: 80,
        placeholder: "Ketik untuk mencari, mis. Teknik Informatika",
        saran: DAFTAR_JURUSAN,
        baku: jurusanBaku,
        tampil: (j) => mandiri(j) && j.status_sarjana === SARJANA_KULIAH,
      },
    ],
  },
  {
    id: "B",
    judul: "Kehadiran pengajian",
    pertanyaan: [
      {
        jenis: "pilihan",
        key: "frekuensi_hadir",
        no: "7",
        label: "Seberapa sering kamu hadir pengajian kelompok dalam 3 bulan terakhir?",
        opsi: opsi("Hampir selalu", "Sering", "Kadang-kadang", "Jarang", "Hampir tidak pernah"),
      },
      {
        jenis: "banyak",
        key: "kendala_hadir",
        no: "8",
        label: "Apa kendala terbesarmu untuk hadir?",
        petunjuk: "Pilih maksimal 3",
        min: 1,
        max: 3,
        lainnya: LAINNYA,
        opsi: [
          ...hanya("mandiri", "Bentrok jam kerja/shift/kuliah", "Minder digabung dengan adik-adik pelajar"),
          ...hanya("pelajar", "Jadwal sekolah/tugas menumpuk", "Bangun kesiangan/kurang tidur"),
          ...opsi(
            "Tidak ada teman sebaya/merasa minder",
            "Pengajian terasa monoton",
            "Jarak/kendaraan/ongkos",
            "Rasa malas/capek",
            "Keasyikan main HP/gim",
            "Info jadwal mendadak",
            "Kurang dukungan orang tua",
            LAINNYA,
          ),
        ],
      },
      {
        jenis: "banyak",
        key: "waktu_memungkinkan",
        no: "9",
        label: "Kapan waktu yang paling memungkinkan buatmu?",
        petunjuk: "Boleh pilih lebih dari satu",
        min: 1,
        max: 6,
        opsi: [
          ...hanya("pelajar", "Sore hari sepulang sekolah"),
          ...opsi("Malam hari kerja", "Sabtu malam", "Minggu pagi", "Minggu sore", "Daring/online"),
        ],
      },
      {
        jenis: "pilihan",
        key: "teman_sebaya",
        no: "10",
        label: "Apakah ada teman sebaya yang biasa berangkat atau hadir bareng denganmu?",
        opsi: opsi("Ada, cukup banyak", "Ada, satu-dua orang", "Tidak ada"),
      },
      {
        jenis: "pilihan",
        key: "kendaraan",
        no: "11",
        label: "Bagaimana kondisi kendaraanmu untuk berangkat mengaji?",
        opsi: opsi(
          "Punya kendaraan & siap memberi tebengan teman",
          "Punya kendaraan sendiri/diantar orang tua",
          "Tidak ada kendaraan, butuh barengan",
        ),
      },
      {
        jenis: "pilihan",
        key: "dukungan_orang_tua",
        no: "12",
        label: "Seberapa sering orang tua mengingatkan atau mendukungmu mengaji?",
        opsi: opsi("Selalu", "Sering", "Kadang-kadang", "Jarang", "Tidak pernah"),
      },
      {
        jenis: "banyak",
        key: "format_diminati",
        no: "13",
        label: "Format apa yang paling bikin kamu mau datang?",
        petunjuk: "Pilih tepat 3",
        min: 3,
        max: 3,
        opsi: [
          ...opsi("Sharing/diskusi interaktif", "Kegiatan outdoor/rihlah", "Olahraga/komunitas hobi"),
          ...hanya("pelajar", "Ice breaking, games & kuis berhadiah", "Kelas khusus yang sudah khatam materi"),
          ...hanya("mandiri", "Materi karier, finansial & keluarga", "Kelas terpisah dari pelajar", "Kelas fleksibel untuk pekerja shift"),
          ...opsi("Pengajian bergilir di rumah jamaah", "Mangkulan materi yang mendalam"),
        ],
      },
      {
        jenis: "matriks",
        key: "penilaian_pengajian",
        no: "14",
        label: "Nilai pengajian kelompokmu saat ini",
        petunjuk: "1 = sangat kurang, 5 = sangat baik",
        baris: [
          { nilai: "materi_relevan", label: "Materi relevan dengan kehidupanku" },
          { nilai: "cara_menyampaikan", label: "Cara pengajar menyampaikan menarik, tidak monoton" },
          { nilai: "suasana_akrab", label: "Suasananya akrab dan nyaman" },
          { nilai: "info_jelas", label: "Info jadwal jelas dan jauh-jauh hari" },
          { nilai: "tepat_waktu", label: "Mulai dan selesai tepat waktu" },
          { nilai: "tempat_nyaman", label: "Tempatnya nyaman (kipas/AC, pengeras suara, parkir)" },
        ],
      },
    ],
  },
  {
    id: "C",
    judul: "Keseharian",
    banner: "Bagian ini sifatnya pribadi. Jawab sejujurnya ya, jawabanmu hanya dibaca tim evaluasi.",
    tampil: pelajar,
    pertanyaan: [
      {
        jenis: "pilihan",
        key: "shalat_tepat_waktu",
        no: "15",
        label: "Seberapa sering kamu shalat lima waktu tepat waktu?",
        opsi: opsi("Hampir selalu", "Sering", "Kadang-kadang", "Jarang"),
      },
      {
        jenis: "pilihan",
        key: "waktu_hp",
        no: "16",
        label: "Berapa lama kamu main HP/gim dalam sehari, di luar keperluan sekolah?",
        opsi: opsi("Kurang dari 1 jam", "1–3 jam", "3–5 jam", "Lebih dari 5 jam"),
      },
      {
        jenis: "banyak",
        key: "tantangan_pelajar",
        no: "17",
        label: "Tantangan terbesar yang kamu rasakan saat ini",
        petunjuk: "Pilih 1–3",
        min: 1,
        max: 3,
        eksklusif: TIDAK_ADA_KENDALA,
        lainnya: LAINNYA,
        opsi: opsi(
          "Membagi waktu sekolah, ibadah & mengaji",
          "Pengaruh teman/lingkungan pergaulan",
          "Keasyikan HP/gim",
          "Komunikasi dengan orang tua",
          "Kurang paham materi pengajian",
          "Ikut-ikutan tren (takut ketinggalan)",
          TIDAK_ADA_KENDALA,
          LAINNYA,
        ),
      },
      {
        jenis: "banyak",
        key: "dukungan_pelajar",
        no: "18",
        label: "Dukungan apa yang paling kamu butuhkan?",
        petunjuk: "Pilih 1–3",
        min: 1,
        max: 3,
        opsi: opsi(
          "Acara keakraban remaja",
          "Teman berangkat bareng",
          "Pengajian lebih interaktif (ice breaking, games)",
          "Kelas khusus yang sudah khatam materi",
          "Bimbingan mengatur waktu & HP",
          "Tempat cerita/curhat dengan pengurus",
          "Orang tua menasihati dengan lembut & mau mendengar",
          "Pengajian daring sebagai pengganti",
        ),
      },
      {
        jenis: "banyak",
        key: "kendala_asrama",
        no: "19",
        label: "Apa kendala terbesar di asrama/pondok?",
        petunjuk: "Pilih 1–3",
        min: 1,
        max: 3,
        eksklusif: TIDAK_ADA_KENDALA,
        lainnya: LAINNYA,
        tampil: (j) => j.desa === DESA_BOARDING,
        opsi: opsi(
          "Kamar panas/bocor atau kurang kipas",
          "Kasur rusak/kurang",
          "Kamar mandi/WC (antre, mampet)",
          "Tidak ada tempat olahraga/bersantai",
          "Tidak ada tempat mencuci",
          "Makanan kurang bergizi",
          "Keamanan barang",
          "Kurang dekat dengan pengurus pondok",
          TIDAK_ADA_KENDALA,
          LAINNYA,
        ),
      },
    ],
  },
  {
    id: "C",
    judul: "Kesiapan menikah",
    banner: "Bagian ini sifatnya pribadi. Jawab sejujurnya ya, jawabanmu hanya dibaca tim evaluasi.",
    tampil: mandiri,
    pertanyaan: [
      { jenis: "skala", key: "kesiapan_diri", no: "20", label: "Seberapa siap kamu merasa untuk menikah?", kiri: "Belum siap", kanan: "Sangat siap" },
      {
        jenis: "pilihan",
        key: "target_menikah",
        no: "21",
        label: "Kapan target menikahmu?",
        opsi: opsi("Dalam 1 tahun ke depan", "1–2 tahun lagi", "3–5 tahun lagi", "Lebih dari 5 tahun", "Belum punya target"),
      },
      {
        jenis: "banyak",
        key: "tantangan_menikah",
        no: "22",
        label: "Tantangan terbesar yang kamu rasakan",
        petunjuk: "Pilih 1–3",
        min: 1,
        max: 3,
        eksklusif: TIDAK_ADA_KENDALA,
        lainnya: LAINNYA,
        opsi: opsi(
          "Kesiapan finansial",
          "Kesiapan mental",
          "Lingkup pergaulan/kenalan sempit",
          "Kriteria (diri sendiri/orang tua)",
          "Restu orang tua",
          "Merasa ditekan/terburu-buru",
          "Takut/khawatir setelah melihat pernikahan yang gagal",
          "Ikut menanggung ekonomi keluarga",
          TIDAK_ADA_KENDALA,
          LAINNYA,
        ),
      },
      {
        jenis: "banyak",
        key: "dukungan_dibutuhkan",
        no: "23",
        label: "Dukungan apa yang paling kamu butuhkan?",
        petunjuk: "Pilih 1–3",
        min: 1,
        max: 3,
        opsi: opsi(
          "Konseling privat pranikah",
          "Pembekalan finansial & karier",
          "Info lowongan kerja",
          "Acara keakraban yang natural",
          "Mediasi komunikasi dengan orang tua",
          "Kelas pembekalan pranikah",
          "Acara UNIK dibagi per rentang usia",
          "Proses ta'aruf yang jujur & terjaga privasinya",
          "Bantuan biaya nikah/nikah bersama",
        ),
      },
      {
        jenis: "pilihan",
        key: "kenyamanan_unik_pnkb",
        no: "24",
        label: "Seberapa nyaman kamu dengan acara UNIK dan pendekatan Tim PNKB saat ini?",
        opsi: opsi("Sangat nyaman", "Nyaman", "Biasa saja", "Kurang nyaman", "Tidak nyaman", "Belum pernah ikut"),
      },
    ],
  },
  {
    id: "D",
    judul: "Peran & suara",
    pertanyaan: [
      {
        jenis: "teks",
        key: "keahlian",
        no: "25",
        label: "Skill / keahlian yang kamu kuasai",
        wajib: false,
        max: 200,
        placeholder: "Contoh: desain, editing video, MC, masak (opsional)",
      },
      {
        jenis: "pilihan",
        key: "kesediaan_terlibat",
        no: "26",
        label: "Mau ikut terlibat membuat kegiatan muda-mudi lebih baik?",
        opsi: opsi("Mau jadi panitia event muda-mudi", "Mau menyumbang ide", "Belum dulu"),
      },
      {
        jenis: "teks",
        key: "satu_perubahan",
        no: "27",
        label: "Satu hal yang paling ingin kamu ubah dari kegiatan muda-mudi?",
        wajib: false,
        max: 500,
        panjang: true,
        placeholder: "Tulis di sini (opsional)",
      },
    ],
  },
];

/** Bagian yang tampil untuk jawaban ini (selalu 4: A, B, C sesuai jenjang, D). */
export function langkahTampil(j: Jawaban): Langkah[] {
  return LANGKAH.filter((l) => !l.tampil || l.tampil(j));
}

/** Pertanyaan yang tampil di satu bagian. */
export function pertanyaanTampil(l: Langkah, j: Jawaban): Pertanyaan[] {
  return l.pertanyaan.filter((p) => !p.tampil || p.tampil(j));
}

/** Opsi yang tampil untuk jenjang responden. */
export function opsiTampil(o: Opsi[], j: Jawaban): Opsi[] {
  const jj = jenjangDari(j);
  return o.filter((x) => (!x.untuk || x.untuk === jj) && (!x.syarat || x.syarat(j)));
}

/**
 * Buang pilihan yang tidak lagi berlaku setelah jenjang berganti (mis.
 * kegiatan diubah dari kuliah ke SMA), supaya isian tidak tertahan galat.
 */
export function rapikanPilihan(j: Jawaban): Jawaban {
  const hasil = { ...j };
  for (const l of LANGKAH) {
    for (const p of l.pertanyaan) {
      if (p.jenis !== "banyak" && p.jenis !== "pilihan") continue;
      const sah = new Set(opsiTampil(p.opsi, j).map((o) => o.nilai));
      const v = hasil[p.key];
      if (p.jenis === "banyak" && Array.isArray(v)) hasil[p.key] = v.filter((x) => sah.has(x));
      else if (p.jenis === "pilihan" && typeof v === "string" && !sah.has(v)) delete hasil[p.key];
    }
  }
  return hasil;
}

export const BERSEDIA_TERLIBAT = ["Mau jadi panitia event muda-mudi", "Mau menyumbang ide"];
export const TERIMA_KASIH_SUB = "Jawabanmu sudah tercatat.";

export type Jawaban = Record<string, unknown>;

/** Teks dirapikan: trim & spasi berulang jadi satu. */
export function rapikanTeks(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
}

/** Nomor WA Indonesia → "62xxxxxxxxxx", atau null bila tidak valid. */
export function normalisasiWhatsapp(v: unknown): string | null {
  const angka = rapikanTeks(v).replace(/[\s().-]/g, "");
  let n = angka.startsWith("+") ? angka.slice(1) : angka;
  if (!/^\d+$/.test(n)) return null;
  if (n.startsWith("0")) n = `62${n.slice(1)}`;
  else if (n.startsWith("8")) n = `62${n}`;
  return /^628\d{7,12}$/.test(n) ? n : null;
}

const SKOR = new Set([1, 2, 3, 4, 5]);

/** Galat pertama satu pertanyaan, atau null bila sudah benar. */
export function galatPertanyaan(p: Pertanyaan, j: Jawaban): string | null {
  switch (p.jenis) {
    case "teks": {
      const t = rapikanTeks(j[p.key]);
      if (!t) return p.wajib ? `${p.label} wajib diisi.` : null;
      if (p.min && t.length < p.min) return `${p.label} minimal ${p.min} karakter.`;
      if (t.length > p.max) return `${p.label} maksimal ${p.max} karakter.`;
      if (adaKataKasar(t)) return PESAN_KATA_KASAR;
      return null;
    }
    case "pilihan":
      return opsiTampil(p.opsi, j).some((o) => o.nilai === j[p.key]) ? null : "Mohon pilih salah satu.";
    case "skala":
      return SKOR.has(Number(j[p.key])) && Number.isInteger(j[p.key]) ? null : "Mohon pilih nilai 1–5.";
    case "matriks": {
      const isi = j[p.key];
      if (!isi || typeof isi !== "object" || Array.isArray(isi)) return "Mohon isi semua baris.";
      const r = isi as Record<string, unknown>;
      return p.baris.every((b) => Number.isInteger(r[b.nilai]) && SKOR.has(r[b.nilai] as number))
        ? null
        : "Mohon isi semua baris.";
    }
    case "banyak": {
      const v = j[p.key];
      if (!Array.isArray(v)) return "Mohon pilih minimal satu.";
      const sah = new Set(opsiTampil(p.opsi, j).map((o) => o.nilai));
      if (v.some((x) => typeof x !== "string" || !sah.has(x)) || new Set(v).size !== v.length) {
        return "Pilihan tidak dikenali.";
      }
      if (p.eksklusif && v.includes(p.eksklusif) && v.length > 1) {
        return `"${p.eksklusif}" tidak bisa dipilih bersama pilihan lain.`;
      }
      if (p.min === p.max && v.length !== p.min) return `Mohon pilih tepat ${p.min}.`;
      if (v.length < p.min) return `Mohon pilih minimal ${p.min}.`;
      if (v.length > p.max) return `Maksimal ${p.max} pilihan.`;
      if (p.lainnya && v.includes(p.lainnya)) {
        const t = rapikanTeks(j[`${p.key}_lainnya`]);
        if (t.length < 2) return 'Mohon tuliskan isian "Lainnya".';
        if (t.length > 200) return 'Isian "Lainnya" maksimal 200 karakter.';
        if (adaKataKasar(t)) return PESAN_KATA_KASAR;
      }
      return null;
    }
    case "wilayah": {
      const desa = j.desa;
      if (typeof desa !== "string" || !PILIHAN_DESA.includes(desa)) return "Mohon pilih asal desa.";
      if (desa === DESA_BOARDING) return null;
      if (desa === DESA_LAINNYA) {
        const nd = rapikanTeks(j.desa_lainnya);
        const nk = rapikanTeks(j.kelompok);
        if (nd.length < 2 || nd.length > 60) return "Mohon tuliskan nama desa (2–60 karakter).";
        if (nk.length < 1 || nk.length > 60) return "Mohon tuliskan nama kelompok.";
        if (adaKataKasar(nd) || adaKataKasar(nk)) return PESAN_KATA_KASAR;
        return null;
      }
      return kelompokDesa(desa).includes(String(j.kelompok)) ? null : "Mohon pilih asal kelompok.";
    }
  }
}

/** Galat-galat yang menahan tombol "Lanjut" di satu langkah. */
export function galatLangkah(l: Langkah, j: Jawaban): string[] {
  const galat = pertanyaanTampil(l, j)
    .map((p) => galatPertanyaan(p, j))
    .filter((g): g is string => g !== null);
  if (l.id === "D" && BERSEDIA_TERLIBAT.includes(String(j.kesediaan_terlibat))) {
    const wa = rapikanTeks(j.whatsapp);
    if (wa && !normalisasiWhatsapp(wa)) galat.push("Nomor WhatsApp belum benar (contoh: 0812xxxxxxx).");
  }
  return galat;
}

/**
 * Validasi penuh di server: hanya key yang dikenal yang disimpan (key lain
 * dibuang), teks dirapikan, WA dinormalisasi. Klien tidak dipercaya.
 */
export function validasiJawaban(masuk: unknown): { ok: true; answers: Jawaban } | { ok: false; galat: string } {
  if (!masuk || typeof masuk !== "object" || Array.isArray(masuk)) return { ok: false, galat: "Format jawaban tidak dikenali." };
  const j = masuk as Jawaban;
  const tampil = langkahTampil(j);
  for (const l of tampil) {
    const g = galatLangkah(l, j);
    if (g.length) return { ok: false, galat: `Bagian ${l.id}: ${g[0]}` };
  }

  const keluar: Jawaban = { versi: VERSI_KUESIONER };
  // Hanya bagian & pertanyaan yang tampil yang disimpan (jenjang lain dibuang).
  for (const l of tampil) {
    for (const p of pertanyaanTampil(l, j)) {
      if (p.jenis === "wilayah") {
        const desa = j.desa as string;
        keluar.desa = desa;
        if (desa === DESA_BOARDING) keluar.kelompok = null;
        else if (desa === DESA_LAINNYA) {
          keluar.desa_lainnya = rapikanTeks(j.desa_lainnya);
          keluar.kelompok = rapikanTeks(j.kelompok);
        } else keluar.kelompok = j.kelompok;
      } else if (p.jenis === "teks") {
        const t = p.key === "nama" ? rapikanNamaOrang(j[p.key]) : rapikanTeks(j[p.key]);
        keluar[p.key] = (t && p.baku ? p.baku(t) : t) || null;
      } else if (p.jenis === "matriks") {
        const r = j[p.key] as Record<string, number>;
        keluar[p.key] = Object.fromEntries(p.baris.map((b) => [b.nilai, r[b.nilai]]));
      } else if (p.jenis === "banyak") {
        const v = j[p.key] as string[];
        // Simpan sesuai urutan opsi, supaya rekap & CSV konsisten.
        keluar[p.key] = p.opsi.map((o) => o.nilai).filter((o) => v.includes(o));
        if (p.lainnya && v.includes(p.lainnya)) keluar[`${p.key}_lainnya`] = rapikanTeks(j[`${p.key}_lainnya`]);
      } else {
        keluar[p.key] = j[p.key];
      }
    }
  }
  keluar.whatsapp = BERSEDIA_TERLIBAT.includes(String(j.kesediaan_terlibat)) ? normalisasiWhatsapp(j.whatsapp) : null;
  return { ok: true, answers: keluar };
}

/** Semua pertanyaan non-wilayah, berurutan (untuk rekap & CSV). */
export function semuaPertanyaan(): Exclude<Pertanyaan, { jenis: "wilayah" }>[] {
  return LANGKAH.flatMap((l) => l.pertanyaan).filter(
    (p): p is Exclude<Pertanyaan, { jenis: "wilayah" }> => p.jenis !== "wilayah",
  );
}
