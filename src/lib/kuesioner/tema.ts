/**
 * Pengodean tema jawaban terbuka (murni). Tiap jawaban dicocokkan dengan
 * kamus kata kunci per tema, mirip "coding" pada analisis tematik survei:
 * satu jawaban boleh masuk beberapa tema, lalu dihitung berapa jawaban per
 * tema. Lebih bermakna daripada menghitung kata satu per satu, karena
 * "rihlah", "touring", dan "ke curug" terkumpul di tema yang sama.
 *
 * Kamus disusun dari jawaban nyata kuesioner muda-mudi (6 Des 2026) dan
 * boleh ditambah bila muncul istilah baru.
 */

export type Tema = { kunci: string; label: string; pola: RegExp };

export const DAFTAR_TEMA: Tema[] = [
  {
    kunci: "outdoor",
    label: "Kegiatan outdoor & rihlah",
    pola: /outdoor|rihlah|touring|jalan[\s-]*jalan|camping|kemah|piknik|wisata|curug|healing|main bareng|ke luar|keluar kota|anjangsana/i,
  },
  {
    kunci: "olahraga",
    label: "Olahraga & komunitas hobi",
    pola: /olahraga|futsal|sepak ?bola|\bbola\b|badminton|voli|lari|sepeda|gowes|hobi|komunitas/i,
  },
  {
    kunci: "akrab",
    label: "Keakraban & kumpul santai",
    pola: /akrab|kumpul|ngopi|nongkrong|kebersamaan|bersama[\s-]*sama|teman|sefrekuensi|circle|kucil|minder|samper|sebaya|nyaman/i,
  },
  {
    kunci: "materi",
    label: "Materi relevan & interaktif",
    pola: /relevan|relate|interaktif|diskusi|sharing|tren|kekinian|gen ?z|games?\b|quiz|kuis|ice ?breaking|monoton|bosan|membosankan|variasi|beda dari biasa/i,
  },
  {
    kunci: "karier",
    label: "Loker, karier & finansial",
    pola: /loker|lowongan|karier|karir|pelatihan|finansial|keuangan|bisnis|usaha|wirausaha|investasi|ekonomi/i,
  },
  {
    kunci: "waktu",
    label: "Jadwal, durasi & ketepatan waktu",
    pola: /jadwal|\bjam\b|durasi|tepat waktu|on ?time|telat|terlambat|kelamaan|terlalu lama|shift|online|daring|mendadak/i,
  },
  {
    kunci: "nasehat",
    label: "Cara menasehati yang mengajak",
    pola: /nasehat|nasihat|menekan|ditekan|menggurui|memaksa|terburu|mengajak|mengingatkan/i,
  },
  {
    kunci: "nikah",
    label: "Pernikahan & pembekalan pranikah",
    pola: /nikah|jodoh|pranikah|ta.?aruf|pnkb|unik\b|cerai/i,
  },
  {
    kunci: "fasilitas",
    label: "Konsumsi, tempat & sarana",
    pola: /konsumsi|snack|tempat|fasilitas|kendaraan|ongkos|jemput/i,
  },
];

/** Tema yang cocok untuk satu jawaban. */
export function kodeTema(teks: string): string[] {
  return DAFTAR_TEMA.filter((t) => t.pola.test(teks)).map((t) => t.kunci);
}

/** Jumlah jawaban per tema (urut terbanyak), plus berapa jawaban yang bertema. */
export function hitungTema(isi: readonly string[]): { tema: { label: string; jumlah: number }[]; bertema: number } {
  const hitung = new Map<string, number>();
  let bertema = 0;
  for (const t of isi) {
    const k = kodeTema(t);
    if (k.length) bertema++;
    for (const x of k) hitung.set(x, (hitung.get(x) ?? 0) + 1);
  }
  return {
    tema: DAFTAR_TEMA.filter((t) => hitung.get(t.kunci)).map((t) => ({ label: t.label, jumlah: hitung.get(t.kunci)! })).sort((a, b) => b.jumlah - a.jumlah),
    bertema,
  };
}
