import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { FormJamaah, type NilaiJamaah } from "@/components/jamaah/form-jamaah";
import { JamaahBelumMenyala } from "@/components/jamaah/belum-menyala";
import { Card } from "@/components/ui/card";
import { Memuat } from "@/components/ui/memuat";
import { ubahJamaah } from "@/lib/jamaah/actions";
import { getAksesJamaah, getAturanKategori } from "@/lib/jamaah/akses";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Ubah data jamaah",
};

/** Ubah profil jamaah: formulir per bagian + bilah simpan (docs/pedoman-desain.md, A3). */
export default function UbahJamaahPage({ params }: PageProps<"/jamaah/[id]/ubah">) {
  return (
    <Suspense fallback={<Memuat className="mt-10 h-96" />}>
      <Ubah params={params} />
    </Suspense>
  );
}

async function Ubah({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, akses, aturan] = await Promise.all([params, getAksesJamaah(), getAturanKategori()]);
  if (!akses || akses.kelompokLihat.length === 0) return <JamaahBelumMenyala />;

  const supabase = await createClient();
  const { data: j } = /^[0-9a-f-]{36}$/i.test(id)
    ? await supabase
        .from("jamaah")
        .select(
          "id, nama_lengkap, nama_panggilan, jenis_kelamin, tanggal_lahir, tahun_lahir, status_pernikahan, status_sekolah, kelas, kelompok_id, tempat_lahir, pendidikan_terakhir, kegiatan, muballigh, jenis_muballigh, paket_caberawit",
        )
        .eq("id", id)
        .maybeSingle<NilaiJamaah & { id: string }>()
    : { data: null };

  const bolehUbah = Boolean(j && akses.kelompokUbah.some((k) => k.id === j.kelompok_id));
  if (!j || !bolehUbah) {
    return (
      <Card className="mt-10 text-sm text-muted">
        Mohon maaf, data ini tidak ditemukan atau tidak bisa diubah dengan akun ini.{" "}
        <Link href={j ? `/jamaah/${j.id}` : "/jamaah"} className="font-medium text-primary">
          Kembali
        </Link>
      </Card>
    );
  }

  return (
    <>
      <Link
        href={`/jamaah/${j.id}`}
        className="-ml-2 mt-6 inline-flex items-center gap-1 rounded-pill px-2 py-1 text-sm font-medium text-primary hover:bg-primary-soft lg:mt-8"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {j.nama_lengkap}
      </Link>
      <h1 className="mt-3 mb-6 text-3xl font-semibold tracking-tight">Ubah data</h1>
      <FormJamaah
        aksi={ubahJamaah.bind(null, j.id)}
        nilai={j}
        kelompok={akses.kelompokUbah}
        aturan={aturan}
        labelKirim="Simpan"
        batal={`/jamaah/${j.id}`}
      />
    </>
  );
}
