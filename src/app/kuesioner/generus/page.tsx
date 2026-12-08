import type { Metadata } from "next";
import { Suspense } from "react";
import { FormUsiaMandiri } from "@/components/kuesioner/form-usia-mandiri";
import { LogoKuesionerLayar } from "@/components/kuesioner/logo-kuesioner";
import { getEventPublik } from "@/lib/kuesioner/data";
import { PEMBUKA, SLUG_USIA_MANDIRI } from "@/lib/kuesioner/usia-mandiri";

export const metadata: Metadata = {
  title: PEMBUKA.judul,
  description: PEMBUKA.sub,
  // Halaman event publik: tidak perlu diindeks mesin pencari.
  robots: { index: false, follow: false },
};

/**
 * Kuesioner Generus, usia pelajar hingga usia mandiri (event publik, TANPA login, tanpa navigasi
 * internal KawanKu). Dibuka responden lewat QR di slide sharing session.
 * Mobile-first & ringan: satu komponen klien, tanpa pustaka tambahan.
 */
export default function KuesionerGenerusPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-gutter pt-4 pb-6">
      <header className="flex justify-center">
        <LogoKuesionerLayar tinggi={28} />
      </header>
      <div className="mt-2 mb-5 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{PEMBUKA.judul}</h1>
        <p className="mt-1 text-sm text-muted">{PEMBUKA.sub}</p>
      </div>
      <Suspense fallback={<div className="h-80 animate-pulse rounded-card bg-surface" aria-busy="true" />}>
        <Isi />
      </Suspense>
    </div>
  );
}

async function Isi() {
  const event = await getEventPublik(SLUG_USIA_MANDIRI);
  if (!event?.is_open) {
    return (
      <div className="rounded-card bg-surface p-6 text-center">
        <h2 className="text-lg font-semibold">Mohon maaf, kuesioner ini sedang ditutup.</h2>
        <p className="mt-2 text-sm text-muted">Silakan hubungi panitia bila ada pertanyaan.</p>
      </div>
    );
  }
  return <FormUsiaMandiri slug={SLUG_USIA_MANDIRI} />;
}
