import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, CircleAlert, GraduationCap, Home, Plus, Search, X } from "lucide-react";
import { JamaahBelumMenyala } from "@/components/jamaah/belum-menyala";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { INPUT_CLASS } from "@/components/ui/input";
import { getAksesJamaah, getAturanKategori } from "@/lib/jamaah/akses";
import { cariPemeriksaan, getPerluDicek } from "@/lib/jamaah/periksa";
import { createClient } from "@/lib/supabase/server";
import { FormOtomatis } from "@/components/ui/form-otomatis";
import { Memuat } from "@/components/ui/memuat";

export const metadata: Metadata = {
  title: "Jamaah",
};

const PER_HALAMAN = 50;

type Cari = { q?: string; kelompok?: string; kategori?: string; status?: string; hal?: string; periksa?: string };

type BarisJamaah = {
  id: string;
  kode: string;
  nama_lengkap: string;
  nama_panggilan: string | null;
  jenis_kelamin: "L" | "P";
  usia: number | null;
  kelompok_id: string;
  kategori_jamaah_nama: string | null;
  termasuk_generus: boolean;
  aktif: boolean;
};

export default function JamaahPage({ searchParams }: PageProps<"/jamaah">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Jamaah" />
          <Memuat className="h-96" />
        </>
      }
    >
      <DaftarJamaah cari={searchParams as Promise<Cari>} />
    </Suspense>
  );
}

/** Buang karakter yang bermakna khusus di filter PostgREST. */
function bersihkan(teks: string): string {
  return teks.replace(/[,()*%\\:"]/g, " ").trim().slice(0, 60);
}

function satu(nilai: string | string[] | undefined): string {
  return (Array.isArray(nilai) ? nilai[0] : nilai) ?? "";
}

async function DaftarJamaah({ cari }: { cari: Promise<Cari> }) {
  const [akses, aturan, param] = await Promise.all([getAksesJamaah(), getAturanKategori(), cari]);
  if (!akses || akses.kelompokLihat.length === 0) {
    return (
      <>
        <PageHeader title="Jamaah" />
        <JamaahBelumMenyala />
      </>
    );
  }

  const q = bersihkan(satu(param.q));
  const kelompok = satu(param.kelompok);
  const kategori = satu(param.kategori);
  const status = ["nonaktif", "semua"].includes(satu(param.status)) ? satu(param.status) : "aktif";
  const hal = Math.max(1, Number.parseInt(satu(param.hal), 10) || 1);

  const kelompokIds = akses.kelompokLihat.map((k) => k.id);
  const namaKelompok = new Map(akses.kelompokLihat.map((k) => [k.id, k.nama]));

  const supabase = await createClient();
  // Mode "Perlu dicek": daftar dihitung di server (lib/jamaah/periksa), filter lain diabaikan.
  const pemeriksaan = cariPemeriksaan(satu(param.periksa));
  const periksa = await getPerluDicek();
  const jumlahPerluDicek = periksa?.perJamaah.size ?? 0;
  let jamaah: BarisJamaah[] | null;
  let count: number | null;
  if (pemeriksaan && periksa) {
    const ids = periksa.hasil[pemeriksaan.kode];
    count = ids.length;
    jamaah = ids
      .slice((hal - 1) * PER_HALAMAN, hal * PER_HALAMAN)
      .map((id) => periksa.baris.get(id))
      .filter((j): j is NonNullable<typeof j> => Boolean(j));
  } else {
  let kueri = supabase
    .from("jamaah_dengan_kategori")
    .select(
      "id, kode, nama_lengkap, nama_panggilan, jenis_kelamin, usia, kelompok_id, kategori_jamaah_nama, termasuk_generus, aktif",
      { count: "exact" },
    )
    // Hanya kelompok yang modul Jamaah-nya menyala; batas wewenang = RLS.
    .in("kelompok_id", kelompokIds.includes(kelompok) ? [kelompok] : kelompokIds);
  if (q) kueri = kueri.or(`nama_lengkap.ilike.%${q}%,nama_panggilan.ilike.%${q}%,kode.ilike.%${q}%`);
  if (kategori === "tanpa") kueri = kueri.is("kategori_jamaah_id", null);
  else if (aturan.some((k) => k.id === kategori)) kueri = kueri.eq("kategori_jamaah_id", kategori);
  if (status !== "semua") kueri = kueri.eq("aktif", status === "aktif");

  const hasil = await kueri
    .order("nama_lengkap")
    .range((hal - 1) * PER_HALAMAN, hal * PER_HALAMAN - 1)
    .returns<BarisJamaah[]>();
  jamaah = hasil.data;
  count = hasil.count;
  }

  // Penanda keringanan hanya untuk admin yang berizin (RLS menyaring sisanya).
  const keringanan = new Set<string>();
  if (akses.bolehLihatKeringanan && jamaah?.length) {
    const { data } = await supabase
      .from("jamaah_keringanan")
      .select("jamaah_id")
      .eq("aktif", true)
      .in(
        "jamaah_id",
        jamaah.map((j) => j.id),
      );
    for (const k of data ?? []) keringanan.add(k.jamaah_id);
  }

  const total = count ?? 0;
  const jumlahHal = Math.max(1, Math.ceil(total / PER_HALAMAN));
  const keHal = (n: number) => {
    const u = new URLSearchParams();
    if (pemeriksaan) u.set("periksa", pemeriksaan.kode);
    if (q) u.set("q", q);
    if (kelompok) u.set("kelompok", kelompok);
    if (kategori) u.set("kategori", kategori);
    if (status !== "aktif") u.set("status", status);
    if (n > 1) u.set("hal", String(n));
    const s = u.toString();
    return s ? `/jamaah?${s}` : "/jamaah";
  };
  const adaFilter = Boolean(pemeriksaan || q || kelompok || kategori || status !== "aktif");

  // Ringkasan (jamaah aktif di kelompok yang terlihat; batas tetap RLS).
  const { data: ringkas } = await supabase
    .from("jamaah_dengan_kategori")
    .select("jenis_kelamin, termasuk_generus, kategori_jamaah_id")
    .in("kelompok_id", kelompokIds)
    .eq("aktif", true)
    .returns<{ jenis_kelamin: "L" | "P"; termasuk_generus: boolean; kategori_jamaah_id: string | null }[]>();
  const semuaAktif = ringkas ?? [];
  const jumlahAktif = semuaAktif.length;
  const jumlahLaki = semuaAktif.filter((r) => r.jenis_kelamin === "L").length;
  const jumlahGenerus = semuaAktif.filter((r) => r.termasuk_generus).length;
  const caberawit = aturan.find((k) => k.nama.toLowerCase() === "caberawit");
  const jumlahCaberawit = caberawit ? semuaAktif.filter((r) => r.kategori_jamaah_id === caberawit.id).length : null;

  /** Tautan filter yang mempertahankan pencarian & pilihan lain. */
  const keFilter = (ubah: Partial<Record<"kategori" | "kelompok" | "status", string>>) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    const k = { kelompok, kategori, status: status === "aktif" ? "" : status, ...ubah };
    if (k.kelompok) u.set("kelompok", k.kelompok);
    if (k.kategori) u.set("kategori", k.kategori);
    if (k.status) u.set("status", k.status);
    const t = u.toString();
    return t ? `/jamaah?${t}` : "/jamaah";
  };
  const pilihanKategori = [
    { id: "", nama: "Semua" },
    ...aturan.filter((k) => !akses.generusSaja || k.termasuk_generus).map((k) => ({ id: k.id, nama: k.nama })),
    ...(akses.generusSaja ? [] : [{ id: "tanpa", nama: "Tanpa kategori" }]),
  ];
  const bolehTambah = akses.kelompokTambah.length > 0;
  const hanyaLihat = !bolehTambah && akses.kelompokUbah.length === 0;

  return (
    <>
      <header className="flex flex-col gap-4 pt-10 pb-5 lg:flex-row lg:items-end lg:justify-between lg:pt-14 lg:pb-6">
        <div>
          <h1 className="text-[2.125rem] leading-tight font-semibold tracking-tight lg:text-4xl">Jamaah</h1>
          <p className="mt-1.5 text-[0.95rem] text-muted">
            {akses.generusSaja
              ? `Jamaah generus di wilayah tugas · ${jumlahAktif} aktif`
              : `${akses.kelompokLihat.map((k) => k.nama).join(", ")} · ${jumlahAktif} jamaah aktif`}
          </p>
        </div>
        {/* Laptop: aksi di kanan judul. HP: pintasan di bawah judul + tombol Tambah mengambang. */}
        <div className="hidden flex-wrap items-center gap-2 lg:flex">
          {akses.kelompokKeluargaLihat.length > 0 && (
            <Link href="/jamaah/keluarga" className={buttonClass("netral")}>
              <Home className="size-4" aria-hidden />
              Keluarga
            </Link>
          )}
          {akses.kelompokUbah.length > 0 && (
            <Link href="/jamaah/kenaikan-kelas" className={buttonClass("netral")}>
              <GraduationCap className="size-4" aria-hidden />
              Kenaikan kelas
            </Link>
          )}
          {bolehTambah ? (
            <Link href="/jamaah/baru" className={buttonClass("utama")}>
              <Plus className="size-4" aria-hidden />
              Tambah jamaah
            </Link>
          ) : hanyaLihat ? (
            <Badge>Hanya lihat</Badge>
          ) : null}
        </div>
        <div className="-mx-gutter flex gap-2 overflow-x-auto px-gutter pb-1 lg:hidden">
          {jumlahPerluDicek > 0 && (
            <Link
              href="/jamaah/periksa"
              className="flex shrink-0 items-center gap-2 rounded-card bg-warning/10 px-3.5 py-3 text-sm font-semibold text-warning"
            >
              <CircleAlert className="size-4" aria-hidden />
              {jumlahPerluDicek} perlu dicek
            </Link>
          )}
          {akses.kelompokKeluargaLihat.length > 0 && (
            <Link href="/jamaah/keluarga" className="flex shrink-0 items-center gap-2 rounded-card bg-surface px-3.5 py-3 text-sm font-medium">
              <Home className="size-4" aria-hidden />
              Keluarga
            </Link>
          )}
          {akses.kelompokUbah.length > 0 && (
            <Link
              href="/jamaah/kenaikan-kelas"
              className="flex shrink-0 items-center gap-2 rounded-card bg-surface px-3.5 py-3 text-sm font-medium"
            >
              <GraduationCap className="size-4" aria-hidden />
              Kenaikan kelas
            </Link>
          )}
          {hanyaLihat && (
            <span className="flex shrink-0 items-center">
              <Badge>Hanya lihat</Badge>
            </span>
          )}
        </div>
      </header>

      <div className="mb-4 hidden gap-3 lg:grid lg:grid-cols-4">
        <Ringkasan label="Aktif" nilai={jumlahAktif} keterangan={`Laki-laki ${jumlahLaki} · Perempuan ${jumlahAktif - jumlahLaki}`} />
        <Ringkasan
          label="Generus"
          nilai={jumlahGenerus}
          keterangan={jumlahAktif ? `${Math.round((jumlahGenerus / jumlahAktif) * 100)}% dari jamaah aktif` : undefined}
        />
        {jumlahCaberawit !== null && caberawit && (
          <Ringkasan label="Caberawit" nilai={jumlahCaberawit} href={keFilter({ kategori: caberawit.id })} />
        )}
        <Ringkasan
          label="Perlu dicek"
          nilai={jumlahPerluDicek}
          keterangan={jumlahPerluDicek ? "Klik untuk merapikan" : "Alhamdulillah, data rapi"}
          href={jumlahPerluDicek ? "/jamaah/periksa" : undefined}
          peringatan={jumlahPerluDicek > 0}
        />
      </div>

      {pemeriksaan ? (
        <div className="mb-4 flex items-start gap-3 rounded-card bg-warning/10 p-4 sm:p-5">
          <CircleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">Perlu dicek: {pemeriksaan.judul}</p>
            <p className="mt-0.5 text-muted">{pemeriksaan.keterangan}</p>
            <Link href="/jamaah/periksa" className="mt-2 inline-block font-medium text-primary">
              Semua yang perlu dicek
            </Link>
          </div>
          <Link
            href="/jamaah"
            aria-label="Tutup filter perlu dicek"
            className="rounded-pill p-1.5 text-muted hover:bg-surface hover:text-fg"
          >
            <X className="size-5" aria-hidden />
          </Link>
        </div>
      ) : (
        <div className="mb-4 flex flex-col gap-3 lg:rounded-card lg:bg-surface lg:p-5">
          <FormOtomatis className="flex flex-wrap gap-3">
            {/* Pilihan kategori lewat chip di bawah; nilainya ikut terkirim saat mencari. */}
            {kategori && <input type="hidden" name="kategori" value={kategori} />}
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                name="q"
                type="search"
                defaultValue={q}
                placeholder="Cari nama, panggilan, atau kode KW-…"
                aria-label="Cari jamaah"
                className={`${INPUT_CLASS} w-full rounded-pill bg-surface pl-11 lg:bg-surface-muted`}
              />
            </div>
            <div className="flex gap-3 sm:contents">
              {akses.kelompokLihat.length > 1 && (
                <select name="kelompok" defaultValue={kelompok} aria-label="Kelompok" className={`${INPUT_CLASS} w-36 sm:w-44`}>
                  <option value="">Semua kelompok</option>
                  {akses.kelompokLihat.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama}
                    </option>
                  ))}
                </select>
              )}
              <select name="status" defaultValue={status} aria-label="Status" className={`${INPUT_CLASS} w-28 sm:w-36`}>
                <option value="aktif">Aktif</option>
                <option value="nonaktif">Nonaktif</option>
                <option value="semua">Semua status</option>
              </select>
            </div>
          </FormOtomatis>
          <nav aria-label="Kategori" className="-mx-gutter flex gap-2 overflow-x-auto px-gutter pb-1 lg:mx-0 lg:flex-wrap lg:px-0 lg:pb-0">
            {pilihanKategori.map((k) => {
              const pilih = kategori === k.id;
              return (
                <Link
                  key={k.id || "semua"}
                  href={keFilter({ kategori: k.id })}
                  aria-current={pilih ? "true" : undefined}
                  className={`flex h-9 shrink-0 items-center rounded-pill px-3.5 text-sm transition-colors duration-200 ease-oneui ${
                    pilih ? "bg-primary font-semibold text-primary-fg" : "bg-surface text-fg ring-1 ring-border hover:bg-surface-muted"
                  }`}
                >
                  {k.nama}
                </Link>
              );
            })}
          </nav>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between gap-3 px-1 text-sm text-muted">
        <p>
          {total} jamaah{adaFilter ? " cocok" : ""}
          {jumlahHal > 1 && ` · halaman ${hal} dari ${jumlahHal}`}
        </p>
        {adaFilter && (
          <Link href="/jamaah" className="font-medium text-primary">
            Hapus filter
          </Link>
        )}
      </div>

      {!jamaah ? (
        <Card className="text-sm text-danger">Mohon maaf, data jamaah belum berhasil dimuat. Silakan muat ulang halaman.</Card>
      ) : jamaah.length === 0 ? (
        <Card className="text-center text-sm text-muted">
          {adaFilter
            ? "Tidak ada jamaah yang cocok dengan pencarian ini."
            : akses.kelompokTambah.length > 0
              ? "Belum ada data jamaah. Mulai dengan tombol Tambah jamaah."
              : "Belum ada data jamaah yang bisa ditampilkan."}
        </Card>
      ) : (
        <ul className="overflow-hidden rounded-card bg-surface">
          {jamaah.map((j, i) => {
            // Urut nama: kelompokkan per huruf awal seperti daftar kontak.
            const huruf = j.nama_lengkap.charAt(0).toUpperCase();
            const hurufBaru = !pemeriksaan && huruf !== jamaah[i - 1]?.nama_lengkap.charAt(0).toUpperCase();
            const kategoriBadge = j.kategori_jamaah_nama ? (
              <Badge nada={j.termasuk_generus ? "utama" : "netral"}>{j.kategori_jamaah_nama}</Badge>
            ) : (
              <Badge nada="bahaya">Tanpa kategori</Badge>
            );
            return (
              <li key={j.id} className={i > 0 ? "border-t border-border" : ""}>
                {hurufBaru && (
                  <p aria-hidden className="px-5 pt-3 pb-1 text-sm font-semibold text-primary">
                    {huruf}
                  </p>
                )}
                <Link
                  href={`/jamaah/${j.id}`}
                  className="flex items-center gap-4 px-5 py-3 transition-colors duration-200 ease-oneui hover:bg-surface-muted lg:grid lg:grid-cols-[2.5rem_minmax(0,1.6fr)_minmax(0,1fr)_10rem_7rem_1.25rem]"
                >
                  <span
                    aria-hidden
                    className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-sm font-semibold text-primary"
                  >
                    {huruf}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold">{j.nama_lengkap}</span>
                      {periksa?.perJamaah.has(j.id) && (
                        <span title="Perlu dicek" className="size-2 rounded-pill bg-warning" aria-label="Perlu dicek" />
                      )}
                      {!j.aktif && <Badge nada="bahaya">Nonaktif</Badge>}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-muted">
                      <span className="lg:hidden">
                        {[j.kategori_jamaah_nama ?? "Tanpa kategori", j.usia !== null ? `${j.usia} th` : null, akses.kelompokLihat.length > 1 ? namaKelompok.get(j.kelompok_id) : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      <span className="hidden lg:inline">
                        {[j.nama_panggilan, j.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </span>
                  <span className="hidden truncate text-sm text-muted tabular-nums lg:block">
                    {[j.kode, j.usia !== null ? `${j.usia} th` : null, akses.kelompokLihat.length > 1 ? namaKelompok.get(j.kelompok_id) : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="hidden lg:block">{kategoriBadge}</span>
                  <span className="hidden lg:block">{keringanan.has(j.id) && <Badge>Keringanan</Badge>}</span>
                  <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {jumlahHal > 1 && (
        <nav aria-label="Halaman" className="mt-4 flex items-center justify-between gap-3">
          {hal > 1 ? (
            <Link href={keHal(hal - 1)} className={buttonClass("netral")}>
              Sebelumnya
            </Link>
          ) : (
            <span />
          )}
          {hal < jumlahHal && (
            <Link href={keHal(hal + 1)} className={buttonClass("netral")}>
              Berikutnya
            </Link>
          )}
        </nav>
      )}

      {bolehTambah && (
        <Link
          href="/jamaah/baru"
          className="fixed right-4 bottom-[calc(var(--spacing-bottomnav)+env(safe-area-inset-bottom)+1rem)] z-10 flex h-14 items-center gap-2 rounded-pill bg-primary px-5 font-semibold text-primary-fg shadow-[0_8px_24px_rgb(2_110_154/0.35)] lg:hidden"
        >
          <Plus className="size-5" aria-hidden />
          Tambah
        </Link>
      )}
    </>
  );
}

/** Kartu angka ringkasan di atas daftar (laptop). */
function Ringkasan({
  label,
  nilai,
  keterangan,
  href,
  peringatan = false,
}: {
  label: string;
  nilai: number;
  keterangan?: string;
  href?: string;
  peringatan?: boolean;
}) {
  const isi = (
    <>
      <span className="block text-sm text-muted">{label}</span>
      <span className={`mt-1 block text-3xl font-semibold tabular-nums ${peringatan ? "text-warning" : ""}`}>{nilai}</span>
      {keterangan && <span className="mt-0.5 block text-xs text-muted">{keterangan}</span>}
    </>
  );
  const kelas = `rounded-card px-5 py-4 ${peringatan ? "bg-warning/10" : "bg-surface"}`;
  return href ? (
    <Link href={href} className={`${kelas} transition-colors duration-200 ease-oneui hover:bg-surface-muted`}>
      {isi}
    </Link>
  ) : (
    <div className={kelas}>{isi}</div>
  );
}
