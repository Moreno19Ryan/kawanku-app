# Asisten KawanKu

Kartu **Asisten KawanKu** di Beranda admin dan Beranda generus membuat
aplikasi terasa "hidup": memberi **pengingat**, **peringatan**, **saran**,
dan **apresiasi** yang dihitung otomatis dari data yang sudah ada (tanpa
tabel baru). Batas data tetap RLS dan wewenang tiap admin.

## Isi untuk admin (`getSaranAdmin`)

| Jenis | Kapan muncul |
| ----- | ------------ |
| Peringatan | Kehadiran (desa/kelompok) turun dua bulan berturut-turut, total ≥ 10 poin |
| Pengingat | Pertemuan besok (yang dikelola admin itu) |
| Pengingat | Pengajuan izin generus menunggu persetujuan admin itu |
| Saran | Pertemuan 7 hari ke depan belum ada pematerinya |
| Saran | Jamaah perlu disapa (3 pertemuan terakhir tidak hadir) |
| Apresiasi | Kehadiran naik ≥ 5 poin dari bulan lalu; jamaah rajin (≥ 85%) |
| Saran (pola) | 3 pertemuan terakhir sebuah kegiatan (wilayah yang sama) tanpa pemateri tercatat |
| Saran (pola) | Kegiatan diliburkan ≥ 2× dalam 4 pekan |
| Peringatan (pola) | Absensi pertemuan sepekan terakhir kosong (tidak ada yang hadir; lupa scan?), hanya bila admin bisa melihat absensi |
| Saran (deteksi dini) | Jamaah **mulai jarang hadir**: 2 dari 4 pertemuan terakhir tidak hadir (izin/sakit tidak dihitung) padahal sebelumnya rajin (≥ 60%); juga status "Mulai jarang" di Laporan kehadiran (`mulaiJarang()`) |
| Saran | Pengajar rutin (aktif) di wilayah yang dikelola admin itu **belum mengisi 6 pekan** terakhir (dari `pertemuan_materi`) |
| Peringatan | Kemungkinan data jamaah ganda: nama (dirapikan) & tanggal lahir sama, untuk admin yang boleh mengubah data jamaah |
| Peringatan | Pengembang: galat aplikasi yang belum dicek dalam 7 hari terakhir |
| Peringatan (analitik) | **Kehadiran cenderung menurun**: garis tren regresi ≤ −3 poin/bulan dengan R² ≥ 0,5, hanya bila penurunannya tidak beruntun (yang beruntun sudah ditangkap aturan "turun dua bulan"); disertai proyeksi bulan depan |
| Saran (analitik) | **Kelompok tertinggal**: kehadiran kelompok skor-z ≤ −1 dan ≥ 10 poin di bawah rata-rata kelompok (minimal 3 kelompok) |
| Saran (analitik) | **Pola kehadiran rendah**: aturan asosiasi "jika kategori/kelompok X maka status rendah" (confidence ≥ 50%, lift ≥ 1,3, minimal 3 jamaah dari 10 dipantau); kelompok yang sudah disebut kartu "tertinggal" tidak diulang |

## Isi untuk generus (`getSaranGenerus`)

| Jenis | Kapan muncul |
| ----- | ------------ |
| Pengingat | Besok ada pengajian (beserta pemateri bila sudah diisi) |
| Pengingat / peringatan | Izin disetujui / ditolak dalam 7 hari terakhir (+ catatan admin) |
| Saran | No. HP/WA atau alamat belum diisi |

## Pemantau galat (F5a)

- Galat server (render, API, Server Action, proxy) dicatat
  `onRequestError` di `src/instrumentation.ts`; galat di browser dicatat
  halaman galat (`HalamanGalat`, area admin & generus) lewat Server Action
  `laporGalatKlien`. Keduanya memanggil RPC `catat_galat` (migrasi
  `20261028090000_pemantau_galat`, `src/lib/sistem/galat.ts`).
- Galat yang sama (sumber + rute + pesan) digabung: jumlah & waktu
  terakhir bertambah. Rute disimpan tanpa query string dan id diganti
  `[id]` (`normalisasiRute`), supaya kata cari/id tidak ikut tercatat.
  Pesan dipotong 500 karakter; maksimal 500 jenis galat.
- Hanya pengembang (`sistem.kelola`) yang bisa melihat dan menandai "Sudah
  dicek" di Panel pengembang → Pemantau galat. Galat yang sudah dicek
  muncul lagi bila terulang. Tabel ini sengaja tidak masuk Realtime.

## "Kawan": ringkasan pagi, sambutan, rapor (F7)

- **Ringkasan hari ini (admin)**: sejak redesign Beranda admin, isinya
  tersebar di panel sambutan (kalimat "Hari ini N pertemuan, M izin
  menunggu persetujuan"), angka di pintasan Izin masuk, dan butir "Perlu
  perhatian" (pertemuan tanpa pemateri). RPC `ringkasan_hari_ini`: pertemuan hari ini,
  pertemuan hari ini/besok yang belum ada pemateri (yang dikelola admin
  itu), dan izin menunggu persetujuannya (tanpa info milad, keputusan Reno). Isinya
  dihitung `private.ringkasan_hari` memakai fungsi izin yang sama dengan RLS
  (`boleh_lihat_kegiatan`, `boleh_kelola_pertemuan`, `boleh_jamaah`,
  `boleh_absensi_di`), jadi tiap admin hanya melihat wilayah & sasarannya.
  Kalender hari itu dari `private.kejadian_antara` (jadwal rutin + baris
  pertemuan). Kalimat yang sama dikirim ke HP admin tiap pagi, lihat
  `docs/notifikasi.md`.
- **Sambutan generus** (`src/lib/generus/sambutan.ts`, murni): salam sesuai
  jam WIB, lalu satu kalimat paling relevan: baru hadir lagi
  setelah ≥ 2 pertemuan terlewat (≤ 7 hari) → baru sakit (≤ 14 hari) →
  pengajian nanti/besok (`topik: "berikut"`; tidak ditampilkan di panel
  Beranda karena kartu kegiatan terdekat sudah memuatnya). Tidak ada yang
  khusus → hanya salam.
- **Rapor bulanan generus** (`/saya/rapor?bulan=YYYY-MM`, `raporBulan()` di
  `src/lib/generus/kehadiran.ts`, murni): persen hadir, hadir/izin-sakit/
  terlewat, selisih dengan bulan sebelumnya, rentetan terpanjang, lencana
  bulan itu (hadir penuh, beruntun, amanah), dan kalimat penutup. Bawaan:
  bulan lalu. Tautan "Rapor" di tiap bulan halaman Kehadiran; pekan pertama
  tiap bulan ada kartu "Rapor … sudah siap" di Beranda; tanggal 1 ada
  notifikasi HP.
- Semua kalimat di atas masih draf, menunggu persetujuan Reno.

## Lapis analitik (Reno, 5–6 Des 2026)

Supaya terasa cerdas dan mandiri tanpa machine learning berbayar, Asisten
memakai empat cara, semuanya dihitung di server sendiri lewat pustaka murni
`src/lib/matematika/`:

| Cara | Pustaka | Dipakai untuk |
| ---- | ------- | ------------- |
| Struktur data | peta frekuensi, himpunan, kemunculan bersama | sebaran status, kendala yang sering bersamaan, kata kunci jawaban terbuka |
| Algoritma | `cakupanRakus()` (greedy set cover), pengurutan | kombinasi waktu yang menjangkau paling banyak, urutan prioritas sapaan, kegiatan yang perlu ditinjau |
| Statistika dasar | `statistik.ts`: rata-rata, median, kuartil, simpangan baku, skor-z, selang Wilson 95%, garis tren `trenLinear()` | arah kehadiran & proyeksi, kelompok tertinggal, rentang perkiraan persentase |
| Aturan | `logika.ts`: `aturanAsosiasi()` (support, confidence, lift) | pola "jika A maka B" |

**Aljabar linear dan kalkulus sengaja tidak dipakai**: data KawanKu kecil
(ratusan jamaah, beberapa bulan), jadi regresi bermatriks atau turunan tidak
lebih tajam dari garis tren biasa dan sulit dijelaskan ke pengurus.

- Kehadiran: `src/lib/asisten/analitik.ts` → `saranAnalitik()` (kartu
  Beranda admin, tabel di atas) dan `catatanKehadiran()` (Catatan Asisten
  di `/cetak/laporan`).
- Kuesioner event: `src/lib/kuesioner/analisis.ts` → laporan PDF
  `/cetak/kuesioner/[slug]` (hanya pengembang, tombol "Laporan PDF" di
  `/dev/event/[slug]`). Hanya angka gabungan; nama & WhatsApp tidak pernah
  keluar dari modul ini. Pola "jika … maka …" dan perbandingan baru tampil
  setelah minimal 10 jawaban (`MINIMAL_ANALISIS`). Bentuknya 5 slide A4
  mendatar (ringkasan, Catatan Asisten, kehadiran, penilaian & kesiapan,
  dukungan & suara) supaya bisa dicetak/PDF sekaligus ditayangkan ke
  pemateri, peserta, pengurus, dan panitia lewat tombol "Tampilkan di
  layar" (`TombolLayar`: layar penuh, slide diperbesar, pindah dengan
  panah). Kop memakai logo KMM Bekasi Timur (`logoKustom`).
  Ubin "kemungkinan orang yang sama" tidak ditayangkan (urusan internal, ada di
  rekap pengembang); jawaban terbuka dikutip tanpa nama, dan nama orang yang
  ikut tertulis di dalamnya disamarkan jadi "(nama)" (`penyamarNama()`).
- Metode Catatan Asisten kuesioner (dimutakhirkan 6 Des 2026 dengan 166
  jawaban nyata; tetap statistika dasar & algoritma, tanpa aljabar linear):
  - **Importance–Performance Analysis** (Martilla & James) dengan
    kepentingan *turunan*: keterkaitan nilai tiap aspek pengajian dengan
    kehadiran (korelasi peringkat Spearman) × rata-rata nilainya; kuadran
    dibagi median → "Prioritas perbaikan" (keterkaitan tinggi, nilai rendah)
    dan "Pertahankan".
  - **Segmentasi**: yang *kadang-kadang hadir* dibandingkan dengan yang
    rutin (uji eksak Fisher) → kendala khas, waktu yang menjangkau mereka
    (TURF rakus), format favorit. Juga yang *belum siap menikah* → tantangan
    & dukungan yang paling dibutuhkan.
  - **TURF** (total unduplicated reach) untuk waktu dan pasangan format.
  - **Analisis tematik** jawaban terbuka berbasis kamus
    (`src/lib/kuesioner/tema.ts`), menggantikan hitung kata satu per satu.
  - Pola "jika … maka …" kini diuji **Fisher + koreksi Benjamini–Hochberg**
    (`aturanAsosiasi`, `maksQ: 0,1`), juga di Asisten kehadiran, supaya pola
    kebetulan tersaring. Alat di `src/lib/matematika/statistik.ts`
    (`korelasiSpearman`, `ujiFisher`, `koreksiBH`, `koefisienPhi`, `kekuatan`).
  - Saran jam pengumuman hanya muncul bila pengisian tersebar ≥ 2 hari.
  - Slide Catatan Asisten memuat 4 butir teratas per kolom; laporan lengkap
    memuat semuanya.
- Pilihan ekspor (`src/lib/kuesioner/cakupan.ts`): tingkat **daerah**
  (otomatis merekap semua desa & kelompok), **desa**, atau **kelompok**,
  dan format **laporan ringkas** (slide di atas, anonim, judul kop
  "Laporan Ringkas Hasil Kuesioner") atau **laporan lengkap**
  (`LaporanKuesionerLengkap`, bertanda RAHASIA: rekap per desa & kelompok,
  setiap pertanyaan, yang bersedia terlibat beserta nama & WhatsApp,
  jawaban terbuka **tanpa nama**, hanya desa/kelompok, dengan nama di
  dalam isian disamarkan; tanpa jawaban per responden supaya laporan tidak
  terlalu tebal) untuk diserahkan ke pengurus kelompok/desa/daerah yang
  berwenang. Jawaban yang menyangkut pengurus (mis. usul mengganti ketua;
  `menyangkutPengurus()`) tidak dikutip di slide (cukup jumlahnya); laporan
  lengkap memuatnya di bagian tersendiri tanpa nama di semua tingkat
  (koreksi Reno, 12 Des 2026): tingkat daerah bertanda desa, tingkat
  desa/kelompok tanpa keterangan wilayah. Logo laporan: logo KMM Bekasi Timur berwarna (`LogoKuesioner`,
  `public/brand/kmm/`). Keahlian berejaan beda digabung
  (`daftarKeahlian()`), isian kosong tidak dikutip di slide.
- Kop kedua laporan kuesioner: judul di kiri, logo KMM di kanan
  (`KopDokumen logoKanan`); kepala slide juga (nomor halaman lalu logo).
- **Isian ganda** (`src/lib/kuesioner/ganda.ts`, 7 Des 2026): satu orang bisa
  mengisi dua kali dengan nama berbeda. Pencocokan rekaman ala
  Fellegi–Sunter tanpa pembelajaran mesin: (1) *blocking* desa + kelompok +
  jenis kelamin (blok > 150 dipecah per rentang usia) supaya kerja mendekati
  O(n); (2) skor bukti dalam bit = nama (sama/salah ketik Jaro–Winkler/
  terkandung, nama beda hanya −2 karena bisa nama panggilan) + WhatsApp
  sama/beda + perangkat sama + bobot jawaban **berdasarkan kelangkaan**
  (log2 peluang sama bila orang yang sama ÷ peluang sama kebetulan, dari
  sebaran seluruh respons); (3) union-find menjadi gugus. Ambang "mungkin"
  6, "sangat mungkin" 14, dikalibrasi dengan 166 jawaban nyata (pasangan
  beda orang median −20; isian ulang simulasi median 17; 3.000 respons acak
  → 5 tanda keliru) dan diuji 20.000 respons (±2–4 detik). Di
  `/dev/event/[slug]` muncul kartu "Kemungkinan orang yang sama": perbedaan
  jawaban berdampingan, pilih per pertanyaan (pilihan ganda boleh
  "gabungan keduanya"), lalu **Gabungkan** → RPC `gabung_respons_event`
  (migrasi `20261207090000_gabung_respons_event`: ubah isian terbaru +
  hapus yang lama dalam satu transaksi, hanya `sistem.kelola`, tercatat di
  Jejak aktivitas). Ubin laporan lengkap & kolom CSV memakai deteksi ini.
- **Isian ganda v2** (koreksi Reno, 14 Des 2026), menggantikan skor di atas:
  - Hanya **penanda identitas** yang dibaca: nama, desa, kelompok, perangkat,
    nomor HP. Kemiripan jawaban tidak dipakai lagi (jawaban yang kebetulan
    sama bukan bukti orang yang sama). Poin (`POIN`): nama sama +4, sangat
    mirip/terkandung +3, panggilan +2, beda −3; desa & kelompok sama +2,
    beda −2; perangkat sama +2; HP sama +5, beda −4. "Mungkin" ≥ 5,
    "sangat mungkin" ≥ 8. Dibandingkan hanya bila sekelompok atau HP-nya
    sama. Nama banyak kata dinilai per kata tanpa "Muhammad" (supaya
    "Muhammad Hasbi" tidak dianggap mirip "Muhammad Bhustan").
  - **Gabungkan tanpa menghapus** (`gabungJawaban()`, migrasi
    `20261214120000_gabung_tanpa_hapus`): seluruh isi disatukan ke isian
    terbaru: pilihan ganda digabung semua, teks bebas (masukan, keahlian,
    "lainnya") disimpan keduanya dipisah " | ", pilihan tunggal/skala/
    matriks/gelar/jurusan dihitung isian terbaru, nama yang paling lengkap.
    Isi asli isian terbaru disalin ke `answers_asli`; isian lama tetap utuh
    dengan `digabung_ke` (arsip, tidak dihitung di laporan; ikut terhapus
    bila isian gabungannya dihapus). Isian asli bisa dilihat di Daftar
    responden ("Gabungan dari N isian"). Bila jenjang/jenis kelamin isian lama
    berbeda, pertanyaan & opsi yang tidak berlaku untuk jawaban terbaru tidak
    dibawa dari isian lama (`rapikanSesuaiJenjang`). Keahlian digabung
    dengan koma (tetap terhitung per butir).
  - Perangkat yang dipakai lebih dari 3 nama berbeda (HP panitia / jenis HP
    umum; sidik perangkat hanya jenis HP + browser) tidak dihitung sebagai
    bukti (`BATAS_PERANGKAT_UMUM`).
  - **Bukan orang yang sama** (Reno, 14 Des 2026, migrasi
    `20261214150000_bukan_ganda`): pasangan yang sudah diperiksa dan ternyata
    dua orang dicatat di `event_bukan_ganda` (urut `respons_a < respons_b`,
    hanya pengembang, tercatat di Jejak). `cariGanda(baris, bukanGanda)`
    melewati pasangan itu, jadi tidak muncul lagi dan tidak ditandai ganda
    di CSV; isian tidak diubah. Daftar "Sudah diperiksa" di halaman rekap
    bisa membatalkan tandanya. Tanda ikut terhapus bila salah satu isian
    dihapus.
- Laporan lengkap **tingkat daerah** (Reno, 14 Des 2026,
  `LaporanDaerahRinci`): tambahan "Sebaran jawaban per desa" (setiap
  pertanyaan: jumlah & persen per desa, plus rata-rata penilaian per desa)
  dan "Jawaban per responden" (kartu per orang, urut desa → kelompok →
  nama, semua pertanyaan yang dijawab). Jawaban yang menyangkut pengurus
  atau berkata kasar tidak ditautkan ke nama. Laporan desa/kelompok tetap.
- Laporan lengkap (koreksi Reno, 7 Des 2026): jawaban terbuka menampilkan
  **nama responden** + desa/kelompok; isian yang menyangkut pengurus tetap
  dipisah (tanpa nama; sejak 12 Des 2026 di semua tingkat) dan isian berkata kasar
  disensor tanpa nama. Nama orang lain di dalam isian tetap disamarkan.
- Laporan per wilayah & tata letak cetak (koreksi Reno, 7 Des 2026):
  - "Ganda" = **kemungkinan orang yang sama** (bukan isian yang sama), dan
    hanya diurus pengembang di `/dev/event/[slug]` (gabungkan sebelum
    laporan dicetak); laporan ringkas & lengkap tidak memuatnya. Nama
    dicocokkan sebagai nama lengkap, nama pendek (terkandung), atau **nama
    panggilan** (`panggilanDari()`: ≥ 3 huruf, berurutan di kata lain, awal
    3 huruf/akhir 2 huruf sama, mis. "Iky"/"Rizky", "Jar"/"Fajar"; +3 bit).
  - Ekspor satu desa: `perKelompok` (semua kelompok desa itu, termasuk 0)
    menggantikan panel "Asal desa" di slide 1 dan tampil di atas rekap
    wilayah laporan lengkap. Ekspor satu kelompok: panel wilayah di slide 1
    dihilangkan (2 kolom) dan rekap wilayah cukup satu baris.
  - Cetak laporan lengkap mengikuti isi di semua tingkat: rekap pertanyaan
    disusun ala masonry (`susunKolom()`: kartu urut nomor masuk ke kolom
    terpendek, tiap kolom mengalir sendiri antarhalaman), tabel boleh
    terpotong antarbaris, Catatan Asisten hanya menahan per butir. Slide
    "Suara muda-mudi" memperbesar huruf bila kutipannya sedikit.
  - **Tata letak adaptif** (Reno, 15 Des 2026; pilihan "Tata letak" di
    halaman laporan, `laporanPadat()` di `src/lib/kuesioner/cakupan.ts`):
    Otomatis = **padat** untuk ekspor satu desa/kelompok atau responden
    ≤ `BATAS_PADAT` (40), selain itu penuh. Ringkas padat = dokumen A4
    mendatar (bukan slide): ubin, Catatan Asisten, lalu kartu pertanyaan
    disusun masonry 3 kolom (`KOLOM_FLOAT`, kolom float supaya tiap kolom
    mengalir sendiri antarhalaman; kartu boleh terbelah, judul menempel).
    Pilihan yang tidak dipilih siapa pun dirangkum satu baris "Tidak
    dipilih: ...", bukan baris 0%. Lengkap padat memakai aturan yang sama
    di rekap pertanyaan. Penuh = slide/tabel lengkap seperti sebelumnya.
- **Bahasa Catatan Asisten kuesioner** (Reno, 15 Des 2026: "lebih familiar
  dengan manusia, tapi tetap sopan"; gaya **bercerita**): setiap temuan
  disusun "yang terlihat → artinya → langkah yang bisa dicoba", angka
  sebagai frekuensi alami (`sebagian()` di `src/lib/asisten/kalimat.ts`:
  "13 dari 26", "separuh", "kira-kira 6 dari 10"), tanpa istilah teknis.
  Angka teknis (persen, rentang perkiraan, keterkaitan r, uji Fisher, lift)
  pindah ke `Temuan.teknis`, hanya tampil di laporan **lengkap**
  (`tampilTeknis`). Beberapa susunan kalimat per temuan dipilih tetap dari
  data (`pilih()`, hash), jadi cetak ulang data yang sama hasilnya sama.
  Langkah per kendala hadir (`LANGKAH_KENDALA`) hanya menyangkut cara &
  suasana, bukan isi materi; diadopsi dari penelitian partisipasi remaja
  di pengajian (motivasi dari dalam, relevansi & cara penyampaian, jadwal,
  teman sebaya). Ringkas padat memuat 3 butir per kelompok, slide 4.
  Asisten di Beranda & laporan bulanan kehadiran belum diubah (menyusul).
- **Unduh PDF** (Reno, 15 Des 2026: dialog cetak browser lama sekali untuk
  laporan panjang): tombol "Unduh PDF" (`TombolUnduhPdf`) menggantikan
  "Cetak" di laporan kuesioner, rekap absensi (`/cetak/rekap`), dan laporan
  bulanan (`/cetak/laporan`); kartu QR & slip akun tetap "Cetak" karena
  memang untuk dicetak di kertas. PDF dibuat di server oleh `/api/pdf`:
  peramban tanpa layar (`@sparticuz/chromium` + `puppeteer-core`,
  `src/lib/pdf/peramban.ts`) membuka halaman cetak yang sama dengan cookie
  sesi pemohon, lalu mencetaknya sesuai `@page` halamannya (kuesioner A4 mendatar; rekap bulanan mendatar,
  rekap per kegiatan & laporan bulanan tegak). Hak akses
  tetap dijaga halamannya (dialihkan = ditolak); hanya jalur di
  `JALUR_BOLEH` yang bisa diunduh, dan asalnya dibatasi ke domain produksi,
  `*.vercel.app`, atau localhost. Nama file = judul halaman
  (`namaFileLaporan()`; rekap/laporan: "Rekap Absensi <bulan>", "Laporan
  Bulanan <bulan>", + "(Generus)" bila disaring). Uji lokal: 92 halaman ± 4 detik.
- **Kata kasar** (`src/lib/teks/kata-kasar.ts`): daftar makian Indonesia,
  Jawa, Sunda, gaul & Inggris (termasuk plesetan angka/simbol, huruf
  berulang, huruf dipisah spasi/titik). Form kuesioner menolak isian teks
  yang memuatnya (klien & server, `PESAN_KATA_KASAR`); laporan menyensor
  (`sensorKataKasar`) dan tidak mengutipnya di slide. Kata yang wajar di
  pengajian (setan, iblis, kafir, bodoh) sengaja tidak dimasukkan.
- **Nama dirapikan** (`rapikanNamaOrang`, `src/lib/teks/nama.ts`): huruf awal
  tiap kata kapital, sisanya kecil (juga sesudah tanda hubung). Dipakai form
  (saat pindah kolom), validasi server, dan tampilan; data lama lewat
  migrasi `20261207100000_rapikan_nama_kuesioner`
  (`private.rapikan_nama_orang`, aturan sama).
- Catatan Asisten di dokumen cetak dikelompokkan menurut makna, bukan nama
  metode: **Perlu perhatian** (merah muda), **Sudah baik** (hijau), **Saran
  langkah** (biru). Tiap butir diberi tanda kecil cara hitungnya. Bentuk
  data `Temuan` di `src/lib/asisten/catatan.ts`; komponen `CatatanAsisten`
  (`src/components/asisten/catatan-asisten.tsx`).
- Angka desimal ditulis gaya Indonesia lewat `desimal()` (koma).
- **Kuesioner Generus** (Reno, 8 Des 2026): kuesioner usia mandiri diperluas
  menjadi usia pelajar hingga usia mandiri, alamat `/kuesioner/generus`
  (alamat lama dialihkan permanen), slug & tabel tetap sehingga jawaban lama
  dan baru satu event (yang milik satu orang digabung lewat "orang yang
  sama"). `VERSI_KUESIONER = 3`.
  - Jenjang dihitung dari kegiatan (`jenjangDari()`: SMP/SMA = pelajar,
    selain itu usia mandiri). Bagian C bersyarat: **Keseharian** (pelajar;
    pertanyaan asrama hanya untuk Boarding/Pondok/KCM) atau **Kesiapan
    menikah** (usia mandiri). Opsi boleh khusus satu jenjang (`Opsi.untuk`);
    pilihan yang tidak lagi tampil dibuang saat kegiatan diganti
    (`rapikanPilihan()`), validasi server hanya menyimpan yang tampil.
  - Pertanyaan baru dari laporan FGD muda-mudi: teman sebaya, dukungan
    orang tua, cara penyampaian & tempat (penilaian), shalat tepat waktu,
    waktu HP, tantangan & dukungan pelajar, kendala asrama.
  - Dari aplikasi kuesioner Gemini buatan Reno (dibaca 8 Des 2026) hanya
    diambil beberapa opsi di pertanyaan yang sudah ada (minder digabung
    pelajar, kelas fleksibel pekerja shift, orang tua menasihati dengan
    lembut, ikut menanggung ekonomi keluarga, ta'aruf jujur & terjaga
    privasinya, bantuan biaya nikah); struktur & nomor pertanyaan tetap.
  - Versi 4 (Reno, 8 Des 2026): **status muballigh/ot** (opsi menurut jenis
    kelamin lewat `Opsi.syarat`; "Setempat" memunculkan "Sudah pernah
    tugas?"), **status sarjana** khusus usia mandiri (Sudah → "Apa gelar
    terakhirmu?" dengan saran `DAFTAR_GELAR`, `src/lib/kuesioner/gelar.ts`:
    S1, D4, profesi, S2, S3, gelar lama, gelar luar negeri; Sedang kuliah →
    jurusan dengan saran `DAFTAR_JURUSAN`, `src/lib/kuesioner/jurusan.ts`:
    ±270 program studi umum, teknik, kesehatan, bisnis, vokasi, kedinasan,
    pelayaran, agama, dengan nama Inggris ikut dicari), dan
    **kendaraan/tebengan**. Kolom pencarian boleh diisi di luar daftar;
    isian disamakan ke bentuk baku saat pindah kolom & disimpan
    (`gelarBaku()`: "s kom" → "S.Kom."; `jurusanBaku()`: "Computer
    Science" → "Ilmu Komputer"), lalu direkap seperti pilihan
    (`tabelTeks()`, sisa beda ejaan digabung). Slide "Profil muballigh &
    pendidikan" hanya muncul bila ada jawabannya; laporan lengkap memuat
    tabel **Tebengan per kelompok** (nama yang butuh barengan & yang siap
    memberi tebengan) dan Asisten menyarankan memasangkan keduanya.
  - Laporan menyesuaikan isian: slide ringkas disusun dinamis (slide
    pelajar/usia mandiri hanya muncul bila ada respondennya; nomor & total
    slide dihitung), pertanyaan/baris penilaian tanpa jawaban tidak
    dicetak, opsi khusus jenjang hanya tampil bila jenjang itu menjawab.
    Temuan baru: teman sebaya vs hadir rutin, waktu HP > 3 jam, kendala
    asrama teratas.

## Teknis

- Logika murni: `src/lib/asisten/hitung.ts`; pengambilan data:
  `src/lib/asisten/data.ts` (setiap sumber dibungkus `aman()`, galat satu
  bagian tidak menggagalkan yang lain); tampilan:
  `src/components/asisten/kartu-asisten.tsx`.
- Butir bisa ditutup; diingat di perangkat itu (localStorage
  `kk-asisten-tutup`) sampai butirnya berganti.
- Di Beranda admin kartu dimuat dalam `<Suspense>` terpisah supaya angka
  utama tampil lebih dulu.
- Ide lanjutan: jamaah teladan per bulan, target pribadi generus, "Tanya
  KawanKu" (tanya-jawab berpilihan), sapaan yang ditindaklanjuti.
