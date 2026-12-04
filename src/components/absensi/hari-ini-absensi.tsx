import Link from "next/link";
import { CalendarClock, ChevronRight, QrCode } from "lucide-react";
import { hrefPertemuan } from "@/components/kegiatan/daftar-kejadian";
import { Card } from "@/components/ui/card";
import { JamPilTerang, JendelaAbsensi } from "@/components/waktu/jam-server";
import { getAksesAbsensi, jamAbsensi, jendelaScan } from "@/lib/absensi/akses";
import { siapkanAbsensiOtomatis } from "@/lib/absensi/otomatis";
import { getAksesKegiatan } from "@/lib/kegiatan/akses";
import { getKalender } from "@/lib/kegiatan/data";
import { hariIniWib } from "@/lib/kegiatan/jadwal";
import { createClient } from "@/lib/supabase/server";
import { hariTanggal, jam } from "@/lib/waktu";

/**
 * Panel biru "Hari ini" di halaman Absensi (docs/pedoman-desain.md, A4):
 * pertemuan terdekat hari ini dengan jam server, jendela absensi, jumlah
 * hadir dari peserta, dan tombol absensi/QR layar; pertemuan lain hari ini
 * di bawahnya. `peserta` = penghitung peserta per wilayah & sasaran.
 */
export async function HariIniAbsensi({
  peserta,
}: {
  peserta: (kelompokId: string | null, hanyaGenerus: boolean) => number;
}) {
  const [akses, aksesAbsensi] = await Promise.all([getAksesKegiatan(), getAksesAbsensi()]);
  const hariIni = hariIniWib();
  const kejadian =
    akses && akses.kelompokLihat.length > 0
      ? await siapkanAbsensiOtomatis(
          (await getKalender(hariIni, hariIni, akses.kelompokLihat.map((k) => k.id))).filter(
            (k) => k.status === "terjadwal",
          ),
          aksesAbsensi,
        )
      : [];

  if (kejadian.length === 0) {
    return (
      <Card className="flex items-center gap-4">
        <CalendarClock className="size-5 shrink-0 text-primary" aria-hidden />
        <p className="min-w-0 flex-1 text-sm">
          <span className="block font-medium">Tidak ada pertemuan hari ini</span>
          <span className="block text-muted">Absensi terbuka sendiri saat ada pertemuan di Kegiatan.</span>
        </p>
      </Card>
    );
  }

  const sekarang = new Date().toISOString();
  const utama =
    kejadian.find((k) => k.mulai <= sekarang && k.selesai > sekarang) ??
    kejadian.find((k) => k.mulai > sekarang) ??
    kejadian[kejadian.length - 1];
  const lain = kejadian.filter((k) => k !== utama);
  const waktu = jamAbsensi(utama);
  const jendela = jendelaScan(utama);
  const namaKelompok = new Map((akses?.kelompokFitur ?? []).map((k) => [k.id, k.nama]));

  let hadir: number | null = null;
  if (utama.sesiId) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("absensi")
      .select("jamaah_id", { count: "exact", head: true })
      .eq("sesi_id", utama.sesiId)
      .eq("status", "hadir");
    hadir = count ?? 0;
  }
  const jumlahPeserta = peserta(utama.kelompokId, utama.kegiatan.hanya_generus);

  return (
    <section className="overflow-hidden rounded-card bg-primary text-white dark:bg-primary-soft">
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-white/85">Hari ini · {hariTanggal(utama.mulai)}</p>
            <Link href={hrefPertemuan(utama)} className="mt-1 block text-[1.375rem] leading-tight font-semibold hover:underline lg:text-[1.625rem]">
              {utama.kegiatan.nama}
            </Link>
            <p className="mt-1 text-sm text-white/85">
              {[
                `${jam(utama.mulai)} WIB`,
                utama.kelompokId ? namaKelompok.get(utama.kelompokId) : "Seluruh desa",
                utama.pemateri ?? "Pemateri belum diisi",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <JamPilTerang />
        </div>

        <JendelaAbsensi buka={waktu.buka} tutup={waktu.tutup} />

        <div className="flex flex-wrap items-end justify-between gap-3">
          <p>
            <span className="text-4xl font-semibold tabular-nums">{hadir ?? 0}</span>
            <span className="text-white/85">{jumlahPeserta ? ` / ${jumlahPeserta} hadir` : " hadir"}</span>
          </p>
          {utama.sesiId && (
            <div className="flex gap-2">
              {jendela !== "lewat_waktu" && (
                <Link
                  href={`/layar/${utama.sesiId}`}
                  target="_blank"
                  className="inline-flex h-11 items-center gap-2 rounded-pill bg-white/18 px-4 text-sm font-semibold transition-colors duration-200 ease-oneui hover:bg-white/25"
                >
                  <QrCode className="size-4" aria-hidden />
                  Layar absensi
                </Link>
              )}
              <Link
                href={`/absensi/${utama.sesiId}`}
                className="inline-flex h-11 items-center rounded-pill bg-white px-5 text-sm font-semibold text-primary"
              >
                {jendela === "lewat_waktu" ? "Lihat absensi" : "Buka absensi"}
              </Link>
            </div>
          )}
        </div>
      </div>

      {lain.length > 0 && (
        <ul className="border-t border-white/15 px-3 py-2">
          {lain.map((k) => (
            <li key={k.kunci}>
              <Link
                href={k.sesiId ? `/absensi/${k.sesiId}` : hrefPertemuan(k)}
                className="flex items-center gap-3 rounded-control px-2 py-2 text-sm transition-colors duration-200 ease-oneui hover:bg-white/10"
              >
                <span className="w-12 shrink-0 font-semibold tabular-nums">{jam(k.mulai)}</span>
                <span className="min-w-0 flex-1 truncate">{k.kegiatan.nama}</span>
                <ChevronRight className="size-4 shrink-0 text-white/70" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
