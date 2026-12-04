import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { HadirLangsung, LayarQr } from "@/components/absensi/layar-qr";
import { ScanLayar } from "@/components/absensi/scan-layar";
import { BrandMark } from "@/components/layout/brand-mark";
import { JamLayar } from "@/components/waktu/jam-server";
import { jamAbsensi } from "@/lib/absensi/jendela";
import { bolehCatatSesi, getAksesAbsensi, KOLOM_SESI, type Sesi } from "@/lib/absensi/akses";
import { catatKode, hadirLayar, tokenLayar } from "@/lib/absensi/actions";
import { createClient } from "@/lib/supabase/server";
import { tanggalJam } from "@/lib/waktu";

export const metadata: Metadata = {
  title: "Layar absensi",
  robots: { index: false },
};

/** Layar QR absen jalur 2 (untuk laptop/proyektor), di luar layout admin. */
export default function LayarPage({ params }: PageProps<"/layar/[id]">) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg px-gutter py-6">
      <Suspense fallback={<p className="text-center text-muted">Memuat…</p>}>
        <Layar params={params} />
      </Suspense>
    </div>
  );
}

async function Layar({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, akses] = await Promise.all([params, getAksesAbsensi()]);
  if (!akses) return <p className="text-center">Masuk sebagai admin untuk menampilkan QR absen.</p>;
  const supabase = await createClient();
  const { data: sesi } = await supabase.from("sesi_absensi").select(KOLOM_SESI).eq("id", id).maybeSingle<Sesi>();
  if (!sesi) notFound();
  if (!bolehCatatSesi(akses, sesi)) return <p className="text-center">Mohon maaf, akun ini tidak berwenang mencatat di sesi ini.</p>;

  // Susunan layar menyesuaikan peserta: generus absen lewat QR (akunnya),
  // jamaah lain lewat kartu QR + scanner. Batas data tetap RLS.
  const kelompokIds = akses.kelompokLihat.map((k) => k.id).filter((k) => !sesi.kelompok_id || k === sesi.kelompok_id);
  const [{ data: peserta }, { count: hadirAwal }] = await Promise.all([
    supabase
      .from("jamaah_dengan_kategori")
      .select("termasuk_generus")
      .eq("aktif", true)
      .in("kelompok_id", kelompokIds)
      .returns<{ termasuk_generus: boolean }[]>(),
    supabase.from("absensi").select("id", { count: "exact", head: true }).eq("sesi_id", sesi.id).eq("status", "hadir"),
  ]);
  const adaGenerus = (peserta ?? []).some((p) => p.termasuk_generus);
  const adaJamaahLain = !sesi.hanya_generus && (peserta ?? []).some((p) => !p.termasuk_generus);
  const susunan = !adaGenerus ? "kartu" : adaJamaahLain ? "campuran" : "qr";

  const judul = (
    <>
      <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">{sesi.nama}</h1>
      <p className="mt-1 text-muted lg:text-lg">{tanggalJam(sesi.mulai)}</p>
    </>
  );
  const catat = catatKode.bind(null, sesi.id);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <Link href={`/absensi/${sesi.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary">
          <ArrowLeft className="size-4" aria-hidden />
          Kembali
        </Link>
        <BrandMark height={28} />
      </div>
      {susunan === "kartu" ? (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
          <div className="text-center">{judul}</div>
          <JamLayar {...jamAbsensi(sesi)} />
          <div className="flex items-center justify-between gap-3 px-1 text-lg">
            <span className="font-semibold">Scan kartu jamaah</span>
            <HadirLangsung sesiId={sesi.id} hitung={hadirLayar.bind(null, sesi.id)} awal={hadirAwal ?? 0} />
          </div>
          <ScanLayar catat={catat} besar />
        </div>
      ) : (
        <LayarQr
          sesiId={sesi.id}
          ambil={tokenLayar.bind(null, sesi.id)}
          hitung={hadirLayar.bind(null, sesi.id)}
          judul={judul}
          jam={<JamLayar {...jamAbsensi(sesi)} />}
          samping={
            susunan === "campuran" ? (
              <section className="rounded-card bg-surface p-5">
                <h2 className="mb-3 text-lg font-semibold">Jamaah: scan kartu QR</h2>
                <ScanLayar catat={catat} />
              </section>
            ) : (
              <details className="rounded-card bg-surface p-4">
                <summary className="cursor-pointer text-sm font-medium text-primary">Kartu keringanan (generus tanpa HP)</summary>
                <div className="mt-3">
                  <ScanLayar catat={catat} />
                </div>
              </details>
            )
          }
        />
      )}
    </div>
  );
}
