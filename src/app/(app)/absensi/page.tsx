import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChartColumn, ChartLine, ChevronRight, IdCard, MailQuestion, UserRound } from "lucide-react";
import { AbsensiBelumMenyala } from "@/components/absensi/belum-menyala";
import { HariIniAbsensi } from "@/components/absensi/hari-ini-absensi";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getAksesAbsensi, jendelaScan, KOLOM_SESI, type Sesi } from "@/lib/absensi/akses";
import { getPengajuanIzin } from "@/lib/absensi/izin";
import { sejakHari } from "@/lib/sistem/jejak";
import { createClient } from "@/lib/supabase/server";
import { tanggalJam } from "@/lib/waktu";
import { Memuat } from "@/components/ui/memuat";

export const metadata: Metadata = {
  title: "Absensi",
};

/**
 * Halaman utama Absensi (docs/pedoman-desain.md, A4): panel biru "Hari
 * ini" (jam server, jendela, hadir/peserta), riwayat absensi dengan garis
 * kehadiran; laptop: kolom kanan berisi pintasan, izin menunggu, dan
 * keterangan absensi otomatis. HP: bertumpuk.
 */
export default function AbsensiPage() {
  return (
    <Suspense
      fallback={
        <>
          <Kepala keterangan="Kehadiran setiap pertemuan kegiatan." />
          <Memuat className="h-96" />
        </>
      }
    >
      <HalamanAbsensi />
    </Suspense>
  );
}

function Kepala({ keterangan }: { keterangan: string }) {
  return (
    <header className="pt-10 pb-5 lg:pt-14 lg:pb-6">
      <h1 className="text-[2.125rem] leading-tight font-semibold tracking-tight lg:text-4xl">Absensi</h1>
      <p className="mt-1.5 text-[0.95rem] text-muted">{keterangan}</p>
    </header>
  );
}

async function HalamanAbsensi() {
  const akses = await getAksesAbsensi();
  if (!akses?.bolehLihat) {
    return (
      <>
        <Kepala keterangan="Kehadiran setiap pertemuan kegiatan." />
        <AbsensiBelumMenyala />
      </>
    );
  }

  const ids = akses.kelompokLihat.map((k) => k.id);
  const namaKelompok = new Map(akses.kelompokFitur.map((k) => [k.id, k.nama]));
  const supabase = await createClient();
  const [{ data: sesi }, { data: jamaah }] = await Promise.all([
    supabase
      .from("sesi_absensi")
      .select(KOLOM_SESI)
      .or(`kelompok_id.is.null,kelompok_id.in.(${ids.join(",")})`)
      .order("mulai", { ascending: false })
      .limit(60)
      .returns<Sesi[]>(),
    // Peserta = jamaah aktif yang kenaan (wilayah & sasaran); batas tetap RLS.
    supabase
      .from("jamaah_dengan_kategori")
      .select("kelompok_id, termasuk_generus")
      .in("kelompok_id", ids)
      .eq("aktif", true)
      .returns<{ kelompok_id: string; termasuk_generus: boolean }[]>(),
  ]);
  const daftar = sesi ?? [];
  const peserta = (kelompokId: string | null, hanyaGenerus: boolean) =>
    (jamaah ?? []).filter((j) => (!kelompokId || j.kelompok_id === kelompokId) && (!hanyaGenerus || j.termasuk_generus))
      .length;

  const { data: catatan } = daftar.length
    ? await supabase
        .from("absensi")
        .select("sesi_id")
        .eq("status", "hadir")
        .in(
          "sesi_id",
          daftar.map((s) => s.id),
        )
        .returns<{ sesi_id: string }[]>()
    : { data: [] };
  const hadir = new Map<string, number>();
  for (const c of catatan ?? []) hadir.set(c.sesi_id, (hadir.get(c.sesi_id) ?? 0) + 1);

  const izinMenunggu = (await getPengajuanIzin({ menunggu: true })).filter((p) => p.bolehTangani).length;
  // Sesi yang sudah lewat jendela absensinya dianggap selesai.
  const masihDibuka = (s: Sesi) => !s.ditutup && jendelaScan(s) !== "lewat_waktu";
  const berjalan = daftar.filter(masihDibuka);
  const selesai = daftar.filter((s) => !masihDibuka(s));

  // Rata-rata kehadiran 30 hari terakhir dari sesi yang sudah selesai.
  const batas = sejakHari(30);
  const terakhir = selesai.filter((s) => s.mulai >= batas);
  const totalPeserta = terakhir.reduce((n, s) => n + peserta(s.kelompok_id, s.hanya_generus), 0);
  const totalHadir = terakhir.reduce((n, s) => n + (hadir.get(s.id) ?? 0), 0);
  const rataRata = totalPeserta ? Math.round((totalHadir / totalPeserta) * 100) : null;
  const wilayah = akses.kelompokLihat.length === 1 ? akses.kelompokLihat[0].nama : `${akses.kelompokLihat.length} kelompok`;

  const pintasan = [
    { href: "/absensi/laporan", label: "Laporan", ikon: ChartLine },
    { href: "/absensi/rekap", label: "Rekap", ikon: ChartColumn },
    akses.kelompokKartu.length > 0 && { href: "/absensi/kartu", label: "Kartu QR", ikon: IdCard },
    akses.kelompokAkun.length > 0 && { href: "/absensi/akun", label: "Akun generus", ikon: UserRound },
  ].filter((p) => !!p);

  const kartuIzin = (
    <Link
      href="/absensi/izin"
      className={`flex items-center gap-3 rounded-card p-5 transition-colors duration-200 ease-oneui ${
        izinMenunggu ? "bg-warning/10 hover:bg-warning/15" : "bg-surface hover:bg-surface-muted"
      }`}
    >
      <MailQuestion className={`size-5 shrink-0 ${izinMenunggu ? "text-warning" : "text-muted"}`} aria-hidden />
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-semibold">{izinMenunggu ? `${izinMenunggu} izin menunggu` : "Izin dari generus"}</span>
        <span className="block text-muted">{izinMenunggu ? "Pengajuan izin dari generus" : "Tidak ada yang menunggu"}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
    </Link>
  );

  return (
    <>
      <Kepala
        keterangan={[wilayah, rataRata !== null ? `rata-rata hadir 30 hari ${rataRata}%` : null].filter(Boolean).join(" · ")}
      />
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4">
          <HariIniAbsensi peserta={peserta} />

          {/* HP: pintasan & izin tepat di bawah panel; laptop: kolom kanan. */}
          <div className="flex flex-col gap-4 lg:hidden">
            <nav
              aria-label="Pintasan absensi"
              className={`grid gap-2 ${pintasan.length >= 4 ? "grid-cols-4" : pintasan.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}
            >
              {pintasan.map(({ href, label, ikon: Ikon }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex flex-col items-center gap-1.5 rounded-card bg-surface px-1 py-3 text-center text-xs font-medium"
                >
                  <span className="flex size-10 items-center justify-center rounded-pill bg-primary-soft text-primary">
                    <Ikon className="size-[1.125rem]" aria-hidden />
                  </span>
                  {label}
                </Link>
              ))}
            </nav>
            {kartuIzin}
          </div>

          {berjalan.length > 0 && (
            <DaftarSesi judul="Sedang dibuka" sesi={berjalan} hadir={hadir} peserta={peserta} namaKelompok={namaKelompok} />
          )}
          {selesai.length > 0 ? (
            <DaftarSesi judul="Riwayat absensi" sesi={selesai} hadir={hadir} peserta={peserta} namaKelompok={namaKelompok} />
          ) : (
            berjalan.length === 0 && <Card className="text-center text-sm text-muted">Belum ada riwayat absensi.</Card>
          )}
        </div>

        <aside className="hidden flex-col gap-4 lg:flex">
          <nav aria-label="Pintasan absensi" className="grid grid-cols-2 gap-2.5 rounded-card bg-surface p-3.5">
            {pintasan.map(({ href, label, ikon: Ikon }) => (
              <Link
                key={href}
                href={href}
                className="flex flex-col gap-2 rounded-card bg-bg p-3.5 text-sm font-medium transition-colors duration-200 ease-oneui hover:bg-surface-muted"
              >
                <span className="flex size-10 items-center justify-center rounded-pill bg-primary-soft text-primary">
                  <Ikon className="size-[1.125rem]" aria-hidden />
                </span>
                {label}
              </Link>
            ))}
          </nav>
          {kartuIzin}
          <p className="rounded-card bg-surface px-5 py-4 text-sm text-muted">
            Absensi terbuka otomatis untuk setiap pertemuan di Kegiatan, sesuai jendela kegiatannya. Ada acara di luar
            jadwal?{" "}
            <Link href="/kegiatan/kelola" className="font-medium text-primary hover:underline">
              Buat agendanya di Kegiatan
            </Link>
            .
          </p>
        </aside>
      </div>
    </>
  );
}

function DaftarSesi({
  judul,
  sesi,
  hadir,
  peserta,
  namaKelompok,
}: {
  judul: string;
  sesi: Sesi[];
  hadir: Map<string, number>;
  peserta: (kelompokId: string | null, hanyaGenerus: boolean) => number;
  namaKelompok: Map<string, string>;
}) {
  return (
    <section className="overflow-hidden rounded-card bg-surface">
      <h2 className="flex items-center justify-between px-5 pt-4 pb-2 text-[1.0625rem] font-semibold">
        {judul}
        <span className="text-sm font-normal text-muted">{sesi.length}</span>
      </h2>
      <ul>
        {sesi.map((s) => {
          const jumlah = peserta(s.kelompok_id, s.hanya_generus);
          const h = hadir.get(s.id) ?? 0;
          const persen = jumlah ? Math.min(100, Math.round((h / jumlah) * 100)) : 0;
          return (
            <li key={s.id} className="border-t border-border">
              <Link
                href={`/absensi/${s.id}`}
                className="flex items-center gap-4 px-5 py-3 transition-colors duration-200 ease-oneui hover:bg-surface-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{s.nama}</span>
                    {s.hanya_generus && <Badge nada="utama">Generus</Badge>}
                  </span>
                  <span className="block truncate text-sm text-muted">
                    {tanggalJam(s.mulai)} · {s.kelompok_id ? (namaKelompok.get(s.kelompok_id) ?? "Kelompok") : "Seluruh desa"}
                    <span className="lg:hidden">
                      {" "}
                      · {h}
                      {jumlah ? `/${jumlah}` : ""} hadir
                    </span>
                  </span>
                </span>
                <span className="hidden w-44 shrink-0 items-center gap-3 lg:flex">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-pill bg-border" aria-hidden>
                    <span className="block h-full rounded-pill bg-primary" style={{ width: `${persen}%` }} />
                  </span>
                  <span className="w-14 text-right text-sm text-muted tabular-nums">
                    {h}
                    {jumlah ? `/${jumlah}` : ""}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
