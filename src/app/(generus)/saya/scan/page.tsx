import type { Metadata } from "next";
import { Suspense } from "react";
import { PemindaiQr } from "@/components/generus/pemindai-qr";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { JamRingkas, PeringatanSelisihJam } from "@/components/waktu/jam-server";
import { jamAbsensi, jendelaScan } from "@/lib/absensi/jendela";
import { wajibGenerus } from "@/lib/generus/akun";
import { getKalender } from "@/lib/kegiatan/data";
import { hariIniWib } from "@/lib/kegiatan/jadwal";
import { hariTanggal, jam } from "@/lib/waktu";

export const metadata: Metadata = {
  title: "Scan QR absen",
};

/**
 * Scan QR absen (docs/pedoman-desain.md, A6): HP = judul + jam, pertemuan
 * sekarang, kamera; laptop = kamera besar di kiri, pertemuan sekarang &
 * cara absen di kanan.
 */
export default function ScanPage() {
  return (
    <div className="flex flex-col gap-4 pt-6 lg:pt-8">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight lg:text-4xl">Scan QR absen</h1>
          <p className="mt-1 hidden text-muted lg:block">Jam server WIB, bukan jam perangkat ini.</p>
        </div>
        <JamRingkas />
      </header>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-6">
        <div className="order-2 lg:order-none">
          <Suspense fallback={<Skeleton className="aspect-square w-full" />}>
            <Pemindai />
          </Suspense>
        </div>
        <div className="order-1 flex flex-col gap-4 lg:order-none">
          <Suspense fallback={<Skeleton className="h-24" />}>
            <PertemuanSekarang />
          </Suspense>
          <Card className="hidden text-sm lg:block">
            <p className="font-semibold">Cara absen</p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-muted">
              <li>Datang ke tempat pengajian.</li>
              <li>Arahkan kamera ke QR di layar admin.</li>
              <li>Tunggu sampai muncul “Tercatat pukul … WIB”.</li>
            </ol>
          </Card>
          <p className="hidden px-1 text-xs text-muted lg:block">
            Kamera tidak bisa dibuka? Minta admin mencatat kehadiran, atau pakai kartu QR bila punya keringanan.
          </p>
          <PeringatanSelisihJam />
        </div>
      </div>
    </div>
  );
}

async function Pemindai() {
  await wajibGenerus({ bolehPinAwal: true });
  return <PemindaiQr />;
}

/** Pertemuan hari ini yang absensinya terbuka, atau yang berikutnya. */
async function PertemuanSekarang() {
  const generus = await wajibGenerus({ bolehPinAwal: true });
  const hariIni = hariIniWib();
  const kejadian = (await getKalender(hariIni, hariIni, [generus.jamaah.kelompokId])).filter((k) => k.status === "terjadwal");
  const terbuka = kejadian.find((k) => jendelaScan(k) === null);
  const berikut = terbuka ?? kejadian.find((k) => jendelaScan(k) === "belum_waktunya");
  if (!berikut) {
    return (
      <Card className="text-sm text-muted">
        Tidak ada pertemuan yang absensinya terbuka hari ini · {hariTanggal(`${hariIni}T12:00:00+07:00`)}.
      </Card>
    );
  }
  const waktu = jamAbsensi(berikut);
  return (
    <Card className="flex flex-col gap-1">
      <p className="text-sm text-muted">{terbuka ? "Pertemuan sekarang" : "Pertemuan berikutnya"}</p>
      <p className="text-lg font-semibold">
        {berikut.kegiatan.nama} · {jam(berikut.mulai)}
      </p>
      <p className={`text-sm font-medium ${terbuka ? "text-success" : "text-muted"}`}>
        {terbuka ? `Absensi terbuka · tutup ${jam(waktu.tutup)}` : `Absensi terbuka ${jam(waktu.buka)}`}
      </p>
    </Card>
  );
}
