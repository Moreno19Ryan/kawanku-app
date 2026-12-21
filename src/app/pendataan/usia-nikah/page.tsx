import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandMark } from "@/components/layout/brand-mark";
import { FormUsiaNikah } from "@/components/pendataan/form-usia-nikah";
import { LogoPnkbLayar } from "@/components/pendataan/logo-pnkb";
import { getEventPublik } from "@/lib/kuesioner/data";
import { JUDUL_USIA_NIKAH, SLUG_USIA_NIKAH } from "@/lib/pendataan/usia-nikah";

export const metadata: Metadata = {
  title: JUDUL_USIA_NIKAH,
  description: "Pendataan Tim Pernikahan & Keluarga Bahagia (PNKB) Daerah Bekasi Timur.",
  // Halaman pendataan publik: tidak perlu diindeks mesin pencari.
  robots: { index: false, follow: false },
};

/**
 * Pendataan Muda-Mudi Usia Nikah (publik, TANPA login, tanpa navigasi internal).
 * Dibuka/ditutup pengembang lewat saklar event (`events.is_open`); data hanya
 * dibaca pengembang (RLS `sistem.kelola`) lalu diserahkan ke Tim PNKB.
 * Lihat docs/pendataan-usia-nikah.md.
 */
export default function PendataanUsiaNikahPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-gutter pt-4 pb-6">
      <header className="flex justify-center">
        <LogoPnkbLayar tinggi={112} />
      </header>
      <div className="mt-3 mb-5 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{JUDUL_USIA_NIKAH}</h1>
        <p className="mt-1 text-sm text-muted">Tim PNKB · Daerah Bekasi Timur</p>
      </div>
      <Suspense fallback={<div className="h-80 animate-pulse rounded-card bg-surface" aria-busy="true" />}>
        <Isi />
      </Suspense>
      <footer className="mt-6 flex items-center justify-center gap-2 text-xs text-muted">
        <span>Sistem oleh</span>
        <BrandMark height={16} />
      </footer>
    </div>
  );
}

async function Isi() {
  const event = await getEventPublik(SLUG_USIA_NIKAH);
  if (!event?.is_open) {
    return (
      <div className="rounded-card bg-surface p-6 text-center">
        <h2 className="text-lg font-semibold">Mohon maaf, pendataan ini sedang ditutup.</h2>
        <p className="mt-2 text-sm text-muted">Silakan hubungi Tim PNKB kelompok bila ada pertanyaan.</p>
      </div>
    );
  }
  return <FormUsiaNikah slug={SLUG_USIA_NIKAH} />;
}
