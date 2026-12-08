import Image from "next/image";

const RASIO = 1078 / 160;

/**
 * Logo KMM Bekasi Timur (versi berwarna) pada laporan kuesioner event. Event
 * kuesioner milik KMM Bekasi Timur (KawanKu hanya menjadi sistemnya), jadi
 * laporan memakai logo penyelenggara. `tinggi` = tinggi logo dalam px;
 * lebar mengikuti rasio asli (jangan diregangkan).
 */
export function LogoKuesioner({ tinggi }: { tinggi: number }) {
  return (
    <Image
      src="/brand/kmm/logo-kmm-bekasi-timur.png"
      alt="Logo KMM Bekasi Timur"
      width={Math.round(tinggi * RASIO)}
      height={tinggi}
      className="shrink-0"
      // Dimuat langsung (bukan lazy) & tanpa optimasi, supaya ikut tercetak di semua halaman PDF.
      loading="eager"
      unoptimized
    />
  );
}

/**
 * Logo KMM untuk layar (form publik): versi gelap (tulisan putih) otomatis
 * dipakai saat tema gelap, supaya tetap terbaca. Laporan cetak tetap memakai
 * `LogoKuesioner` (versi berwarna).
 */
export function LogoKuesionerLayar({ tinggi }: { tinggi: number }) {
  const lebar = Math.round(tinggi * RASIO);
  return (
    <>
      <Image src="/brand/kmm/logo-kmm-bekasi-timur.png" alt="Logo KMM Bekasi Timur" width={lebar} height={tinggi} priority className="shrink-0 dark:hidden" />
      <Image src="/brand/kmm/logo-kmm-bekasi-timur-dark.png" alt="Logo KMM Bekasi Timur" width={lebar} height={tinggi} priority className="hidden shrink-0 dark:block" />
    </>
  );
}
