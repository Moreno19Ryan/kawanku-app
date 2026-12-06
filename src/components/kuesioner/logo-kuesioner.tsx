import Image from "next/image";

const RASIO = 1079 / 160;

/**
 * Logo KMM Bekasi Timur pada laporan kuesioner event. Event kuesioner milik
 * KMM Bekasi Timur (KawanKu hanya menjadi sistemnya), jadi laporan memakai
 * logo penyelenggara. Berkas aslinya bertulisan putih di latar transparan,
 * jadi ditaruh di atas lencana gelap supaya terbaca di kertas putih (warna
 * logo tidak diubah). `tinggi` = tinggi lencana dalam px.
 */
export function LogoKuesioner({ tinggi }: { tinggi: number }) {
  const t = Math.round(tinggi * 0.56);
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-[10px] bg-paper-fg print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]"
      style={{ height: tinggi, paddingInline: Math.round(tinggi * 0.32) }}
    >
      <Image src="/brand/kmm/logo-kmm-bekasi-timur.png" alt="Logo KMM Bekasi Timur" width={Math.round(t * RASIO)} height={t} />
    </span>
  );
}
