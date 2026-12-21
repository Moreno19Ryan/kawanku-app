import Link from "next/link";
import { Download, ExternalLink, FileText, Lock, TriangleAlert } from "lucide-react";
import { SaklarEvent } from "@/components/kuesioner/saklar-event";
import { TombolHapusRespons } from "@/components/kuesioner/tombol-hapus-respons";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { EventDev } from "@/lib/kuesioner/dev";
import type { BarisRespons } from "@/lib/kuesioner/rekap";
import { desaDari, gugusGanda, kelompokDari, ringkasan, type Hitung } from "@/lib/pendataan/rekap";
import { JALUR_USIA_NIKAH, KOLOM, hariIniWib, nilaiKolom } from "@/lib/pendataan/usia-nikah";
import { alamatSitus } from "@/lib/situs";
import { rapikanNamaOrang } from "@/lib/teks/nama";
import { tanggalJam } from "@/lib/waktu";

/**
 * Halaman pengembang untuk Pendataan Usia Nikah (cabang khusus di
 * /dev/event/[slug]). Data rahasia: hanya sistem.kelola (RLS), diserahkan
 * ke Tim PNKB lewat CSV atau laporan lengkap.
 */
export function RekapUsiaNikah({ event, baris }: { event: EventDev; baris: BarisRespons[] }) {
  const pada = hariIniWib();
  const r = ringkasan(baris, pada);
  const gugus = gugusGanda(baris);
  const ganda = new Set(gugus.flat());
  const peta = new Map(baris.map((b) => [b.id, b]));
  const slug = event.slug;

  return (
    <>
      <PageHeader
        title={event.title}
        description={`${baris.length} data · ${slug}`}
        actions={
          <>
            <a href={`/api/dev/event/${slug}/csv`} className={buttonClass("kedua")}>
              <Download className="size-4" aria-hidden />
              Export CSV
            </a>
            <a href="/cetak/pendataan/usia-nikah?format=ringkas" target="_blank" className={buttonClass("kedua")}>
              <FileText className="size-4" aria-hidden />
              Laporan ringkas
            </a>
            <a href="/cetak/pendataan/usia-nikah?format=lengkap" target="_blank" className={buttonClass("kedua")}>
              <Lock className="size-4" aria-hidden />
              Laporan lengkap
            </a>
            <Link href={JALUR_USIA_NIKAH} target="_blank" className={buttonClass("netral")}>
              <ExternalLink className="size-4" aria-hidden />
              Halaman publik
            </Link>
          </>
        }
      />

      <div className="flex flex-col gap-4 sm:gap-6">
        <Card>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                Status <Badge nada={event.is_open ? "sukses" : "netral"}>{event.is_open ? "Terbuka" : "Ditutup"}</Badge>
              </h2>
              <p className="mt-1 text-sm break-all text-muted">
                Alamat untuk dibagikan: <span className="font-mono text-fg">{`${alamatSitus()}${JALUR_USIA_NIKAH}`}</span>
              </p>
              <p className="mt-1 text-sm text-muted">Batas kiriman: {event.max_responses.toLocaleString("id-ID")}</p>
            </div>
            <SaklarEvent slug={slug} terbuka={event.is_open} />
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Per desa & kelompok</h2>
          <p className="mt-1 mb-4 text-sm text-muted">L = laki-laki, P = perempuan. Kelompok bertanda merah belum ada datanya.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {r.wilayah.map((d) => (
              <div key={d.desa} className="rounded-control bg-surface-muted p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{d.desa}</span>
                  <span className="text-sm font-semibold tabular-nums">
                    {d.L + d.P} <span className="font-normal text-muted">(L {d.L} · P {d.P})</span>
                  </span>
                </div>
                {d.kelompok.length ? (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {d.kelompok.map((k) => (
                      <li key={k.nama}>
                        <Badge nada={k.L + k.P ? "utama" : "bahaya"}>
                          {k.nama.replace("Kelompok ", "K")}: {k.L + k.P}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </div>
        </Card>

        {baris.length ? (
          <Card>
            <h2 className="text-lg font-semibold">Ringkasan</h2>
            <p className="mt-1 text-sm text-muted">Rata-rata usia {r.usiaRata ?? "-"} tahun.</p>
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <Batang judul="Jenis kelamin" data={r.gender} />
              <Batang judul="Kelompok usia" data={r.usia} />
              <Batang judul="Pendidikan terakhir" data={r.pendidikan} />
              <Batang judul="Status" data={r.status} />
              <Batang judul="Dapukan" data={r.dapukan} />
            </div>
          </Card>
        ) : null}

        {gugus.length ? (
          <Card>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <TriangleAlert className="size-5 text-danger" aria-hidden />
              Kemungkinan data ganda ({gugus.length})
            </h2>
            <p className="mt-1 mb-3 text-sm text-muted">
              Nama dan tanggal lahir sama. Biasanya terisi dua kali (sendiri dan oleh pengurus). Periksa, lalu hapus salah satunya di daftar di bawah bila
              memang sama.
            </p>
            <ul className="flex flex-col gap-2 text-sm">
              {gugus.map((ids) => (
                <li key={ids.join()} className="rounded-control bg-surface-muted p-3">
                  {ids.map((id) => {
                    const b = peta.get(id)!;
                    return (
                      <p key={id}>
                        {rapikanNamaOrang(b.answers.nama) || "-"} · {desaDari(b.answers)} · {kelompokDari(b.answers)} ·{" "}
                        <span className="text-muted">
                          {String(b.answers.diisi_oleh ?? "-")}, {tanggalJam(b.created_at)}
                        </span>
                      </p>
                    );
                  })}
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        <Card>
          <h2 className="text-lg font-semibold">Daftar data</h2>
          {baris.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Belum ada data.</p>
          ) : (
            <ul className="mt-3 flex flex-col divide-y divide-border">
              {[...baris].reverse().map((b) => (
                <li key={b.id}>
                  <details className="py-2">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-1">
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-medium">
                          {ganda.has(b.id) ? <TriangleAlert className="size-4 shrink-0 text-danger" aria-label="Kemungkinan data ganda" /> : null}
                          <span className="truncate">{rapikanNamaOrang(b.answers.nama) || "-"}</span>
                        </span>
                        <span className="block text-sm text-muted">
                          {desaDari(b.answers)} · {kelompokDari(b.answers)} · {String(b.answers.jenis_kelamin ?? "-")}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">{tanggalJam(b.created_at)}</span>
                    </summary>
                    <dl className="mt-2 grid gap-x-4 gap-y-1.5 rounded-control bg-surface-muted p-3 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
                      {KOLOM.map((k) => (
                        <div key={k.key} className="contents">
                          <dt className="text-muted">{k.label}</dt>
                          <dd className="break-words">{nilaiKolom(b.answers, k.key, pada) || "-"}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="mt-2 flex">
                      <TombolHapusRespons id={b.id} slug={slug} nama={String(b.answers.nama ?? "data ini")} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function Batang({ judul, data }: { judul: string; data: Hitung[] }) {
  const max = Math.max(1, ...data.map((d) => d.jumlah));
  return (
    <div>
      <h3 className="font-medium">{judul}</h3>
      <ul className="mt-2 flex flex-col gap-1.5">
        {data.map((d) => (
          <li key={d.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-sm">
            <span className="truncate" title={d.label}>
              {d.label}
            </span>
            <span className="text-right font-medium tabular-nums">
              {d.jumlah} <span className="text-muted">({d.persen}%)</span>
            </span>
            <span className="col-span-2 h-2 overflow-hidden rounded-pill bg-surface-muted">
              <span className="block h-full rounded-pill bg-primary" style={{ width: `${(d.jumlah / max) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
