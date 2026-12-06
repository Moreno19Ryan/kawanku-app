import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LaporanKuesioner } from "@/components/kuesioner/laporan-kuesioner";
import { wajibIzin } from "@/lib/auth/admin";
import { getRekapEvent } from "@/lib/kuesioner/dev";

export const metadata: Metadata = {
  title: "Laporan kuesioner",
  robots: { index: false },
};

/**
 * Laporan hasil kuesioner event (slide A4 mendatar, di luar layout admin), hanya
 * pengembang. Isinya angka gabungan; tanpa nama & nomor WhatsApp.
 */
export default function CetakKuesionerPage({ params }: PageProps<"/cetak/kuesioner/[slug]">) {
  return (
    <div className="min-h-dvh bg-paper-muted/15 px-gutter py-8 text-paper-fg print:bg-paper print:p-0">
      <Suspense fallback={<p className="text-sm">Menyiapkan laporan…</p>}>
        <Lembar params={params} />
      </Suspense>
    </div>
  );
}

async function Lembar({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  await wajibIzin("sistem.kelola");
  const { slug } = await params;
  const rekap = await getRekapEvent(slug);
  if (!rekap) notFound();
  if ("galat" in rekap) return <p className="text-sm">{rekap.galat}</p>;
  return <LaporanKuesioner judul={rekap.event.title} baris={rekap.baris} />;
}
