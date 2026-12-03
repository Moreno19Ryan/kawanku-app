import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CalendarDays, ChartColumn, QrCode, Search } from "lucide-react";
import { AbsensiBelumMenyala } from "@/components/absensi/belum-menyala";
import { PanelScan } from "@/components/absensi/panel-scan";
import { PilihStatus } from "@/components/absensi/pilih-status";
import { JamSesi } from "@/components/waktu/jam-server";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { INPUT_CLASS } from "@/components/ui/input";
import {
  bolehCatatSesi,
  getAksesAbsensi,
  jamAbsensi,
  jendelaScan,
  KOLOM_SESI,
  type Sesi,
} from "@/lib/absensi/akses";
import { catatKode, ubahStatusPeserta } from "@/lib/absensi/actions";
import { LABEL_ALASAN_IZIN } from "@/lib/label";
import { createClient } from "@/lib/supabase/server";
import { jam, jamDetik, tanggalJam } from "@/lib/waktu";
import { FormOtomatis } from "@/components/ui/form-otomatis";
import { Memuat } from "@/components/ui/memuat";

export const metadata: Metadata = {
  title: "Sesi absensi",
};

type Cari = { q?: string | string[]; tampil?: string | string[] };
type Peserta = { id: string; kode: string; nama_lengkap: string; kelompok_id: string };
type Catatan = {
  jamaah_id: string;
  status: "hadir" | "izin" | "sakit";
  alasan_izin: string | null;
  jalur: "kartu" | "manual" | "layar";
  dicatat_at: string;
};

const TAMPIL = {
  semua: "Semua",
  belum: "Belum tercatat",
  hadir: "Hadir",
  izin: "Izin",
  sakit: "Sakit",
} as const;

const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function SesiPage({ params, searchParams }: PageProps<"/absensi/[id]">) {
  return (
    <>
      <Link
        href="/absensi"
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary lg:mt-10"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Absensi
      </Link>
      <Suspense fallback={<Memuat className="mt-6 h-96" />}>
        <DetailSesi params={params} cari={searchParams as Promise<Cari>} />
      </Suspense>
    </>
  );
}

async function DetailSesi({ params, cari }: { params: Promise<{ id: string }>; cari: Promise<Cari> }) {
  const [{ id }, param, akses] = await Promise.all([params, cari, getAksesAbsensi()]);
  if (!akses?.bolehLihat) return <AbsensiBelumMenyala />;

  const supabase = await createClient();
  const { data: sesi } = await supabase.from("sesi_absensi").select(KOLOM_SESI).eq("id", id).maybeSingle<Sesi>();
  if (!sesi) notFound();

  const kelompokIds = akses.kelompokLihat
    .map((k) => k.id)
    .filter((k) => sesi.kelompok_id === null || k === sesi.kelompok_id);
  const namaKelompok = new Map(akses.kelompokFitur.map((k) => [k.id, k.nama]));

  let qPeserta = supabase
    .from("jamaah_dengan_kategori")
    .select("id, kode, nama_lengkap, kelompok_id")
    .eq("aktif", true)
    .in("kelompok_id", kelompokIds)
    .order("nama_lengkap");
  if (sesi.hanya_generus) qPeserta = qPeserta.eq("termasuk_generus", true);

  const [{ data: peserta }, { data: catatan }, { data: keringanan }, { data: pertemuan }] = await Promise.all([
    qPeserta.returns<Peserta[]>(),
    supabase
      .from("absensi")
      .select("jamaah_id, status, alasan_izin, jalur, dicatat_at")
      .eq("sesi_id", id)
      .returns<Catatan[]>(),
    akses.bolehLihatKeringanan
      ? supabase.from("jamaah_keringanan").select("jamaah_id").eq("aktif", true).returns<{ jamaah_id: string }[]>()
      : Promise.resolve({ data: [] as { jamaah_id: string }[] }),
    supabase
      .from("pertemuan")
      .select("kegiatan_id, kelompok_id, tanggal")
      .eq("id", sesi.pertemuan_id)
      .maybeSingle<{ kegiatan_id: string; kelompok_id: string | null; tanggal: string }>(),
  ]);
  const hrefPertemuan = pertemuan
    ? `/kegiatan/pertemuan?k=${pertemuan.kegiatan_id}&kel=${pertemuan.kelompok_id ?? "desa"}&t=${pertemuan.tanggal}`
    : null;
  const waktuScan = sesi.ditutup ? "lewat_waktu" : jendelaScan(sesi);
  const waktuAbsensi = jamAbsensi(sesi);

  const petaCatatan = new Map((catatan ?? []).map((c) => [c.jamaah_id, c]));
  const daftar = [...(peserta ?? [])];
  // Catatan milik jamaah yang kini di luar daftar peserta (mis. sudah nonaktif) tetap ditampilkan.
  const lain = (catatan ?? []).filter((c) => !daftar.some((p) => p.id === c.jamaah_id)).map((c) => c.jamaah_id);
  if (lain.length) {
    const { data } = await supabase
      .from("jamaah")
      .select("id, kode, nama_lengkap, kelompok_id")
      .in("id", lain)
      .returns<Peserta[]>();
    daftar.push(...(data ?? []));
    daftar.sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, "id"));
  }
  const ringan = new Set((keringanan ?? []).map((k) => k.jamaah_id));

  const jumlah = { hadir: 0, izin: 0, sakit: 0 };
  for (const c of catatan ?? []) jumlah[c.status] += 1;
  const belum = daftar.filter((p) => !petaCatatan.has(p.id)).length;

  const tampil = (satu(param.tampil) in TAMPIL ? satu(param.tampil) : "semua") as keyof typeof TAMPIL;
  const q = satu(param.q).trim().slice(0, 60).toLowerCase();
  const terlihat = daftar.filter((p) => {
    const c = petaCatatan.get(p.id);
    if (tampil === "belum" ? c : tampil !== "semua" && c?.status !== tampil) return false;
    return !q || p.nama_lengkap.toLowerCase().includes(q) || p.kode.toLowerCase().includes(q);
  });

  const bolehCatat = bolehCatatSesi(akses, sesi);
  const wilayah = sesi.kelompok_id ? (namaKelompok.get(sesi.kelompok_id) ?? "Kelompok") : "Seluruh desa";

  /** Tautan filter peserta yang mempertahankan pencarian. */
  const keTampil = (t: string) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (t !== "semua") u.set("tampil", t);
    const str = u.toString();
    return str ? `/absensi/${sesi.id}?${str}` : `/absensi/${sesi.id}`;
  };
  const jumlahTampil: Record<keyof typeof TAMPIL, number> = { semua: daftar.length, belum, ...jumlah };

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <header className="flex flex-col gap-4 pt-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight lg:text-3xl">{sesi.nama}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted sm:text-[0.95rem]">
            {tanggalJam(sesi.mulai)}
            {sesi.selesai ? ` – ${jam(sesi.selesai)} WIB` : ""} · {wilayah}
            {sesi.hanya_generus && <Badge nada="utama">Generus</Badge>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hrefPertemuan && (
            <Link href={hrefPertemuan} className={buttonClass("netral", "h-10 px-4")}>
              <CalendarDays className="size-4" aria-hidden />
              Pertemuan
            </Link>
          )}
          <Link href={`/absensi/rekap?jenis=sesi&sesi=${sesi.id}`} className={buttonClass("netral", "h-10 px-4")}>
            <ChartColumn className="size-4" aria-hidden />
            Rekap
          </Link>
          <JamSesi buka={waktuAbsensi.buka} tutup={waktuAbsensi.tutup} ditutup={sesi.ditutup} />
        </div>
      </header>

      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {[
          { label: "Hadir", nilai: jumlah.hadir, kelas: "text-success" },
          { label: "Izin", nilai: jumlah.izin, kelas: "text-primary" },
          { label: "Sakit", nilai: jumlah.sakit, kelas: "text-warning" },
          { label: "Belum", labelPanjang: "Belum tercatat", nilai: belum, kelas: "text-muted" },
        ].map((s) => (
          <div key={s.label} className="flex flex-col rounded-card bg-surface px-2 py-3 text-center sm:px-5 sm:py-4 sm:text-left">
            <span className={`block text-2xl font-semibold tabular-nums sm:text-3xl ${s.kelas}`}>{s.nilai}</span>
            <span className="block text-xs text-muted sm:order-first sm:text-sm">
              <span className="sm:hidden">{s.label}</span>
              <span className="hidden sm:inline">{s.labelPanjang ?? s.label}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[25rem_minmax(0,1fr)] lg:items-start lg:gap-5">
        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          {bolehCatat && !waktuScan ? (
            <Card className="flex flex-col gap-4">
              <h2 className="text-[1.0625rem] font-semibold">Scan kehadiran</h2>
              <PanelScan catat={catatKode.bind(null, sesi.id)} bolehLihatKeringanan={akses.bolehLihatKeringanan} />
              <Link href={`/layar/${sesi.id}`} target="_blank" className={buttonClass("kedua", "w-full")}>
                <QrCode className="size-4" aria-hidden />
                Tampilkan QR layar
              </Link>
            </Card>
          ) : (
            bolehCatat && (
              <Card className="text-sm text-muted">
                {waktuScan === "lewat_waktu"
                  ? "Absensi sudah tertutup otomatis: scan kartu & QR layar tidak diterima lagi."
                  : `Scan kartu & QR layar terbuka otomatis ${tanggalJam(waktuAbsensi.buka)}.`}{" "}
                Kehadiran yang belum tercatat tetap bisa diisi dari daftar peserta.
              </Card>
            )
          )}
          <p className="px-1 text-xs text-muted">
            Absensi otomatis terbuka {tanggalJam(waktuAbsensi.buka)} dan tertutup {tanggalJam(waktuAbsensi.tutup)}. Nama,
            waktu, dan peserta mengikuti pertemuannya di Kegiatan; bila pertemuan ditandai libur, absensi ini ikut
            terhapus.
          </p>
        </div>

        <section className="overflow-hidden rounded-card bg-surface">
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[1.0625rem] font-semibold">Peserta</h2>
              {bolehCatat && <span className="hidden text-xs text-muted sm:inline">H = hadir · I = izin · S = sakit</span>}
            </div>
            <FormOtomatis>
              {tampil !== "semua" && <input type="hidden" name="tampil" value={tampil} />}
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden />
                <input
                  name="q"
                  type="search"
                  defaultValue={q}
                  placeholder="Cari nama atau kode jamaah"
                  aria-label="Cari peserta"
                  className={`${INPUT_CLASS} w-full rounded-pill pl-11`}
                />
              </div>
            </FormOtomatis>
            <nav aria-label="Tampilkan" className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              {(Object.keys(TAMPIL) as (keyof typeof TAMPIL)[]).map((t) => (
                <Link
                  key={t}
                  href={keTampil(t)}
                  aria-current={tampil === t ? "true" : undefined}
                  className={`flex h-8 shrink-0 items-center gap-1.5 rounded-pill px-3 text-sm transition-colors duration-200 ease-oneui ${
                    tampil === t ? "bg-primary font-semibold text-primary-fg" : "bg-surface text-fg ring-1 ring-border hover:bg-surface-muted"
                  }`}
                >
                  {TAMPIL[t]}
                  <span className="tabular-nums opacity-80">{jumlahTampil[t]}</span>
                </Link>
              ))}
            </nav>
          </div>

          {terlihat.length === 0 ? (
            <p className="border-t border-border px-5 py-8 text-center text-sm text-muted">Tidak ada peserta yang cocok.</p>
          ) : (
            <ul>
              {terlihat.map((p) => {
                const c = petaCatatan.get(p.id);
                const nilai = !c ? "" : c.status === "izin" ? `izin:${c.alasan_izin}` : c.status;
                return (
                  <li key={p.id} className="flex items-center gap-3 border-t border-border px-4 py-3 sm:px-5">
                    <span
                      aria-hidden
                      className="hidden size-9 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-sm font-semibold text-primary sm:flex"
                    >
                      {p.nama_lengkap.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <Link href={`/jamaah/${p.id}`} className="font-semibold hover:underline">
                          {p.nama_lengkap}
                        </Link>
                        {ringan.has(p.id) && <Badge>Keringanan</Badge>}
                      </span>
                      <span className="block truncate text-xs text-muted tabular-nums sm:text-sm">
                        {[
                          sesi.kelompok_id ? null : namaKelompok.get(p.kelompok_id),
                          c
                            ? `${c.status === "izin" ? `Izin (${LABEL_ALASAN_IZIN[c.alasan_izin ?? ""]?.toLowerCase()})` : c.status === "hadir" ? "Hadir" : "Sakit"} · ${c.jalur === "kartu" ? "scan kartu" : c.jalur === "layar" ? "scan layar" : "dicatat admin"} · ${jamDetik(c.dicatat_at)}`
                            : "Belum tercatat",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    {bolehCatat ? (
                      <PilihStatus aksi={ubahStatusPeserta.bind(null, sesi.id, p.id)} nilai={nilai} nama={p.nama_lengkap} />
                    ) : (
                      c && <Badge nada={c.status === "hadir" ? "sukses" : "netral"}>{c.status}</Badge>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
