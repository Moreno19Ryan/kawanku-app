import Image from "next/image";

const RASIO = 600 / 583;
const ALT = "Logo PNKB Bekasi Timur: Pernikahan & Keluarga Bahagia";

/**
 * Logo Tim PNKB (Pernikahan & Keluarga Bahagia) Bekasi Timur, penyelenggara
 * pendataan usia nikah (KawanKu hanya menjadi sistemnya). `tinggi` = tinggi
 * logo dalam px; lebar mengikuti rasio asli (jangan diregangkan). Untuk
 * dokumen cetak/PDF (selalu versi berwarna).
 */
export function LogoPnkb({ tinggi }: { tinggi: number }) {
  return (
    <Image
      src="/brand/pnkb/logo-pnkb-bekasi-timur.png"
      alt={ALT}
      width={Math.round(tinggi * RASIO)}
      height={tinggi}
      className="shrink-0"
      // Dimuat langsung & tanpa optimasi, supaya ikut tercetak di PDF.
      loading="eager"
      unoptimized
    />
  );
}

/**
 * Logo PNKB untuk layar (form publik): tulisan "pnkb" putih saat tema gelap
 * supaya tetap terbaca.
 */
export function LogoPnkbLayar({ tinggi }: { tinggi: number }) {
  const lebar = Math.round(tinggi * RASIO);
  return (
    <>
      <Image src="/brand/pnkb/logo-pnkb-bekasi-timur.png" alt={ALT} width={lebar} height={tinggi} priority className="shrink-0 dark:hidden" />
      <Image src="/brand/pnkb/logo-pnkb-bekasi-timur-dark.png" alt={ALT} width={lebar} height={tinggi} priority className="hidden shrink-0 dark:block" />
    </>
  );
}
