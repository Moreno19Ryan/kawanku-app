/**
 * Pilihan hobi untuk pendataan usia nikah (boleh lebih dari satu). Dirangkum
 * dari contoh hobi CNN Indonesia (2024), survei tren hobi (Tokopedia/Fimela,
 * Popbela), ditambah kegiatan yang dekat dengan generus. Dikelompokkan supaya
 * mudah dicari; "Lainnya" membuka isian teks.
 */
export const HOBI_LAINNYA = "Lainnya";

export const KELOMPOK_HOBI: readonly { judul: string; hobi: readonly string[] }[] = [
  {
    judul: "Keagamaan & belajar",
    hobi: ["Menghafal Al-Qur'an", "Mendengarkan kajian", "Kaligrafi", "Membaca", "Menulis", "Belajar bahasa asing"],
  },
  {
    judul: "Olahraga",
    hobi: [
      "Sepak bola",
      "Futsal",
      "Bulu tangkis",
      "Voli",
      "Basket",
      "Tenis meja",
      "Bersepeda",
      "Lari/jogging",
      "Berenang",
      "Senam",
      "Fitness/gym",
      "Bela diri",
      "Panahan",
      "Berkuda",
    ],
  },
  {
    judul: "Alam & perjalanan",
    hobi: ["Mendaki gunung", "Berkemah", "Memancing", "Traveling", "Berkebun", "Menanam hidroponik", "Memelihara hewan"],
  },
  {
    judul: "Seni & kreativitas",
    hobi: [
      "Menggambar",
      "Melukis",
      "Fotografi",
      "Videografi",
      "Desain grafis",
      "Membuat konten",
      "Bermain musik",
      "Bernyanyi/nasyid",
      "Kerajinan tangan",
      "Menjahit",
      "Merajut",
    ],
  },
  {
    judul: "Dapur",
    hobi: ["Memasak", "Membuat kue"],
  },
  {
    judul: "Teknologi & lainnya",
    hobi: [
      "Pemrograman",
      "Elektronika",
      "Otomotif",
      "Bermain gim",
      "Catur",
      "Menonton film",
      "Mengoleksi barang",
      "Berdagang online",
      "Kegiatan sosial",
    ],
  },
];

export const DAFTAR_HOBI: readonly string[] = [...KELOMPOK_HOBI.flatMap((k) => k.hobi), HOBI_LAINNYA];
