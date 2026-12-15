# Absensi (Fase 2)

Fase 2 dikerjakan bertahap:

- **2a (dokumen ini)**: sesi absensi, kartu QR (jalur 1), catat manual
  (kode, izin, sakit), dan rekap.
- **2b**: akun generus (username + PIN) dan QR layar berganti tiap menit
  (jalur 2).

Migrasi: `supabase/migrations/20261021180000_absensi_kartu_qr.sql`.
Tes: `supabase/tests/absensi_rls.test.sql`.

## Keputusan (Reno, 21 Okt 2026)

| Hal | Keputusan |
| --- | --- |
| Sasaran | Semua jamaah (kartu QR untuk semua). Jalur 2 khusus generus (2b). |
| Status | Hadir, izin (kuliah / kerja / lainnya), sakit. Tanpa keterangan bebas, karena data kesehatan tidak disimpan. |
| Pembuat sesi | Sesuai wilayah: admin desa (desa / kelompok mana pun), admin kelompok (kelompoknya), admin generus (sesi generus di wilayahnya). Sejak 24 Okt 2026 setiap sesi lahir dari pertemuan Kegiatan (lihat "Terikat pertemuan"). |
| Tahapan | 2a lalu 2b, masing-masing satu migrasi + PR. |

## Terikat pertemuan (Reno, 24 Okt 2026)

"Kalau ada absensi ya ada kegiatan": menu Kegiatan dan Absensi sinkron dan
serba otomatis. Migrasi `20261024090000_absensi_terikat_pertemuan`, tes
`absensi_terikat_pertemuan.test.sql`.

- **Setiap sesi punya satu pertemuan** (`sesi_absensi.pertemuan_id`, wajib &
  unik; `pertemuan.sesi_id` tetap terisi sebagai tautan balik). Insert tanpa
  pertemuan ditolak (hint `tanpa_pertemuan`), pertemuan libur ditolak (hint
  `dibatalkan`). Nama ("Kegiatan" / "Kegiatan · Kelompok"), wilayah, sasaran,
  mulai, dan selesai (mulai + durasi kegiatan) **diisi database dari
  pertemuannya** (trigger `atur_sesi`), bukan dari isian.
- **Tidak ada pembuatan sesi di menu Absensi.** Acara di luar jadwal dibuat
  sebagai agenda di Kegiatan; absensinya ikut terbuka sendiri.
- **Serba otomatis** (Reno, 26 Okt 2026; F2 migrasi
  `20261027090000_absensi_otomatis`): setiap kegiatan memilih jendela
  absensi **15, 30 (bawaan), 45, atau 60 menit** sebelum mulai s.d. sesudah
  selesai (`kegiatan.jendela_menit`, form Kegiatan → "Absensi terbuka").
  Sesi menyalinnya (`sesi_absensi.jendela_menit`, trigger `atur_sesi`) dan
  ikut berubah bila kegiatannya diubah (trigger `sinkron_jendela_sesi`).
  - **Database membuka absensi sendiri tiap menit** lewat pg_cron (tugas
    `kawanku-buka-absensi` → `private.buka_absensi_otomatis()`): pertemuan
    rutin (dari jadwal, ±1 hari) atau agenda yang terjadwal, aktif, sedang di
    jendelanya, dan belum punya sesi langsung dibuatkan pertemuan + sesinya.
    Saklar fitur `absensi` per kelompok dihormati (`private.absensi_menyala`,
    fail-open). Satu pertemuan yang gagal tidak menghentikan yang lain.
  - Cadangan di aplikasi: `siapkanAbsensiOtomatis`
    (`src/lib/absensi/otomatis.ts` → RPC `buka_absensi_pertemuan`,
    idempoten) saat admin membuka Beranda, Absensi, atau halaman pertemuan.
    Tidak ada tombol Buka/Tutup.
  - Sesi paling cepat dibuat sesuai jendelanya (trigger `cek_waktu_sesi`).
  - Pertemuan yang lewat tanpa absensi (mis. sebelum F2) bisa dicatat lewat
    tombol "Catat absensi susulan" di halaman pertemuan.
- **Libur/batal** (pilihan a): menandai pertemuan libur menghapus sesi beserta
  semua catatannya (trigger `sinkron_sesi`); aplikasi meminta konfirmasi
  dengan jumlah catatan. Diaktifkan lagi → absensi bisa dibuka ulang dan izin
  yang sudah disetujui diterapkan otomatis.
- **Pindah waktu**: mengubah waktu pertemuan menggeser mulai & selesai sesi
  (durasi tetap). Waktu mulai sesi tidak bisa diubah langsung (hint
  `ikut_pertemuan`).
- **Ganti nama kegiatan** → nama sesinya ikut.
- **Hapus**: pertemuan/kegiatan yang pernah dibuka absensinya tidak bisa
  dihapus (hint `ada_absensi`); kegiatan dinonaktifkan saja.
- **Jendela scan**: kartu (`catat_absensi_kode`) & QR layar (`absen_layar`,
  `token_layar`) hanya diterima di jendela sesinya
  (`private.waktu_scan_sesi` = `jendelaScan()` di `src/lib/absensi/jendela.ts`; hasil
  `belum_waktunya` / `lewat_waktu`). QR layar menunggu dan muncul sendiri.
  Koreksi manual admin (hadir/izin/sakit) tetap boleh kapan saja. Daftar
  Absensi memindahkan sesi yang lewat jendela ke bagian "Selesai".
- **Asisten**: pengingat "absensi belum dibuka/ditutup" dihapus karena sudah
  otomatis.
- **Data lama**: sesi milik pertemuan yang sudah libur dihapus saat migrasi.

## Tabel

- **`sesi_absensi`**: satu kegiatan yang diabsen.
  - `kelompok_id` kosong berarti tingkat desa (peserta dari semua kelompok).
  - `hanya_generus` = sesi khusus generus.
  - `ditutup`: setelah ditutup, scan kartu ditolak, tapi koreksi manual tetap
    boleh.
  - Wilayah/sasaran terkunci setelah ada catatan.
- **`kartu_qr`**: token acak 16 karakter (≈79 bit), terpisah dari `jamaah.kode`.
  - Satu kartu aktif per jamaah.
  - Kartu yang hilang **diganti**: kartu lama dicabut dan tetap tersimpan
    sebagai riwayat. Tidak ada hapus.
  - Token dibuat server dan tidak bisa diubah.
- **`absensi`**: satu catatan per (sesi, jamaah), lewat `unique`, jadi scan
  ulang atau dua admin yang scan bersamaan tidak menggandakan catatan.
  - `status` hadir/izin/sakit; `alasan_izin` wajib untuk izin dan hanya untuk
    izin.
  - `jalur`: `kartu`, `manual`, atau `layar` (2b).
  - Trigger memastikan jamaahnya aktif dan termasuk peserta: kelompok cocok,
    dan untuk sesi generus harus generus.

Jamaah yang tidak tercatat dihitung **belum tercatat** (tidak hadir) di rekap.
Peserta dihitung saat dibuka: jamaah aktif di wilayah sesi, plus jamaah yang
sudah punya catatan.

## Hak akses (RLS)

| | Lihat sesi | Kelola sesi | Catat | Token kartu |
| - | --- | --- | --- | --- |
| Izin | `absensi.lihat` | `absensi.kelola` | `absensi.kelola` | `absensi.kelola` |
| Admin desa | semua | sesi desa | sesi desa (semua jamaah) | semua |
| Admin kelompok | kelompoknya + sesi desa | sesi kelompoknya | sesi kelompoknya + jamaahnya di sesi desa | kelompoknya |
| Admin generus | wilayahnya + sesi desa | sesi generus tepat di wilayahnya | generus di wilayahnya (sesi kelompok hanya kelompoknya) | generus |
| Pengembang | semua (hanya lihat) | - | - | - |

- Sejak 26 Okt 2026 (migrasi `20261026100000_wewenang_wilayah`): sesi
  dikelola tepat di wilayahnya (`boleh_kelola_sesi`), dan mencatat/
  mengoreksi/QR layar memakai `private.boleh_catat_sesi` /
  `boleh_absensi_di`: sesi kelompok hanya oleh penugasan kelompok itu, sesi
  desa oleh pemegang `absensi.kelola` mana pun (jamaahnya dibatasi
  `boleh_jamaah`). Persetujuan izin kegiatan kelompok juga hanya oleh
  kelompok itu.
- Kartu QR fisik (buat, ganti, cabut, cetak) memakai izin `kartu.kelola` dan
  akun generus memakai `akun_generus.kelola`; keduanya hanya berlaku dari
  penugasan kelompok (`izin.hanya_kelompok`). Melihat kartu tetap
  `absensi.kelola` (dibutuhkan saat scan).

- Catatan absensi yang terlihat dibatasi per jamaah (`boleh_jamaah`), jadi
  admin generus hanya melihat catatan generus.
- Penanda keringanan tetap di `jamaah_keringanan` (izin `keringanan.lihat`).
  Penanda ini ditampilkan di hasil scan dan rekap, tetapi **tidak dicetak di
  kartu**.
- **Kartu fisik generus hanya untuk keringanan** (keputusan Reno, 21 Okt 2026;
  migrasi `20261022010000_kartu_fisik_keringanan`). Generus absen lewat akunnya
  (jalur 2). `private.boleh_kartu_fisik(jamaah)` = bukan generus, atau generus
  dengan keringanan aktif. Kartu baru di luar itu ditolak (trigger, hint
  `pakai_akun`), buat massal melewatinya, mencabut keringanan ikut mencabut
  kartu, dan scan kartu lama generus tanpa keringanan menghasilkan
  `pakai_akun`. Mengetik kode `KW-` oleh admin tetap bisa.

## Alur di aplikasi

1. **Absensi otomatis**: pertemuan hari ini tampil di Beranda admin ("Hari
   ini") dan di atas halaman Absensi dengan jam absensinya. Absensi terbuka
   sendiri sesuai jendela kegiatannya (bawaan 30 menit sebelum mulai; lalu
   tombol "Buka absensi" membawa ke halaman scan) dan tertutup sendiri
   sekian menit setelah selesai. Acara yang
   tidak ada di jadwal dibuat sebagai agenda di Kegiatan.
2. **Absensi → Kartu QR**:
   - "Buat kartu yang belum ada" per kelompok.
   - "Cetak semua" membuka lembar A4 berisi 2 × 5 kartu ukuran KTP dengan kop
     desa. Cetak dengan skala 100%.
   - "Ganti kartu" bila kartu hilang atau rusak.
3. **Halaman sesi**: fokus di kolom scan, lalu scan kartu dengan scanner
   barcode USB (scanner mengetik token lalu Enter). Tanpa scanner (mis. di
   HP): **Scan pakai kamera HP** membaca kartu satu per satu; kartu yang masih
   di depan kamera tidak dicatat berulang (`KameraQr`, sama dengan pemindai
   generus).
   - Kode jamaah `KW-XXXXXX` yang tercetak di kartu bisa diketik bila scan
     gagal.
   - Hasilnya tampil besar, berwarna, dan berbunyi (nada tinggi; bisa
     dimatikan):

     | Hasil | Bunyi | Layar |
     | --- | --- | --- |
     | Tercatat | 1 beep pendek | Hijau: "Alhamdulillah, kamu sudah tercatat hadir" |
     | Sudah absen | 2 beep pendek | Biru: "Alhamdulillah, kamu sudah absen sebelumnya" + jam scan pertama |
     | Gagal | 1 beep panjang | Merah, beserta alasannya |

   - Scan ulang tidak mengubah catatan: yang tersimpan tetap waktu scan
     pertama. Keterangan telat ditunda.
4. **Daftar peserta**: ubah status (hadir / izin: kuliah, kerja, lainnya /
   sakit / belum tercatat).
5. **Tutup sesi** setelah selesai.

Hasil `catat_absensi_kode`:

| Hasil | Arti |
| --- | --- |
| `tercatat` | Hadir, tercatat |
| `sudah` | Sudah tercatat sebelumnya |
| `tidak_dikenal` | Kode tidak dikenal, termasuk jamaah di luar wewenang |
| `kartu_dicabut` | Kartu sudah dicabut |
| `sesi_ditutup` | Sesi sudah ditutup |
| `bukan_peserta` | Bukan peserta sesi |
| `jamaah_nonaktif` | Jamaah nonaktif |
| `tidak_berhak` | Di luar wewenang |

## Saklar fitur

Modul dibuka per kelompok lewat saklar `absensi` di panel pengembang, sama
seperti modul Jamaah. Setelah migrasi diterapkan, nyalakan saklar itu (mis.
Kelompok 1 dulu).

## Fase 2b: akun generus + QR layar (jalur 2)

Migrasi: `supabase/migrations/20261021200000_akun_generus_qr_layar.sql`.
Tes: `supabase/tests/akun_generus_rls.test.sql`.

### Keputusan (Reno, 21 Okt 2026)

| Hal | Keputusan |
| --- | --- |
| Username | Nama lengkap tanpa spasi/titik, huruf kecil (`abdulazizsyahputra`, maks. 30 karakter). Nama panggilan jadi usulan kedua; admin boleh mengubah. Bila sudah dipakai, ditambah angka (`…2`). |
| PIN awal | Tanggal lahir **DDMMYY**. Wajib diganti saat login pertama, dan tidak boleh tanggal lahir lagi. Tanpa tanggal lahir lengkap → admin mengetik PIN 6 angka (hanya saat akun dibuat). |
| Pengelola | Pengelola absensi wilayahnya (izin `akun_generus.kelola`): admin desa, admin kelompok, admin generus. |
| Isi akun | Absen (scan QR) + riwayat kehadiran sendiri + ganti PIN. |

### Akun

- **`akun_generus`**: satu akun per jamaah generus.
  - `user_id` (Supabase Auth), `username` unik, `aktif`, `pin_awal`.
  - Penghitung salah PIN dan `terkunci_sampai`.
- **Email Auth sintetis** `kw-xxxxxx@generus.kawanku.invalid`. Email ini tidak
  pernah dipakai mengirim email. Akun dibuat lewat Auth Admin API (secret key)
  setelah `boleh_kelola_akun_generus()` lolos.
- **Membagikan info masuk** (Absensi → Akun generus):
  - "Cetak info masuk" → `/cetak/akun?kelompok=` (slip A4 dengan kop: alamat +
    QR halaman masuk, username, dan **aturan** PIN awal; angka PIN tidak
    dicetak). Bawaan hanya akun yang masih PIN awal; `&semua=1` untuk semua.
  - Per akun: "Kirim/Bagikan info masuk lewat WhatsApp" (wa.me ke no. HP
    generus bila terlihat admin, isi pesan sama dengan slip;
    `src/lib/generus/info-masuk.ts`).
- **Akun generus tidak punya baris `admin`.** Trigger mencegah satu akun
  menjadi admin sekaligus generus.
- **PIN tidak sama dengan kata sandi Auth** (migrasi
  `20261022070000_login_generus_aman`, hasil audit keamanan 22 Okt 2026).
  Hash PIN (bcrypt) ada di `private.pin_generus`, tidak terbaca lewat API;
  kata sandi Auth generus selalu acak. Jadi PIN tidak bisa dipakai login
  langsung ke Supabase, dan batas salah PIN tidak bisa dilewati.
- **Login di `/masuk`**:
  1. Server Action `siapkanMasukGenerus` (secret key) memanggil
     `cek_pin_generus(username, pin)` (hanya `service_role`). Salah **5x**
     berturut-turut → akun dikunci **15 menit**. Username tak dikenal
     dijawab sama dengan PIN salah.
  2. Bila benar, server mengganti kata sandi Auth akun itu dengan nilai acak
     baru dan mengirimnya ke browser.
  3. Browser login sendiri (`signInWithPassword`) supaya batas percobaan
     Supabase dihitung per perangkat, bukan per server.
- **PIN diubah** lewat `atur_pin_generus` (hanya saat akun dibuat, ketika
  belum ada PIN), `kembalikan_pin_awal` (pengelola akun), dan
  `ganti_pin_saya` (generus sendiri).
- **Admin tidak bisa mengganti PIN sembarangan** (Reno, 26 Okt 2026; migrasi
  `20261026090000_keamanan_akun_identitas`). PIN tidak bisa dilihat siapa pun
  (tersimpan teracak satu arah), supaya admin tidak bisa masuk dan absen atas
  nama generus. Bila generus lupa/terkunci: **Kembalikan ke PIN awal**
  (tanggal lahir DDMMYY) dengan alasan (lupa / terkunci / lainnya + catatan);
  kunci dibuka, generus wajib mengganti PIN saat masuk, dan pengembalian
  tercatat di `riwayat_pin` (terlihat pengelola akun & generusnya; generus
  mendapat kartu Asisten "PIN-mu dikembalikan").
- **Admin bisa**:
  - membuat akun massal per kelompok (yang tanggal lahirnya lengkap);
  - mengubah username;
  - mengembalikan PIN ke PIN awal (DDMMYY, dengan alasan, tercatat,
    sekaligus membuka kunci);
  - menonaktifkan akun;
  - menghapus akun (riwayat absen tetap ada).
- **Generus hanya bisa membaca** profilnya sendiri, catatan absensinya
  sendiri, dan sesi yang ia ikuti. Kebijakan select yang ada diperluas lewat
  `private.jamaah_saya()`.

### QR layar

- `/layar/[id]` (di luar layout admin) menampilkan QR berisi URL
  `/absen?t=<sesi>.<detik>.<tanda>`.
- Tanda = HMAC-SHA256 dengan rahasia per sesi (`sesi_layar`, tertutup untuk
  API).
- QR berganti tiap **60 detik** dan berlaku **90 detik**.
- Generus bisa membuka QR dengan:
  - menu **Scan QR absen** (kamera di aplikasi, jsQR); atau
  - aplikasi kamera HP.
- `absen_layar(token)` memeriksa tanda dan umur token, lalu mencatat dengan
  `jalur = layar`. Pesan dan bunyinya sama dengan scan kartu; scan ulang
  hanya menampilkan "sudah absen".
- Belum login → `/masuk?next=/absen?t=…`. Bila login memakan waktu lebih dari
  90 detik, generus cukup scan ulang.

## Rekap absensi (cetak & ekspor)

Absensi → **Rekap** (`/absensi/rekap`). Tombol **Rekap** juga ada di halaman
setiap sesi.

1. **Pilih jenis rekap:**
   - **Bulanan**: pilih bulan, wilayah (seluruh desa atau satu kelompok), dan
     peserta (semua jamaah atau generus saja).
   - **Per kegiatan**: pilih satu sesi.
2. **Pratinjau** langsung tampil di bawah filter. Tampilannya sama persis
   dengan hasil cetak.
3. **Cetak / PDF** membuka `/cetak/rekap` (tombol "Unduh PDF", dibuat di
   server lewat `/api/pdf`, lihat `docs/asisten.md`), halaman tanpa navigasi dengan
   `KopDokumen` dan warna makna (H hijau, I biru, S oranye, A merah; persen
   kehadiran berwarna). Rekap bulanan dicetak A4 mendatar, rekap per
   kegiatan A4 tegak.
4. **Unduh Excel (CSV)** lewat `/api/rekap`: pemisah titik koma dan BOM UTF-8,
   jadi langsung rapi di Excel berbahasa Indonesia dan Google Sheets. Baris
   teratas berisi kop.

### Isi rekap

**Bulanan**: matriks peserta × pertemuan dengan kode berikut.

| Kode | Arti |
| --- | --- |
| H | Hadir |
| I | Izin |
| S | Sakit |
| A | Tidak hadir |
| · | Bukan peserta pertemuan itu |

- Tiap peserta dihitung jumlah H/I/S/A dan **%**, yaitu hadir dibagi
  pertemuan yang diikutinya.
- Ada baris "Hadir per pertemuan" dan daftar pertemuan.
- Peserta = jamaah aktif di wilayah yang dipilih, ditambah jamaah yang punya
  catatan meski kini nonaktif. Sesi tingkat desa ikut dihitung untuk setiap
  kelompok.

**Per kegiatan**: daftar peserta dengan status dan keterangan (jam & jalur,
atau alasan izin).

**Catatan otomatis** dihitung dari data, tanpa layanan luar:

| Rekap | Isi catatan |
| --- | --- |
| Bulanan | Rata-rata kehadiran; naik/turun dibanding bulan lalu; pertemuan paling ramai/sepi; yang hadir di semua pertemuan; yang **perlu disapa** (tidak hadir 3 pertemuan terakhir berturut-turut) |
| Per kegiatan | % kehadiran; kehadiran per kelompok (sesi desa); naik/turun dibanding pertemuan sebelumnya di wilayah & sasaran yang sama; alasan izin terbanyak |

### Hak akses

- Pratinjau: pemegang `absensi.lihat` (batas data tetap RLS).
- Cetak & ekspor: hanya pengelola absensi (`absensi.kelola`). Pengembang hanya
  bisa melihat, sesuai keputusan "pengembang tidak bisa menarik data".
- Penanda keringanan tidak dicetak.

## Pengajuan izin dari HP generus

Keputusan Reno (21 Okt 2026): generus bisa mengajukan izin/sakit dari HP
sebelum pengajian, dan admin yang menyetujui. Migrasi
`20261022030000_pengajuan_izin`.

- Tabel `pengajuan_izin`: satu kejadian kalender (kegiatan, kelompok
  pelaksana, tanggal; kunci yang sama dengan `pertemuan`), jadi bisa diajukan
  walau absensinya belum dibuka. `jenis` izin (alasan sekolah/kuliah/kerja/lainnya +
  catatan opsional ≤150) atau sakit (tanpa keterangan: data kesehatan tidak
  disimpan). Satu pengajuan aktif per jamaah per pertemuan.
- Validasi (trigger `atur_pengajuan_izin`): hanya untuk dirinya sendiri,
  kegiatan di wilayahnya, hari ini s.d. 60 hari ke depan, ada jadwal pada
  tanggal itu, pertemuan tidak dibatalkan, absensinya belum ditutup.
- RLS: generus mengajukan/melihat/membatalkan (selama menunggu) miliknya;
  admin `absensi.lihat` melihat, admin `absensi.kelola` jamaahnya
  menyetujui/menolak (+ tanggapan, `ditangani_by/at` otomatis).
- Disetujui → tercatat di `absensi` (status izin/sakit, jalur manual):
  langsung bila sesi pertemuannya sudah ada, atau otomatis saat absensi
  pertemuan dibuka (trigger pada `pertemuan.sesi_id`). Catatan **hadir tidak
  ditimpa**.
- Aplikasi: generus di `/saya/izin` (pilih pertemuan 14 hari ke depan);
  admin di `/absensi/izin` (kartu di halaman Absensi menampilkan jumlah yang
  menunggu) dan di halaman pertemuan kegiatan.

## Laporan & monitoring kehadiran (Fase 3b)

Absensi → **Laporan** (`/absensi/laporan`). Tanpa migrasi: semua dihitung dari
`sesi_absensi`, `absensi`, `jamaah_dengan_kategori`, dan `pertemuan` (nama
kegiatan) dengan sesi admin, jadi batas data tetap RLS (admin generus hanya
generus, admin kelompok hanya kelompoknya). Hak akses: `absensi.lihat`.

- Filter (GET): wilayah (seluruh desa / kelompok), peserta (semua / generus
  saja), rentang 3, 6, atau 12 bulan terakhir (WIB).
- Sesi dinilai bila sudah ditutup atau sudah lewat (selesai, atau 3 jam setelah
  mulai). Peserta sesi sama dengan rekap (wilayah & sasaran cocok, atau punya
  catatan); sesi sebelum profil jamaah dibuat (−1 hari) tidak dihitung.
- Isi: sorotan otomatis (rata-rata, naik/turun dibanding bulan lalu, kelompok
  & kegiatan tertinggi/terendah, kategori terendah, siapa yang perlu disapa),
  ubin angka, grafik tren per bulan (per kelompok bila lebih dari satu; sentuh
  untuk melihat angka, tersedia juga sebagai tabel), batang per kegiatan &
  per kategori, dan tabel pemantauan jamaah (tautan ke detail jamaah).
- Status jamaah (urutan prioritas):
  - **Perlu disapa**: tidak hadir (tanpa izin/sakit) di 3 pertemuan terakhir
    yang diikutinya.
  - **Menurun**: % hadir paruh akhir periode turun ≥25 poin dibanding paruh
    awal (minimal 4 pertemuan).
  - **Jarang hadir**: < 40% (minimal 4 pertemuan).
  - **Rajin**: ≥ 85% (minimal 4 pertemuan).
- Kode: `src/lib/absensi/laporan-hitung.ts` (murni) dan
  `src/lib/absensi/laporan.ts` (ambil data, dipotong per 100 sesi + paginasi
  1000 baris). Warna grafik: token `--kk-grafik-1..4` (palet kategori yang
  sudah divalidasi untuk buta warna; label langsung + tabel sebagai cadangan).
- Laporan tidak dicetak/diekspor; untuk dokumen resmi pakai Rekap.

## Belum (berikutnya)

- Keterangan telat (toleransi per sesi).

## Tindak lanjut & laporan bulanan (F4, 26 Okt 2026)

- **Tindak lanjut "perlu disapa"**: di Laporan kehadiran ada kartu "Tindak
  lanjut" berisi jamaah yang tidak hadir 3 pertemuan terakhir, kapan terakhir
  hadir, dan sapaan terakhirnya. Pengelola absensi mencatat sapaan (hasil:
  sudah disapa / sedang berhalangan / belum tersambung + catatan singkat) di
  tabel `sapaan_jamaah` (migrasi `20261027110000_sapaan_jamaah`; lihat:
  `absensi.lihat`, catat: `absensi.kelola` atas nama sendiri; tidak bisa
  diubah/dihapus). Asisten tidak lagi mengingatkan jamaah yang sudah disapa
  dalam 14 hari terakhir.
- **Laporan bulanan**: `/cetak/laporan?bulan=YYYY-MM&wilayah=&peserta=`
  (A4, `KopDokumen`, tombol "Unduh PDF"): ringkasan, sorotan, kehadiran per kegiatan/kelompok/
  kategori, pengajar bulan itu, tindak lanjut (perlu disapa + status
  sapaan), dan yang rajin. Dihitung dari data saat dibuka (`getLaporan(...,
  { bulan })`), tanpa tabel baru. Tautannya ada di Laporan kehadiran; tanggal
  1–7 setiap bulan Asisten di Beranda mengingatkan "Laporan <bulan lalu>
  siap".
