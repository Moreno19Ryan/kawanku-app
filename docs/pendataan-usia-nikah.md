# Pendataan Muda-Mudi Usia Nikah (Tim PNKB)

Permintaan Tim Pernikahan & Keluarga Bahagia (PNKB) Daerah Bekasi Timur,
disetujui Reno (Des 2026). Mockup: artifact "Pendataan usia nikah".

## Ringkas

- Alamat publik: `/pendataan/usia-nikah` (tanpa login). Diisi sendiri atau
  oleh pengurus (satu HP untuk banyak orang: tombol "Isi data berikutnya"
  mempertahankan data pengisi, wilayah, dan kontak KI/PNKB).
- Memakai tabel event kuesioner (`events` / `event_responses`, slug
  `pendataan-usia-nikah-2026-12`). Dibuka/ditutup pengembang lewat saklar di
  `/dev/event/pendataan-usia-nikah-2026-12`. Baris event dibuat oleh migrasi
  `20261221090000_pendataan_usia_nikah` dalam keadaan **tertutup**.
- Hanya pengembang (`sistem.kelola`) yang bisa membaca data (RLS), lalu
  menyerahkannya ke Tim PNKB lewat CSV atau laporan lengkap.

## Isian (semua wajib)

Pengisi (diri sendiri/pengurus + nama pengurus), persetujuan yang
bersangkutan, nama lengkap, jenis kelamin, tempat & tanggal lahir (usia
18–70), anak ke-…dari…bersaudara, suku (±770 suku, boleh ketik sendiri),
tinggi & berat badan, status (L: Belum menikah/Duda; P: Belum
menikah/Janda), pendidikan terakhir (SD–S3), pekerjaan (107 pekerjaan KTP +
Muballigh/ot Tugasan, boleh ketik sendiri), hobi (pilihan ganda, maks. 10,
+ Lainnya), dapukan (pilih satu; Ru'yah = jamaah tanpa dapukan), akhlaq
(hanya bila diisi pengurus, keterangan singkat), desa, kelompok, nama & No.
HP KI kelompok, nama & No. HP Tim PNKB kelompok. No. HP yang bersangkutan
sengaja tidak diminta (kontak lewat KI/PNKB).

Validasi sama di form & server: `src/lib/pendataan/usia-nikah.ts`
(`LANGKAH`, `validasiUsiaNikah`, terdaftar di `/api/kuesioner/[slug]`).

## Keluaran

- Halaman pengembang: status & saklar, jumlah per desa/kelompok (L/P),
  ringkasan, kemungkinan data ganda (nama + tanggal lahir sama), daftar data
  + hapus.
- CSV: `/api/dev/event/pendataan-usia-nikah-2026-12/csv` (semua kolom).
- Laporan cetak `/cetak/pendataan/usia-nikah?format=ringkas|lengkap`
  (Unduh PDF):
  - ringkas: angka gabungan (wilayah, jenis kelamin, usia, pendidikan,
    status, dapukan), tanpa nama, tinggi, berat, akhlaq;
  - lengkap (RAHASIA): tabel per orang, A4 mendatar.

## Penyimpanan

Tinggi/berat badan biasanya tidak disimpan di KawanKu (CLAUDE.md); untuk
pendataan ini Reno memutuskan mengumpulkannya, hanya untuk Tim PNKB.
Data **tetap disimpan dulu**; Claude mengingatkan Reno untuk menghapusnya
setelah data diserahkan dan diolah Tim PNKB. Nama & No. HP KI/PNKB dirapikan
bersama setelah tautan ditutup.
