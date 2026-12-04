import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { KartuKehadiran } from "@/components/generus/kartu-kehadiran";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { wajibGenerus } from "@/lib/generus/akun";
import { getKehadiranSaya } from "@/lib/generus/data";
import { bulanWib, labelKehadiran, ringkasKehadiran, type CatatanKehadiran } from "@/lib/generus/kehadiran";
import { jamDetik, tanggalJam } from "@/lib/waktu";
import { Memuat } from "@/components/ui/memuat";

export const metadata: Metadata = {
  title: "Kehadiran",
};

const judulBulan = (bulan: string) =>
  new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${bulan}-01T00:00:00Z`),
  );

export default function KehadiranPage() {
  return (
    <Suspense fallback={<Memuat className="mt-8 h-96" />}>
      <Kehadiran />
    </Suspense>
  );
}

async function Kehadiran() {
  await wajibGenerus();
  const catatan = await getKehadiranSaya(240);
  const ringkasan = ringkasKehadiran(catatan);
  const perBulan = new Map<string, CatatanKehadiran[]>();
  for (const c of catatan) {
    const b = bulanWib(c.mulai);
    perBulan.set(b, [...(perBulan.get(b) ?? []), c]);
  }

  const bulanan = [...perBulan.entries()].map(([bulan, isi]) => {
    const hadir = isi.filter((c) => c.status === "hadir").length;
    const dinilai = isi.filter((c) => c.status !== "berjalan").length;
    return { bulan, isi, hadir, dinilai, persen: dinilai ? Math.round((hadir / dinilai) * 100) : null };
  });
  const dinilaiTotal = bulanan.reduce((n, b) => n + b.dinilai, 0);
  const rataRata = dinilaiTotal ? Math.round((bulanan.reduce((n, b) => n + b.hadir, 0) / dinilaiTotal) * 100) : null;

  return (
    <div className="flex flex-col gap-4 pt-6 lg:pt-8">
      <header>
        <h1 className="text-[2.125rem] leading-tight font-semibold tracking-tight lg:text-4xl">Kehadiran</h1>
        <p className="mt-1.5 text-[0.95rem] text-muted">
          {rataRata !== null ? `Rata-rata ${rataRata}% · ${bulanan.length} bulan · ` : ""}hanya kamu yang melihat catatan ini.
        </p>
      </header>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          <KartuKehadiran ringkasan={ringkasan} />
          <p className="px-1 text-sm text-muted">
            Total {ringkasan.totalHadir} kali hadir{ringkasan.rentetan > 0 ? ` · ${ringkasan.rentetan}× beruntun saat ini` : ""}.
          </p>
          {bulanan.length > 1 && (
            <Card className="hidden lg:block">
              <h2 className="font-semibold">Per bulan</h2>
              <ul className="mt-3 flex flex-col gap-2.5 text-sm">
                {bulanan.map((b) => (
                  <li key={b.bulan} className="flex items-center gap-3">
                    <span className="w-24 shrink-0 text-muted capitalize">{judulBulan(b.bulan).split(" ")[0]}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-pill bg-surface-muted" aria-hidden>
                      <span className="block h-full rounded-pill bg-primary" style={{ width: `${b.persen ?? 0}%` }} />
                    </span>
                    <span className="w-10 text-right tabular-nums">{b.persen === null ? "–" : `${b.persen}%`}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-4">
          {catatan.length === 0 ? (
            <Card className="text-center text-sm text-muted">Belum ada catatan kehadiran.</Card>
          ) : (
            bulanan.map(({ bulan, isi, hadir, dinilai }) => (
              <section key={bulan} className="overflow-hidden rounded-card bg-surface">
                <h2 className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
                  <span className="font-semibold capitalize">
                    {judulBulan(bulan)} · {hadir}/{dinilai} hadir
                  </span>
                  <Link href={`/saya/rapor?bulan=${bulan}`} className="text-sm font-semibold text-primary">
                    Rapor
                  </Link>
                </h2>
                <ul>
                  {isi.map((c) => {
                    const l = labelKehadiran(c);
                    return (
                      <li key={c.sesi_id} className="flex items-center gap-3 border-t border-border px-5 py-3">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{c.nama}</span>
                          <span className="block text-sm text-muted tabular-nums">
                            {tanggalJam(c.mulai)}
                            {c.status === "hadir" && c.dicatat_at && c.jalur !== "manual"
                              ? ` · tercatat ${jamDetik(c.dicatat_at)} WIB`
                              : ""}
                          </span>
                        </span>
                        <Badge nada={l.nada}>{l.label}</Badge>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
