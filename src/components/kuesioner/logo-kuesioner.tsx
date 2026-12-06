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
