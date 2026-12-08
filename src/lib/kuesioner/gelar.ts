/**
 * Daftar gelar untuk saran isian "Gelar terakhir" di Kuesioner Generus:
 * gelar akademik Indonesia (sarjana, sarjana terapan/D4, magister, doktor),
 * gelar profesi yang umum dipakai, dan gelar luar negeri yang lazim
 * (termasuk Lc. lulusan Timur Tengah). Isian generus disamakan ke bentuk
 * baku lewat `gelarBaku()` ("s.kom", "S Kom" → "S.Kom."), supaya rekap &
 * diagram tidak pecah karena beda ejaan. Gelar di luar daftar tetap diterima.
 */
type Gelar = { gelar: string; nama: string };

const g = (gelar: string, nama: string): Gelar => ({ gelar, nama });

export const DAFTAR_GELAR: readonly Gelar[] = [
  // Sarjana (S1)
  g("S.Kom.", "Sarjana Komputer"),
  g("S.T.", "Sarjana Teknik"),
  g("S.Si.", "Sarjana Sains"),
  g("S.Mat.", "Sarjana Matematika"),
  g("S.Stat.", "Sarjana Statistika"),
  g("S.E.", "Sarjana Ekonomi"),
  g("S.M.", "Sarjana Manajemen"),
  g("S.Ak.", "Sarjana Akuntansi"),
  g("S.Bns.", "Sarjana Bisnis"),
  g("S.H.", "Sarjana Hukum"),
  g("S.Pd.", "Sarjana Pendidikan"),
  g("S.Pd.I.", "Sarjana Pendidikan Islam"),
  g("S.Ag.", "Sarjana Agama"),
  g("S.H.I.", "Sarjana Hukum Islam"),
  g("S.E.I.", "Sarjana Ekonomi Islam"),
  g("S.Sos.", "Sarjana Sosial"),
  g("S.I.Kom.", "Sarjana Ilmu Komunikasi"),
  g("S.I.P.", "Sarjana Ilmu Politik"),
  g("S.A.P.", "Sarjana Administrasi Publik"),
  g("S.AB.", "Sarjana Administrasi Bisnis"),
  g("S.Psi.", "Sarjana Psikologi"),
  g("S.Hum.", "Sarjana Humaniora"),
  g("S.S.", "Sarjana Sastra"),
  g("S.Ds.", "Sarjana Desain"),
  g("S.Sn.", "Sarjana Seni"),
  g("S.Ars.", "Sarjana Arsitektur"),
  g("S.Ked.", "Sarjana Kedokteran"),
  g("S.K.G.", "Sarjana Kedokteran Gigi"),
  g("S.K.H.", "Sarjana Kedokteran Hewan"),
  g("S.Kep.", "Sarjana Keperawatan"),
  g("S.Keb.", "Sarjana Kebidanan"),
  g("S.Farm.", "Sarjana Farmasi"),
  g("S.Gz.", "Sarjana Gizi"),
  g("S.K.M.", "Sarjana Kesehatan Masyarakat"),
  g("S.Ftr.", "Sarjana Fisioterapi"),
  g("S.P.", "Sarjana Pertanian"),
  g("S.TP.", "Sarjana Teknologi Pertanian"),
  g("S.Pt.", "Sarjana Peternakan"),
  g("S.Hut.", "Sarjana Kehutanan"),
  g("S.Pi.", "Sarjana Perikanan"),
  g("S.Kel.", "Sarjana Kelautan"),
  g("S.Or.", "Sarjana Olahraga"),
  g("S.Par.", "Sarjana Pariwisata"),
  g("S.Li.", "Sarjana Lingkungan"),
  // Sarjana terapan (D4)
  g("S.Tr.T.", "Sarjana Terapan Teknik"),
  g("S.Tr.Kom.", "Sarjana Terapan Komputer"),
  g("S.Tr.Ak.", "Sarjana Terapan Akuntansi"),
  g("S.Tr.Bns.", "Sarjana Terapan Bisnis"),
  g("S.Tr.M.", "Sarjana Terapan Manajemen"),
  g("S.Tr.Kes.", "Sarjana Terapan Kesehatan"),
  g("S.Tr.Kep.", "Sarjana Terapan Keperawatan"),
  g("S.Tr.Keb.", "Sarjana Terapan Kebidanan"),
  g("S.Tr.Gz.", "Sarjana Terapan Gizi"),
  g("S.Tr.Par.", "Sarjana Terapan Pariwisata"),
  g("S.Tr.Ds.", "Sarjana Terapan Desain"),
  g("S.Tr.Sos.", "Sarjana Terapan Sosial"),
  g("S.Tr.P.", "Sarjana Terapan Pertanian"),
  g("S.Tr.Pi.", "Sarjana Terapan Perikanan"),
  g("S.Tr.Stat.", "Sarjana Terapan Statistika"),
  g("S.Tr.I.P.", "Sarjana Terapan Ilmu Pemerintahan"),
  // Profesi
  g("dr.", "Dokter"),
  g("drg.", "Dokter Gigi"),
  g("drh.", "Dokter Hewan"),
  g("apt.", "Apoteker"),
  g("Ns.", "Ners"),
  g("Bd.", "Bidan"),
  g("Ir.", "Insinyur"),
  g("Psikolog", "Psikolog"),
  // Magister (S2)
  g("M.Kom.", "Magister Komputer"),
  g("M.T.", "Magister Teknik"),
  g("M.Si.", "Magister Sains"),
  g("M.Stat.", "Magister Statistika"),
  g("M.M.", "Magister Manajemen"),
  g("M.E.", "Magister Ekonomi"),
  g("M.Ak.", "Magister Akuntansi"),
  g("M.H.", "Magister Hukum"),
  g("M.Kn.", "Magister Kenotariatan"),
  g("M.Pd.", "Magister Pendidikan"),
  g("M.Pd.I.", "Magister Pendidikan Islam"),
  g("M.Ag.", "Magister Agama"),
  g("M.Sos.", "Magister Sosial"),
  g("M.I.Kom.", "Magister Ilmu Komunikasi"),
  g("M.A.P.", "Magister Administrasi Publik"),
  g("M.Psi.", "Magister Psikologi"),
  g("M.Hum.", "Magister Humaniora"),
  g("M.Ds.", "Magister Desain"),
  g("M.Sn.", "Magister Seni"),
  g("M.Ars.", "Magister Arsitektur"),
  g("M.Kes.", "Magister Kesehatan"),
  g("M.K.M.", "Magister Kesehatan Masyarakat"),
  g("M.Kep.", "Magister Keperawatan"),
  g("M.Keb.", "Magister Kebidanan"),
  g("M.Farm.", "Magister Farmasi"),
  g("M.Gz.", "Magister Gizi"),
  g("M.Biomed.", "Magister Biomedik"),
  g("M.P.", "Magister Pertanian"),
  g("M.Tr.T.", "Magister Terapan Teknik"),
  // Doktor (S3)
  g("Dr.", "Doktor"),
  // Gelar lama (sebelum 1993)
  g("Drs.", "Doktorandus"),
  g("Dra.", "Doktoranda"),
  // Luar negeri
  g("Lc.", "Licence (Timur Tengah)"),
  g("B.A.", "Bachelor of Arts"),
  g("B.Sc.", "Bachelor of Science"),
  g("B.Eng.", "Bachelor of Engineering"),
  g("B.B.A.", "Bachelor of Business Administration"),
  g("B.Com.", "Bachelor of Commerce"),
  g("B.Ed.", "Bachelor of Education"),
  g("B.Des.", "Bachelor of Design"),
  g("LL.B.", "Bachelor of Laws"),
  g("MBBS", "Bachelor of Medicine, Bachelor of Surgery"),
  g("M.A.", "Master of Arts"),
  g("M.Sc.", "Master of Science"),
  g("M.Eng.", "Master of Engineering"),
  g("MBA", "Master of Business Administration"),
  g("M.Ed.", "Master of Education"),
  g("M.Phil.", "Master of Philosophy"),
  g("LL.M.", "Master of Laws"),
  g("MPH", "Master of Public Health"),
  g("Ph.D.", "Doctor of Philosophy"),
];

/** Kunci pembanding: huruf kecil tanpa spasi/titik/koma ("S. Kom" = "s.kom"). */
export const kunciGelar = (t: string) => t.toLowerCase().replace(/[\s.,]/g, "");

const PETA_GELAR = new Map(DAFTAR_GELAR.map((x) => [kunciGelar(x.gelar), x.gelar]));
// Ejaan lama/lazim yang mengarah ke gelar baku.
for (const [lama, baku] of [
  ["spdi", "S.Pd.I."],
  ["skm", "S.K.M."],
  ["sikom", "S.I.Kom."],
  ["mba", "MBA"],
  ["phd", "Ph.D."],
] as const) {
  if (!PETA_GELAR.has(lama)) PETA_GELAR.set(lama, baku);
}

/**
 * Gelar dalam bentuk baku bila dikenali (beda huruf besar/titik/spasi
 * diabaikan); selain itu teks apa adanya (sudah dirapikan pemanggil).
 */
export function gelarBaku(teks: string): string {
  return PETA_GELAR.get(kunciGelar(teks)) ?? teks;
}
