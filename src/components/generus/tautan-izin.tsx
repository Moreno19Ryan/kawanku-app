import Link from "next/link";
import type { Kejadian } from "@/lib/kegiatan/jadwal";

/** Tautan kecil "Izin" di jadwal generus, untuk pertemuan yang belum lewat. */
export function TautanIzin({ k }: { k: Kejadian }) {
  if (k.status !== "terjadwal" || k.selesai <= new Date().toISOString()) return null;
  return (
    <Link
      href={`/saya/izin?k=${k.kegiatan.id}&t=${k.tanggal}`}
      className="inline-flex h-9 shrink-0 items-center rounded-pill bg-primary-soft px-3.5 text-sm font-semibold text-primary hover:bg-primary-soft/70"
    >
      Izin
    </Link>
  );
}
