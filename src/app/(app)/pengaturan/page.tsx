import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import {
  BAGIAN_PENGATURAN,
  JUDUL_GRUP,
  type BagianPengaturan,
  type GrupPengaturan,
} from "@/components/pengaturan/bagian";
import { Badge } from "@/components/ui/badge";
import { punyaIzin, punyaIzinDiManaPun, ringkasPeran, wajibAdmin } from "@/lib/auth/admin";
import { Memuat } from "@/components/ui/memuat";

export const metadata: Metadata = {
  title: "Pengaturan",
};

/**
 * Halaman utama Pengaturan (docs/pedoman-desain.md): kartu akun di atas,
 * lalu bagian dikelompokkan (Akun, Desa, Data & sistem, Bantuan) seperti
 * Pengaturan One UI. Laptop: dua kolom. Bagian yang tampil mengikuti izin.
 */
export default function PengaturanPage() {
  return (
    <>
      <header className="pt-10 pb-5 lg:pt-14 lg:pb-6">
        <h1 className="text-[2.125rem] leading-tight font-semibold tracking-tight lg:text-4xl">Pengaturan</h1>
        <p className="mt-1.5 text-[0.95rem] text-muted">Akun, admin, dan data dasar desa.</p>
      </header>
      <Suspense fallback={<Memuat className="h-64" />}>
        <DaftarBagian />
      </Suspense>
    </>
  );
}

async function DaftarBagian() {
  const admin = await wajibAdmin();
  const bagian = BAGIAN_PENGATURAN.filter(
    (b) =>
      (!b.izin && !b.izinWilayah) ||
      (b.izin !== undefined && punyaIzin(admin, b.izin)) ||
      [b.izinWilayah ?? []].flat().some((izin) => punyaIzinDiManaPun(admin, izin)),
  );
  // "Akun saya" tampil sebagai kartu profil di atas, bukan baris daftar.
  const grup = (g: GrupPengaturan) => bagian.filter((b) => b.grup === g && b.href !== "/pengaturan/akun");

  const kartuAkun = (
    <Link
      href="/pengaturan/akun"
      className="flex items-center gap-4 rounded-card bg-surface p-5 transition-colors duration-200 ease-oneui hover:bg-surface-muted"
    >
      <span
        aria-hidden
        className="flex size-14 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-xl font-semibold text-primary"
      >
        {admin.nama.trim().charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-semibold">{admin.nama}</span>
        <span className="block truncate text-sm text-muted">{ringkasPeran(admin.penugasan)}</span>
        <span className="block text-sm text-primary">Akun saya, kata sandi & keamanan</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
    </Link>
  );

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
      <div className="flex flex-col gap-4 lg:gap-5">
        {kartuAkun}
        <Grup judul={JUDUL_GRUP.akun} bagian={grup("akun")} />
        <div className="hidden lg:block">
          <Grup judul={JUDUL_GRUP.bantuan} bagian={grup("bantuan")} />
        </div>
      </div>
      <div className="flex flex-col gap-4 lg:gap-5">
        <Grup judul={JUDUL_GRUP.desa} bagian={grup("desa")} />
        <Grup judul={JUDUL_GRUP.sistem} bagian={grup("sistem")} />
        <div className="lg:hidden">
          <Grup judul={JUDUL_GRUP.bantuan} bagian={grup("bantuan")} />
        </div>
      </div>
    </div>
  );
}

function Grup({ judul, bagian }: { judul: string; bagian: BagianPengaturan[] }) {
  if (bagian.length === 0) return null;
  return (
    <nav aria-label={judul} className="overflow-hidden rounded-card bg-surface">
      <h2 className="px-5 pt-4 pb-1.5 text-sm font-semibold text-muted">{judul}</h2>
      <ul>
        {bagian.map((b) => {
          const Icon = b.icon;
          const isi = (
            <>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-primary">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{b.judul}</span>
                <span className="block truncate text-sm text-muted">{b.keterangan}</span>
              </span>
              {b.segera ? <Badge>Segera</Badge> : <ChevronRight className="size-5 text-muted" aria-hidden />}
            </>
          );
          return (
            <li key={b.href} className="border-t border-border">
              {b.segera ? (
                <span aria-disabled="true" className="flex items-center gap-4 px-5 py-3.5 opacity-60">
                  {isi}
                </span>
              ) : (
                <Link
                  href={b.href}
                  className="flex items-center gap-4 px-5 py-3.5 transition-colors duration-200 ease-oneui hover:bg-surface-muted"
                >
                  {isi}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
