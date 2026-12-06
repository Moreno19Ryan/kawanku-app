import { LogoDesa } from "@/components/brand/logo-desa";

/**
 * Logo pada laporan kuesioner event. Event kuesioner milik KMM Bekasi Timur
 * (KawanKu hanya menjadi sistemnya), jadi laporan memakai logo penyelenggara.
 * Selama berkas logo KMM belum ada di `public/brand/kmm/`, sementara memakai
 * lambang desa.
 */
export function LogoKuesioner({ tinggi }: { tinggi: number }) {
  return <LogoDesa variant="mark" height={tinggi} tone="light" />;
}
