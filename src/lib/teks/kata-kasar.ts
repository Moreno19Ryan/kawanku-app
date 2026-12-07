/**
 * Penyaring kata kasar, jorok, dan sangat sensitif (murni, dipakai di
 * browser & server). Dipakai form publik (kuesioner) supaya isian tetap
 * santun, dan laporan supaya isian lama yang terlanjur masuk tersensor.
 *
 * Daftar disusun dari kata makian bahasa Indonesia, Jawa, Sunda, dan gaul
 * yang umum dibahas di kajian & artikel makian daerah (mis. kajian
 * Wijana tentang kata kasar bahasa Jawa, Tirto tentang makian Sunda, Mojok
 * tentang makian daerah) serta daftar terbuka kata kasar bahasa Indonesia.
 * Sengaja tidak memuat kata yang lazim dipakai wajar di lingkungan
 * pengajian (mis. setan, iblis, kafir, bodoh) supaya tidak salah tolak.
 *
 * Pencocokan per kata setelah dirapikan: huruf kecil, angka/simbol pengganti
 * huruf (4→a, 1→i, 0→o, 3→e, 5→s, 7→t, @→a, $→s) dikembalikan, huruf
 * berulang dipadatkan ("anjiiing" → "anjing"), dan huruf yang dipisah spasi
 * atau titik ("a n j i n g", "k.o.n.t.o.l") disatukan.
 */

/** Akar kata (sudah dalam bentuk dipadatkan). Boleh diikuti akhiran umum. */
const AKAR = [
  // Umpatan umum & turunan gaul
  "anjing", "anjeng", "anying", "anjir", "anjer", "anjrit", "anjrot", "anjay", "njir", "njing", "bjir", "anjg", "ajg", "anj",
  "bangsat", "bgst", "bngst", "bajingan", "brengsek", "bangke", "keparat", "kampret", "sialan", "bacot", "bct",
  "babi", "monyet", "kunyuk", "tai", "taik", "tahi", "taek", "tae",
  // Merendahkan
  "goblok", "goblog", "gblk", "tolol", "tlol", "bego", "begok", "idiot", "dungu", "geblek", "pea", "budek",
  // Jorok / seksual
  "kontol", "kntl", "memek", "meki", "pepek", "pukimak", "puki", "kimak", "pantek", "peler", "pler", "titit",
  "jembut", "itil", "toket", "tetek", "ngentot", "ngentod", "entot", "entod", "ngewe", "ewe", "coli", "colmek",
  "bokep", "sange", "sangean", "horni", "horny", "porno", "mesum", "cabul", "perkosa",
  "lonte", "pelacur", "perek", "jablay", "sundal", "jalang", "germo", "bencong", "banci",
  // Jawa
  "jancok", "jancuk", "dancok", "dancuk", "jancik", "cok", "cuk", "jamput", "asu", "asw", "bajigur", "ndasmu", "congor",
  "matamu", "telek", "picek",
  // Sunda & daerah lain
  "kehed", "belegug", "cukimai", "pukimai", "kimbek", "kanjut",
  // Inggris
  "fuck", "fck", "fak", "fuk", "shit", "bitch", "bastard", "asshole", "dick", "pussy", "cunt", "motherfucker", "wtf", "stfu", "porn", "sex", "sexy",
];

/**
 * Kata pendek yang juga kata wajar bila berdiri dalam kalimat biasa: hanya
 * ditolak bila tepat sama (tanpa akhiran), mis. "tai" ditolak tetapi
 * "taiwan" tidak.
 */
const HANYA_TEPAT = new Set(["cok", "cuk", "tae", "ewe", "pea", "fak", "asw", "anj", "tai", "sex", "budek", "matamu"]);

/** Akhiran yang boleh menempel ("anjingnya", "kontolmu", "bangsatlah"). */
const AKHIRAN = ["", "nya", "mu", "ku", "lu", "lo", "loe", "an", "in", "kan", "i", "k", "h", "lah", "dah", "ing", "s", "er"];

/** Kata wajar yang kebetulan berawalan/berakhiran mirip: tidak ditolak. */
const PENGECUALIAN = new Set(["asuh", "asuhan", "asumsi", "asus", "asui", "cukup", "cokelat", "coklat", "fakta", "fakir", "dicky", "perekan"]);

const PETA_LEET: Record<string, string> = { "4": "a", "@": "a", "1": "i", "!": "i", "0": "o", "3": "e", "5": "s", "$": "s", "7": "t", "9": "g" };

function padatkan(kata: string): string {
  return kata.replace(/(.)\1+/g, "$1");
}

const SET_AKAR = new Set(AKAR.map(padatkan));

/** Apakah satu kata (sudah dirapikan & dipadatkan) termasuk kata kasar? */
function kataKasar(k: string): boolean {
  if (k.length < 2 || PENGECUALIAN.has(k)) return false;
  if (SET_AKAR.has(k)) return true;
  for (const a of AKHIRAN) {
    if (!a || !k.endsWith(a)) continue;
    const akar = k.slice(0, -a.length);
    if (SET_AKAR.has(akar) && !HANYA_TEPAT.has(akar) && !PENGECUALIAN.has(k)) return true;
  }
  return false;
}

/** Rapikan satu token mentah menjadi bentuk pembanding. */
function rapikanToken(t: string): string {
  const kecil = t.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const leet = [...kecil].map((c) => PETA_LEET[c] ?? c).join("");
  return padatkan(leet.replace(/[^a-z]/g, ""));
}

/**
 * Kata-kata pembanding dari teks: per kata, ditambah gabungan huruf tunggal
 * yang dipisah spasi/titik ("a n j i n g" → "anjing").
 */
function kataPembanding(teks: string): string[] {
  const mentah = teks.split(/[\s,;:!?"'()/\\|_-]+/).filter(Boolean);
  const hasil: string[] = [];
  let tunggal = "";
  const tutup = () => {
    if (tunggal.length >= 3) hasil.push(padatkan(tunggal));
    tunggal = "";
  };
  for (const m of mentah) {
    // "k.o.n.t.o.l" → huruf-huruf yang dipisah titik
    const bagian = m.split(".").filter(Boolean);
    if (bagian.length > 2 && bagian.every((b) => rapikanToken(b).length === 1)) {
      hasil.push(rapikanToken(bagian.join("")));
      continue;
    }
    const r = rapikanToken(m);
    if (r.length === 1) {
      tunggal += r;
      continue;
    }
    tutup();
    if (r) hasil.push(r);
  }
  tutup();
  return hasil;
}

/** True bila teks memuat kata kasar/jorok/sangat sensitif. */
export function adaKataKasar(teks: unknown): boolean {
  if (typeof teks !== "string" || !teks.trim()) return false;
  return kataPembanding(teks).some(kataKasar);
}

/**
 * Sensor untuk tampilan laporan: setiap kata kasar diganti huruf awalnya +
 * bintang ("anjing" → "a*****"). Huruf yang dipisah spasi tidak dibongkar
 * di sini; isian seperti itu cukup ditandai lewat `adaKataKasar()`.
 */
export function sensorKataKasar(teks: string): string {
  return teks.replace(/[^\s,;:!?"'()/\\|]+/g, (kata) => {
    const r = rapikanToken(kata);
    return r && kataKasar(r) ? `${kata[0]}${"*".repeat(Math.max(3, kata.length - 1))}` : kata;
  });
}

export const PESAN_KATA_KASAR = "Mohon maaf, isian ini memuat kata yang kurang pantas. Silakan diganti dengan kata yang lebih santun.";
