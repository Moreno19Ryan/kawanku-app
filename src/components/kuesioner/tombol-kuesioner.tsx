import Image from "next/image";
import Link from "next/link";
import { getEventPublik } from "@/lib/kuesioner/data";
import { SLUG_USIA_MANDIRI } from "@/lib/kuesioner/usia-mandiri";

/**
 * Pintasan ke kuesioner event publik di halaman masuk (terlihat tanpa
 * login). Hanya tampil selama event terbuka (events.is_open). Membaca
 * database saat request, jadi pemanggil membungkusnya dengan <Suspense>.
 */
export async function TombolKuesioner() {
  const event = await getEventPublik(SLUG_USIA_MANDIRI);
  if (!event?.is_open) return null;
  return (
    <Link
      href="/kuesioner/generus"
      className="flex items-center gap-3 rounded-card bg-surface px-4 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-colors duration-200 ease-oneui hover:bg-surface-muted lg:bg-surface-muted lg:hover:bg-border"
    >
      <Image src="/brand/kmm/ikon-kmm.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-[10px]" />
      <span className="flex flex-col">
        <span className="font-semibold">{event.title}</span>
        <span className="text-sm text-muted">Untuk peserta sharing session, tanpa perlu masuk</span>
      </span>
    </Link>
  );
}
