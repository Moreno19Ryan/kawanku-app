import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ScanLine } from "lucide-react";
import { TautanIzin } from "@/components/generus/tautan-izin";
import { DaftarKejadian } from "@/components/kegiatan/daftar-kejadian";
import { Badge } from "@/components/ui/badge";
import { jendelaScan } from "@/lib/absensi/jendela";
import { wajibGenerus } from "@/lib/generus/akun";
import { getKalender } from "@/lib/kegiatan/data";
import { hariIniWib, tambahHari, type Kejadian } from "@/lib/kegiatan/jadwal";
import { SaklarNotifikasi } from "@/components/generus/saklar-notifikasi";
import { Card } from "@/components/ui/card";
import { Memuat } from "@/components/ui/memuat";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Jadwal",
};

const TAMPIL = { semua: "Semua", generus: "Khusus generus", izin: "Sudah izin" } as const;
type Tampil = keyof typeof TAMPIL;

/**
 * Jadwal 30 hari jamaah (docs/pedoman-desain.md, A6): judul besar, chip
 * Semua / Khusus generus / Sudah izin; tombol Scan muncul di pertemuan yang
 * absensinya sedang terbuka, status izin terlihat di barisnya. Laptop:
 * ringkasan & pengingat di kolom kanan.
 */
export default function JadwalPage({ searchParams }: PageProps<"/saya/jadwal">) {
  return (
    <Suspense fallback={<Memuat className="mt-8 h-96" />}>
      <Jadwal cari={searchParams} />
    </Suspense>
  );
}

async function Jadwal({ cari }: { cari: Promise<Record<string, string | string[] | undefined>> }) {
  const [generus, param] = await Promise.all([wajibGenerus(), cari]);
  const nilai = Array.isArray(param.tampil) ? param.tampil[0] : param.tampil;
  const tampil: Tampil = nilai && nilai in TAMPIL ? (nilai as Tampil) : "semua";
  const hariIni = hariIniWib();
  const supabase = await createClient();
  const [kejadian, { data: izin }] = await Promise.all([
    getKalender(hariIni, tambahHari(hariIni, 29), [generus.jamaah.kelompokId]),
    supabase
      .from("pengajuan_izin")
      .select("kegiatan_id, tanggal, status")
      .eq("jamaah_id", generus.jamaah.id)
      .gte("tanggal", hariIni)
      .returns<{ kegiatan_id: string; tanggal: string; status: "menunggu" | "disetujui" | "ditolak" }[]>(),
  ]);
  const petaIzin = new Map((izin ?? []).filter((i) => i.status !== "ditolak").map((i) => [`${i.kegiatan_id}:${i.tanggal}`, i.status]));
  const izinDari = (k: Kejadian) => petaIzin.get(`${k.kegiatan.id}:${k.tanggal}`);
  const terjadwal = kejadian.filter((k) => k.status === "terjadwal");
  const terlihat =
    tampil === "generus" ? kejadian.filter((k) => k.kegiatan.hanya_generus) : tampil === "izin" ? kejadian.filter((k) => izinDari(k)) : kejadian;

  const aksi = (k: Kejadian) => {
    if (k.status === "terjadwal" && k.sesiId && jendelaScan(k) === null) {
      return (
        <Link
          href="/saya/scan"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-pill bg-primary px-3.5 text-sm font-semibold text-primary-fg"
        >
          <ScanLine className="size-4" aria-hidden />
          Scan
        </Link>
      );
    }
    const status = izinDari(k);
    if (status) return <Badge nada={status === "disetujui" ? "sukses" : "netral"}>{status === "disetujui" ? "Izin disetujui" : "Izin diajukan"}</Badge>;
    return <TautanIzin k={k} />;
  };

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-6">
      <div className="flex flex-col gap-4">
        <header className="pt-6 lg:pt-8">
          <h1 className="text-[2.125rem] leading-tight font-semibold tracking-tight lg:text-4xl">Jadwal</h1>
          <p className="mt-1.5 text-[0.95rem] text-muted">30 hari ke depan · {terjadwal.length} pertemuan</p>
        </header>
        <nav aria-label="Tampilkan" className="-mx-gutter flex gap-2 overflow-x-auto px-gutter lg:mx-0 lg:px-0">
          {(Object.keys(TAMPIL) as Tampil[]).map((t) => (
            <Link
              key={t}
              href={t === "semua" ? "/saya/jadwal" : `/saya/jadwal?tampil=${t}`}
              aria-current={tampil === t ? "true" : undefined}
              className={`flex h-9 shrink-0 items-center rounded-pill px-3.5 text-sm transition-colors duration-200 ease-oneui ${
                tampil === t ? "bg-primary font-semibold text-primary-fg" : "bg-surface ring-1 ring-border hover:bg-surface-muted"
              }`}
            >
              {TAMPIL[t]}
            </Link>
          ))}
        </nav>
        <DaftarKejadian
          kejadian={terlihat}
          namaKelompok={new Map([[generus.jamaah.kelompokId, generus.jamaah.kelompok ?? "Kelompok"]])}
          tautan={false}
          kosong={tampil === "izin" ? "Belum ada izin yang diajukan." : "Belum ada jadwal kegiatan."}
          aksi={aksi}
        />
      </div>

      {/* Laptop: ringkasan di kolom kanan; HP: di bawah daftar. */}
      <aside className="flex flex-col gap-4 lg:mt-[7.5rem]">
        <Card>
          <h2 className="font-semibold">30 hari ke depan</h2>
          <dl className="mt-3 flex flex-col gap-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Pertemuan</dt>
              <dd className="font-semibold tabular-nums">{terjadwal.length}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Khusus generus</dt>
              <dd className="font-semibold tabular-nums">{terjadwal.filter((k) => k.kegiatan.hanya_generus).length}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Izin diajukan</dt>
              <dd className="font-semibold tabular-nums">{petaIzin.size}</dd>
            </div>
          </dl>
        </Card>
        <SaklarNotifikasi ringkas />
      </aside>
    </div>
  );
}
