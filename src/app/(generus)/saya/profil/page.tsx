import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, KeyRound, LogOut, MapPin, MessageSquareWarning } from "lucide-react";
import { FormDataDiri, FormUsulanKoreksi } from "@/components/generus/form-profil";
import { SaklarNotifikasi } from "@/components/generus/saklar-notifikasi";
import { TombolAksi } from "@/components/pengaturan/tombol-aksi";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { batalkanUsulanKoreksi, keluarGenerus } from "@/lib/generus/actions";
import { wajibGenerus } from "@/lib/generus/akun";
import { hitungKelengkapan } from "@/lib/generus/kelengkapan";
import { hariIniWib } from "@/lib/kegiatan/jadwal";
import { LABEL_BAGIAN_USULAN, LABEL_STATUS_PERNIKAHAN } from "@/lib/label";
import { createClient } from "@/lib/supabase/server";
import { waktuRelatif } from "@/lib/waktu";
import { Memuat } from "@/components/ui/memuat";

export const metadata: Metadata = {
  title: "Profil Saya",
};

type DataDiri = {
  kode: string;
  nama_lengkap: string;
  nama_panggilan: string | null;
  jenis_kelamin: "L" | "P";
  status_pernikahan: string | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  status_sekolah: string | null;
  kelas: number | null;
  pendidikan_terakhir: string | null;
  kegiatan: string | null;
  kategori_jamaah_nama: string | null;
};
type Usulan = {
  id: string;
  bagian: string;
  isi: string;
  status: "menunggu" | "selesai" | "ditolak";
  tanggapan: string | null;
  created_at: string;
};

export default function ProfilSayaPage() {
  return (
    <Suspense fallback={<Memuat className="mt-8 h-96" />}>
      <ProfilSaya />
    </Suspense>
  );
}

async function ProfilSaya() {
  const generus = await wajibGenerus();
  const supabase = await createClient();
  // RLS: generus hanya bisa membaca baris miliknya sendiri.
  const [{ data: j }, { data: kontak }, { data: alamat }, { data: usulan }] = await Promise.all([
    supabase
      .from("jamaah_dengan_kategori")
      .select(
        "kode, nama_lengkap, nama_panggilan, jenis_kelamin, status_pernikahan, tempat_lahir, tanggal_lahir, status_sekolah, kelas, pendidikan_terakhir, kegiatan, kategori_jamaah_nama",
      )
      .eq("id", generus.jamaah.id)
      .maybeSingle<DataDiri>(),
    supabase.from("jamaah_kontak").select("no_hp, email, no_hp_wali").eq("jamaah_id", generus.jamaah.id).maybeSingle(),
    supabase
      .from("jamaah_pribadi")
      .select("ktp_wilayah, ktp_jalan, nama_ayah, nama_ibu")
      .eq("jamaah_id", generus.jamaah.id)
      .maybeSingle(),
    supabase
      .from("usulan_koreksi")
      .select("id, bagian, isi, status, tanggapan, created_at")
      .eq("jamaah_id", generus.jamaah.id)
      .order("created_at", { ascending: false })
      .limit(10)
      .returns<Usulan[]>(),
  ]);
  if (!j) return null;
  const ringkasAlamat = [alamat?.ktp_jalan, alamat?.ktp_wilayah?.split(",")[0]].filter(Boolean).join(", ");
  const lengkap = hitungKelengkapan({
    tanggal_lahir: j.tanggal_lahir,
    tempat_lahir: j.tempat_lahir,
    status_sekolah: j.status_sekolah,
    kelas: j.kelas,
    no_hp: kontak?.no_hp ?? null,
    no_hp_wali: kontak?.no_hp_wali ?? null,
    nama_ayah: alamat?.nama_ayah ?? null,
    nama_ibu: alamat?.nama_ibu ?? null,
    ada_alamat: Boolean(alamat?.ktp_wilayah || alamat?.ktp_jalan),
  });

  const baris = "flex items-center gap-3.5 border-t border-border px-5 py-3.5 transition-colors duration-200 ease-oneui hover:bg-surface-muted";

  return (
    <div className="flex flex-col gap-4 pt-6 lg:pt-8">
      <header>
        <h1 className="text-[2.125rem] leading-tight font-semibold tracking-tight lg:text-4xl">Profil saya</h1>
        <p className="mt-1.5 text-[0.95rem] text-muted">Data diri yang bisa diubah sendiri.</p>
      </header>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          <Card className="flex flex-col items-center text-center">
            <span
              aria-hidden
              className="flex size-22 items-center justify-center rounded-pill bg-primary-soft text-4xl font-semibold text-primary"
            >
              {j.nama_lengkap.trim().charAt(0).toUpperCase()}
            </span>
            <h2 className="mt-3 text-xl font-semibold">{j.nama_lengkap}</h2>
            <p className="mt-1 text-sm text-muted tabular-nums">
              {[j.kategori_jamaah_nama, generus.jamaah.kelompok, `@${generus.username}`].filter(Boolean).join(" · ")}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              <Badge nada="utama">{j.kode}</Badge>
              <Badge>{j.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"}</Badge>
              {j.status_pernikahan && <Badge>{LABEL_STATUS_PERNIKAHAN[j.status_pernikahan] ?? j.status_pernikahan}</Badge>}
            </div>
            <div className="mt-4 w-full max-w-60">
              <div
                className="h-1.5 overflow-hidden rounded-pill bg-surface-muted"
                role="progressbar"
                aria-label="Kelengkapan data diri"
                aria-valuenow={lengkap.persen}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="h-full rounded-pill bg-primary transition-[width] duration-500" style={{ width: `${lengkap.persen}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-muted">Data diri {lengkap.persen}% lengkap</p>
            </div>
            <p className="mt-3 text-xs text-muted">Nama, jenis kelamin, status pernikahan, dan kelompok diubah admin.</p>
          </Card>

          <nav aria-label="Akun" className="overflow-hidden rounded-card bg-surface">
            <h2 className="px-5 pt-4 pb-1.5 text-sm font-semibold text-muted">Akun</h2>
            <Link href="/saya/alamat" className={baris}>
              <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Alamat</span>
                <span className="block truncate text-sm text-muted">{ringkasAlamat || "Belum diisi"}</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
            </Link>
            <Link href="/saya/pin" className={baris}>
              <KeyRound className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1 font-medium">Ganti PIN</span>
              <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
            </Link>
            <a href="#lapor" className={baris}>
              <MessageSquareWarning className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1 font-medium">Lapor data yang salah</span>
              <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
            </a>
            <form action={keluarGenerus} className="border-t border-border">
              <button type="submit" className="flex w-full items-center gap-3.5 px-5 py-3.5 text-left font-medium text-danger hover:bg-danger/5">
                <LogOut className="size-5 shrink-0" aria-hidden />
                Keluar
              </button>
            </form>
          </nav>
          <SaklarNotifikasi />
        </div>

        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-3 rounded-card bg-surface p-5 sm:p-6">
            <div className="flex items-end justify-between gap-3">
              <h2 className="text-lg font-semibold">Data diri</h2>
              <span className="text-xs text-muted">{lengkap.persen}% lengkap</span>
            </div>
            {lengkap.kurang.length > 0 && <p className="text-xs text-muted">Belum diisi: {lengkap.kurang.join(", ")}.</p>}
            <FormDataDiri
              hariIni={hariIniWib()}
              nilai={{
                nama_panggilan: j.nama_panggilan,
                tempat_lahir: j.tempat_lahir,
                tanggal_lahir: j.tanggal_lahir,
                status_sekolah: j.status_sekolah,
                kelas: j.kelas,
                pendidikan_terakhir: j.pendidikan_terakhir,
                kegiatan: j.kegiatan,
                no_hp: kontak?.no_hp ?? null,
                email: kontak?.email ?? null,
                no_hp_wali: kontak?.no_hp_wali ?? null,
                nama_ayah: alamat?.nama_ayah ?? null,
                nama_ibu: alamat?.nama_ibu ?? null,
              }}
            />
          </section>

          <section id="lapor" className="flex scroll-mt-6 flex-col gap-2">
            <h2 className="px-1 text-sm font-semibold text-muted">Lapor data yang diubah admin</h2>
        <Card>
          <FormUsulanKoreksi />
        </Card>
        {(usulan ?? []).length > 0 && (
          <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
            {(usulan ?? []).map((u) => (
              <li key={u.id} className="flex items-start gap-3 px-5 py-4 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {LABEL_BAGIAN_USULAN[u.bagian] ?? u.bagian}: <span className="font-normal">“{u.isi}”</span>
                  </span>
                  <span className="block text-xs text-muted">{waktuRelatif(u.created_at)}</span>
                  {u.tanggapan && <span className="mt-1 block text-muted">Admin: {u.tanggapan}</span>}
                </span>
                <span className="flex flex-col items-end gap-2">
                  <Badge nada={u.status === "selesai" ? "sukses" : u.status === "ditolak" ? "bahaya" : "netral"}>
                    {u.status === "selesai" ? "Sudah dibetulkan" : u.status === "ditolak" ? "Ditolak" : "Menunggu"}
                  </Badge>
                  {u.status === "menunggu" && (
                    <TombolAksi aksi={batalkanUsulanKoreksi.bind(null, u.id)} label="Batalkan" />
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
          </section>
        </div>
      </div>
    </div>
  );
}
