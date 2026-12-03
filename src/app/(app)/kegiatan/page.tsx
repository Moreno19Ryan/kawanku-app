import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarClock, GraduationCap, Megaphone, Settings2 } from "lucide-react";
import { DaftarKejadian, hrefPertemuan } from "@/components/kegiatan/daftar-kejadian";
import { KegiatanBelumMenyala } from "@/components/kegiatan/belum-menyala";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { INPUT_CLASS } from "@/components/ui/input";
import { bolehKelolaPertemuan, getAksesKegiatan } from "@/lib/kegiatan/akses";
import { getKalender } from "@/lib/kegiatan/data";
import { hariIniWib, tambahHari } from "@/lib/kegiatan/jadwal";
import { jam, waktuRelatif } from "@/lib/waktu";
import { FormOtomatis } from "@/components/ui/form-otomatis";
import { Memuat } from "@/components/ui/memuat";
import { KataTekan } from "@/components/perangkat/kata-tekan";

export const metadata: Metadata = {
  title: "Kegiatan",
};

type Cari = { kelompok?: string | string[]; rentang?: string | string[] };
const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const RENTANG = { "7": "7 hari", "14": "14 hari", "30": "30 hari" } as const;

export default function KegiatanPage({ searchParams }: PageProps<"/kegiatan">) {
  return (
    <Suspense fallback={<Memuat className="mt-10 h-96" />}>
      <Kalender cari={searchParams as Promise<Cari>} />
    </Suspense>
  );
}

async function Kalender({ cari }: { cari: Promise<Cari> }) {
  const [akses, param] = await Promise.all([getAksesKegiatan(), cari]);
  if (!akses || akses.kelompokLihat.length === 0) return <KegiatanBelumMenyala />;

  const pilihan = akses.kelompokLihat;
  const kelompok = pilihan.find((k) => k.id === satu(param.kelompok));
  const kelompokIds = kelompok ? [kelompok.id] : pilihan.map((k) => k.id);
  const rentang = (satu(param.rentang) in RENTANG ? satu(param.rentang) : "14") as keyof typeof RENTANG;
  const hariIni = hariIniWib();
  const kejadian = await getKalender(hariIni, tambahHari(hariIni, Number(rentang) - 1), kelompokIds);
  const namaKelompok = new Map(akses.kelompokFitur.map((k) => [k.id, k.nama]));
  const sekarang = new Date().toISOString();
  const berikut = kejadian.find((k) => k.status === "terjadwal" && k.selesai > sekarang);
  // Hanya pertemuan yang bisa diisi admin ini.
  const tanpaPemateri = kejadian.filter(
    (k) =>
      k.status === "terjadwal" &&
      !k.pemateri &&
      k.tanggal <= tambahHari(hariIni, 6) &&
      bolehKelolaPertemuan(akses, k.kelompokId, k.kegiatan.hanya_generus),
  ).length;

  // Bulan berjalan: kalender kecil & ringkasan (laptop).
  const awalBulan = `${hariIni.slice(0, 8)}01`;
  const [th, bl] = hariIni.split("-").map(Number);
  const jumlahHari = new Date(Date.UTC(th, bl, 0)).getUTCDate();
  const bulanIni = await getKalender(awalBulan, `${hariIni.slice(0, 8)}${String(jumlahHari).padStart(2, "0")}`, kelompokIds);
  const hariAda = new Set(bulanIni.filter((k) => k.status === "terjadwal").map((k) => k.tanggal));
  const dibatalkanBulanIni = bulanIni.filter((k) => k.status === "dibatalkan").length;
  const jumlahBulanIni = bulanIni.length - dibatalkanBulanIni;
  const bolehKelola = akses.targetKegiatan.length > 0;
  const bolehIsiBerikut = berikut && !berikut.pemateri && bolehKelolaPertemuan(akses, berikut.kelompokId, berikut.kegiatan.hanya_generus);
  const keRentang = (r: string) => {
    const u = new URLSearchParams();
    if (kelompok) u.set("kelompok", kelompok.id);
    if (r !== "14") u.set("rentang", r);
    const t = u.toString();
    return t ? `/kegiatan?${t}` : "/kegiatan";
  };
  const pintasan = [
    { href: "/kegiatan/pengumuman", label: "Pengumuman", ikon: Megaphone },
    { href: "/kegiatan/pengajar", label: "Pengajar", ikon: GraduationCap },
    { href: "/kegiatan/kelola", label: "Kelola", ikon: Settings2 },
  ];

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-4 pt-10 pb-1 lg:flex-row lg:items-end lg:justify-between lg:pt-14 lg:pb-2">
        <div>
          <h1 className="text-[2.125rem] leading-tight font-semibold tracking-tight lg:text-4xl">Kegiatan</h1>
          <p className="mt-1.5 text-[0.95rem] text-muted">
            {(kelompok ? kelompok.nama : pilihan.length === 1 ? pilihan[0].nama : `${pilihan.length} kelompok`) +
              ` · ${jumlahBulanIni} pertemuan bulan ini`}
          </p>
        </div>
        {bolehKelola && (
          <div className="hidden flex-wrap gap-2 lg:flex">
            <Link href="/kegiatan/pengumuman" className={buttonClass("netral")}>
              <Megaphone className="size-4" aria-hidden />
              Pengumuman
            </Link>
            <Link href="/kegiatan/pengajar" className={buttonClass("netral")}>
              <GraduationCap className="size-4" aria-hidden />
              Pengajar
            </Link>
            <Link href="/kegiatan/kelola" className={buttonClass("utama")}>
              <Settings2 className="size-4" aria-hidden />
              Kelola kegiatan
            </Link>
          </div>
        )}
      </header>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4">
          {berikut && (
            <div className="flex flex-col gap-4 rounded-card bg-primary p-5 text-white sm:flex-row sm:items-center dark:bg-primary-soft">
              <Link href={hrefPertemuan(berikut)} className="flex min-w-0 flex-1 items-center gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-pill bg-white/18">
                  <CalendarClock className="size-6" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm text-white/85">
                    {berikut.mulai <= sekarang ? "Sedang berlangsung" : `Berikutnya · ${waktuRelatif(berikut.mulai)}`}
                  </span>
                  <span className="block truncate text-lg font-semibold sm:text-xl">
                    {berikut.kegiatan.nama} · {jam(berikut.mulai)}
                  </span>
                  <span className="block truncate text-sm text-white/85">
                    {[berikut.kelompokId ? namaKelompok.get(berikut.kelompokId) : "Seluruh desa", berikut.pemateri ?? "Pemateri belum diisi"]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </Link>
              {bolehIsiBerikut && (
                <Link
                  href={hrefPertemuan(berikut)}
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-pill bg-white px-4 text-sm font-semibold text-primary"
                >
                  Isi pemateri
                </Link>
              )}
            </div>
          )}

          {bolehKelola && (
            <nav aria-label="Pintasan kegiatan" className="grid grid-cols-3 gap-2 lg:hidden">
              {pintasan.map(({ href, label, ikon: Ikon }) => (
                <Link key={href} href={href} className="flex flex-col items-center gap-1.5 rounded-card bg-surface px-1 py-3 text-xs font-medium">
                  <Ikon className="size-5 text-primary" aria-hidden />
                  {label}
                </Link>
              ))}
            </nav>
          )}

          {tanpaPemateri > 0 && (
            <p className="rounded-card bg-warning/10 px-5 py-3.5 text-sm">
              <span className="font-semibold text-warning">{tanpaPemateri} pertemuan</span> dalam 7 hari ke depan belum ada
              pematerinya. <KataTekan /> pertemuannya untuk mengisi.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Rentang" className="flex gap-2">
              {Object.entries(RENTANG).map(([v, l]) => (
                <Link
                  key={v}
                  href={keRentang(v)}
                  aria-current={rentang === v ? "true" : undefined}
                  className={`flex h-9 items-center rounded-pill px-3.5 text-sm transition-colors duration-200 ease-oneui ${
                    rentang === v ? "bg-primary font-semibold text-primary-fg" : "bg-surface ring-1 ring-border hover:bg-surface-muted"
                  }`}
                >
                  {l}
                </Link>
              ))}
            </nav>
            {pilihan.length > 1 && (
              <FormOtomatis className="ml-auto">
                {rentang !== "14" && <input type="hidden" name="rentang" value={rentang} />}
                <select name="kelompok" defaultValue={kelompok?.id ?? ""} aria-label="Kelompok" className={`${INPUT_CLASS} h-9 w-44 py-0 text-sm`}>
                  <option value="">Semua kelompok</option>
                  {pilihan.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama}
                    </option>
                  ))}
                </select>
              </FormOtomatis>
            )}
          </div>

          <DaftarKejadian kejadian={kejadian} namaKelompok={namaKelompok} />
        </div>

        <aside className="hidden flex-col gap-4 lg:flex">
          <KalenderBulan hariIni={hariIni} jumlahHari={jumlahHari} hariAda={hariAda} jumlah={jumlahBulanIni} />
          <Card className="text-sm">
            <p className="font-semibold">Bulan ini</p>
            <p className="mt-1.5 text-muted">
              {jumlahBulanIni} pertemuan{dibatalkanBulanIni ? ` · ${dibatalkanBulanIni} dibatalkan` : ""}
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

/** Kalender kecil bulan berjalan: titik = ada pertemuan, lingkaran = hari ini. */
function KalenderBulan({
  hariIni,
  jumlahHari,
  hariAda,
  jumlah,
}: {
  hariIni: string;
  jumlahHari: number;
  hariAda: Set<string>;
  jumlah: number;
}) {
  const awal = `${hariIni.slice(0, 8)}01`;
  // Senin = kolom pertama.
  const geser = (new Date(`${awal}T00:00:00Z`).getUTCDay() + 6) % 7;
  const judul = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${awal}T00:00:00Z`),
  );
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-semibold capitalize">{judul}</p>
        <p className="text-sm text-muted">{jumlah} pertemuan</p>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {["S", "S", "R", "K", "J", "S", "M"].map((h, i) => (
          <span key={i} className="pb-1 text-xs text-muted">
            {h}
          </span>
        ))}
        {Array.from({ length: geser }, (_, i) => (
          <span key={`k${i}`} />
        ))}
        {Array.from({ length: jumlahHari }, (_, i) => {
          const tanggal = `${hariIni.slice(0, 8)}${String(i + 1).padStart(2, "0")}`;
          const ini = tanggal === hariIni;
          return (
            <span
              key={tanggal}
              className={`flex h-9 flex-col items-center justify-center rounded-pill text-sm tabular-nums ${
                ini ? "bg-primary font-semibold text-primary-fg" : tanggal < hariIni ? "text-muted" : ""
              }`}
            >
              {i + 1}
              <span
                aria-hidden
                className={`size-1 rounded-pill ${hariAda.has(tanggal) ? (ini ? "bg-primary-fg" : "bg-primary") : "bg-transparent"}`}
              />
            </span>
          );
        })}
      </div>
    </Card>
  );
}
