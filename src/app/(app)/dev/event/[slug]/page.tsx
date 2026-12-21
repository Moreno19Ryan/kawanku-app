import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft, Download, ExternalLink, FileText, TriangleAlert } from "lucide-react";
import { PILIHAN_DESA, kelompokDesa } from "@/config/wilayah-bekasi-timur";
import { SaklarEvent } from "@/components/kuesioner/saklar-event";
import { TombolBatalBukanGanda } from "@/components/kuesioner/bukan-ganda";
import { GabungGanda, type ResponsGanda } from "@/components/kuesioner/gabung-ganda";
import { TombolHapusRespons } from "@/components/kuesioner/tombol-hapus-respons";
import { RekapUsiaNikah } from "@/components/pendataan/rekap-usia-nikah";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormOtomatis } from "@/components/ui/form-otomatis";
import { INPUT_CLASS } from "@/components/ui/input";
import { Memuat } from "@/components/ui/memuat";
import { wajibIzin } from "@/lib/auth/admin";
import { getRekapEvent, type BarisArsip, type BukanGanda } from "@/lib/kuesioner/dev";
import { cariGanda, caraGabung, gabungJawaban, idGanda, kunciBerbeda, kunciPasangan, type GugusGanda } from "@/lib/kuesioner/ganda";
import {
  KUNCI_FILTER,
  daftarTeksBebas,
  daftarTerlibat,
  hitungOpsi,
  hitungSkala,
  namaDesa,
  namaKelompok,
  rekapWilayah,
  terapkanFilter,
  type BarisRespons,
  type FilterRekap,
  type HitungOpsi,
  type HitungSkala,
} from "@/lib/kuesioner/rekap";
import { LANGKAH, SLUG_USIA_MANDIRI, semuaPertanyaan, type Jawaban, type Pertanyaan } from "@/lib/kuesioner/usia-mandiri";
import { JALUR_USIA_NIKAH, SLUG_USIA_NIKAH } from "@/lib/pendataan/usia-nikah";
import { alamatSitus } from "@/lib/situs";
import { rapikanNamaOrang } from "@/lib/teks/nama";
import { tanggalJam } from "@/lib/waktu";

export const metadata: Metadata = { title: "Rekap event" };

/** Halaman publik per event (untuk tautan & QR). */
const HALAMAN_PUBLIK: Record<string, string> = { [SLUG_USIA_MANDIRI]: "/kuesioner/generus", [SLUG_USIA_NIKAH]: JALUR_USIA_NIKAH };

/**
 * Rekap kuesioner event publik. Hanya pengembang (sistem.kelola, dan aal2
 * bila ber-MFA); batas sebenarnya RLS event_responses.
 */
export default function RekapEventPage({ params, searchParams }: PageProps<"/dev/event/[slug]">) {
  return (
    <>
      <Link
        href="/pengaturan/sistem"
        className="-ml-2 mt-6 inline-flex items-center gap-1 rounded-pill px-2 py-1 text-sm font-medium text-primary hover:bg-primary-soft lg:mt-8"
      >
        <ChevronLeft className="size-4" aria-hidden />
        Panel pengembang
      </Link>
      <Suspense fallback={<Memuat className="h-96" />}>
        <Isi params={params} cari={searchParams} />
      </Suspense>
    </>
  );
}

async function Isi({
  params,
  cari,
}: {
  params: Promise<{ slug: string }>;
  cari: Promise<Record<string, string | string[] | undefined>>;
}) {
  await wajibIzin("sistem.kelola");
  const [{ slug }, p] = await Promise.all([params, cari]);
  const rekap = await getRekapEvent(slug);
  if (!rekap) notFound();
  if ("galat" in rekap) {
    return (
      <>
        <PageHeader title="Rekap event" />
        <Card className="text-sm text-danger">{rekap.galat} Bila akun memakai verifikasi dua langkah, pastikan sudah memasukkan kode.</Card>
      </>
    );
  }

  // Pendataan (bukan kuesioner): rekap & laporannya sendiri.
  if (slug === SLUG_USIA_NIKAH) return <RekapUsiaNikah event={rekap.event} baris={rekap.baris} />;

  const { event, baris: semua, arsip, bukanGanda } = rekap;
  const filter: FilterRekap = Object.fromEntries(
    KUNCI_FILTER.map((k) => [k, typeof p[k] === "string" ? (p[k] as string).slice(0, 80) : ""]),
  );
  const baris = terapkanFilter(semua, filter);
  const gugus = cariGanda(semua, new Set(bukanGanda.map((t) => kunciPasangan(t.respons_a, t.respons_b))));
  const ganda = idGanda(gugus);
  const jalurPublik = HALAMAN_PUBLIK[slug];
  const adaFilter = KUNCI_FILTER.some((k) => filter[k]);

  return (
    <>
      <PageHeader
        title={event.title}
        description={`${semua.length} respons${adaFilter ? ` · ${baris.length} sesuai filter` : ""} · ${event.slug}`}
        actions={
          <>
            <a href={`/api/dev/event/${slug}/csv`} className={buttonClass("kedua")}>
              <Download className="size-4" aria-hidden />
              Export CSV
            </a>
            <a href={`/cetak/kuesioner/${slug}`} target="_blank" className={buttonClass("kedua")}>
              <FileText className="size-4" aria-hidden />
              Laporan PDF
            </a>
            {jalurPublik ? (
              <Link href={jalurPublik} target="_blank" className={buttonClass("netral")}>
                <ExternalLink className="size-4" aria-hidden />
                Halaman publik
              </Link>
            ) : null}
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
              {jalurPublik ? (
                <p className="mt-1 text-sm break-all text-muted">
                  Alamat untuk QR: <span className="font-mono text-fg">{`${alamatSitus()}${jalurPublik}`}</span>
                </p>
              ) : null}
              <p className="mt-1 text-sm text-muted">Batas kiriman: {event.max_responses.toLocaleString("id-ID")}</p>
            </div>
            <SaklarEvent slug={slug} terbuka={event.is_open} />
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Responden per desa & kelompok</h2>
          <p className="mt-1 mb-4 text-sm text-muted">Semua respons (tanpa filter). Kelompok bertanda 0 belum ada yang mengisi.</p>
          <TabelWilayah baris={semua} />
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold">Filter</h2>
          <FormOtomatis className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <PilihFilter nama="desa" label="Semua desa" nilai={filter.desa} opsi={PILIHAN_DESA} />
            <PilihFilter
              nama="kelompok"
              label="Semua kelompok"
              nilai={filter.kelompok}
              opsi={filter.desa ? kelompokDesa(filter.desa) : Array.from({ length: 7 }, (_, i) => `Kelompok ${i + 1}`)}
            />
            {(["usia", "jenis_kelamin", "kegiatan"] as const).map((k) => {
              const q = cariPertanyaan(k);
              return q && q.jenis === "pilihan" ? (
                <PilihFilter key={k} nama={k} label={`Semua ${q.label.toLowerCase()}`} nilai={filter[k]} opsi={q.opsi.map((o) => o.nilai)} />
              ) : null;
            })}
          </FormOtomatis>
          {adaFilter ? (
            <Link href={`/dev/event/${slug}`} className="mt-3 inline-block text-sm font-medium text-primary">
              Hapus filter
            </Link>
          ) : null}
        </Card>

        {gugus.length ? (
          <Card>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <TriangleAlert className="size-5 text-danger" aria-hidden />
              Kemungkinan orang yang sama ({gugus.length})
            </h2>
            <p className="mt-1 mb-4 text-sm text-muted">
              Dideteksi dari penanda identitas saja: nama (lengkap, pendek, panggilan, atau salah ketik), desa, kelompok, perangkat, dan nomor HP. Jawaban
              kuesioner tidak dipakai, karena jawaban yang kebetulan sama bukan bukti orang yang sama. Periksa dulu sebelum menggabungkan; tidak ada isian yang
              dihapus.
            </p>
            <DaftarGanda gugus={gugus} semua={semua} slug={slug} />
          </Card>
        ) : null}

        {bukanGanda.length ? <DaftarBukanGanda tanda={bukanGanda} semua={[...semua, ...arsip]} /> : null}

        {baris.length === 0 ? (
          <Card className="text-sm text-muted">Belum ada respons{adaFilter ? " yang sesuai filter" : ""}.</Card>
        ) : (
          <>
            {LANGKAH.map((l) => (
              <Card key={l.judul}>
                <h2 className="text-lg font-semibold">
                  {l.id}. {l.judul}
                </h2>
                <div className="mt-4 flex flex-col gap-6">
                  {l.pertanyaan.map((q) => (
                    <RekapPertanyaan key={q.jenis === "wilayah" ? "wilayah" : q.key} q={q} baris={baris} />
                  ))}
                </div>
              </Card>
            ))}

            <Card>
              <h2 className="text-lg font-semibold">Bersedia terlibat</h2>
              <TabelTerlibat baris={baris} />
            </Card>

            <Card>
              <h2 className="text-lg font-semibold">Jawaban teks bebas</h2>
              <TeksBebas baris={baris} />
            </Card>

            <Card>
              <h2 className="text-lg font-semibold">Daftar responden</h2>
              <p className="mt-1 mb-4 text-sm text-muted">
                Ketuk nama untuk melihat jawaban lengkap dan tombol hapus (dua kali konfirmasi). Tanda <TriangleAlert className="inline size-4 text-danger" aria-label="ganda" /> =
                kemungkinan diisi orang yang sama (lihat bagian Kemungkinan orang yang sama).
              </p>
              <DaftarResponden baris={baris} arsip={arsip} ganda={ganda} slug={slug} />
            </Card>
          </>
        )}
      </div>
    </>
  );
}

function cariPertanyaan(key: string) {
  return semuaPertanyaan().find((q) => q.key === key);
}

function PilihFilter({ nama, label, nilai, opsi }: { nama: string; label: string; nilai?: string; opsi: string[] }) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <select name={nama} defaultValue={nilai ?? ""} className={`${INPUT_CLASS} w-full`}>
        <option value="">{label}</option>
        {opsi.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function TabelWilayah({ baris }: { baris: BarisRespons[] }) {
  const data = rekapWilayah(baris);
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data.map((d) => (
        <div key={d.desa} className="rounded-control bg-surface-muted p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">{d.desa}</span>
            <span className="text-sm font-semibold">{d.total}</span>
          </div>
          {d.kelompok.length ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {d.kelompok.map((k) => (
                <li key={k.nama}>
                  <Badge nada={k.jumlah ? "utama" : "bahaya"}>
                    {k.nama.replace("Kelompok ", "K")}: {k.jumlah}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function RekapPertanyaan({ q, baris }: { q: Pertanyaan; baris: BarisRespons[] }) {
  if (q.jenis === "wilayah" || q.jenis === "teks") return null;
  const judul = (
    <h3 className="font-medium">
      <span className="text-muted">{q.no}.</span> {q.label}
    </h3>
  );
  if (q.jenis === "pilihan" || q.jenis === "banyak") {
    const data = hitungOpsi(baris, q.key, q.opsi.map((o) => o.nilai));
    return (
      <div>
        {judul}
        {q.jenis === "banyak" ? <p className="text-xs text-muted">Pilihan ganda: persen dari jumlah responden.</p> : null}
        <Batang data={data} />
      </div>
    );
  }
  if (q.jenis === "skala") {
    return (
      <div>
        {judul}
        <Skala hasil={hitungSkala(baris.map((b) => b.answers[q.key]))} kiri={q.kiri} kanan={q.kanan} />
      </div>
    );
  }
  return (
    <div>
      {judul}
      <div className="mt-2 flex flex-col gap-4">
        {q.baris.map((r) => (
          <div key={r.nilai}>
            <p className="text-sm">{r.label}</p>
            <Skala
              hasil={hitungSkala(baris.map((b) => (b.answers[q.key] as Record<string, unknown> | undefined)?.[r.nilai]))}
              kiri="Sangat kurang"
              kanan="Sangat baik"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function Batang({ data }: { data: HitungOpsi[] }) {
  const max = Math.max(1, ...data.map((d) => d.jumlah));
  return (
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
  );
}

function Skala({ hasil, kiri, kanan }: { hasil: HitungSkala; kiri: string; kanan: string }) {
  const max = Math.max(1, ...hasil.sebaran);
  return (
    <div className="mt-2">
      <p className="text-sm">
        Rata-rata <span className="text-lg font-semibold">{hasil.rata ?? "-"}</span>
        <span className="text-muted"> / 5 · {hasil.n} jawaban</span>
      </p>
      <div className="mt-2 grid grid-cols-5 items-end gap-2">
        {hasil.sebaran.map((n, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <span className="text-xs tabular-nums text-muted">{n}</span>
            <span className="flex h-16 w-full items-end overflow-hidden rounded-control bg-surface-muted">
              <span className="block w-full rounded-control bg-primary" style={{ height: `${(n / max) * 100}%` }} />
            </span>
            <span className="text-sm font-medium">{i + 1}</span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{kiri}</span>
        <span>{kanan}</span>
      </div>
    </div>
  );
}

function TabelTerlibat({ baris }: { baris: BarisRespons[] }) {
  const data = daftarTerlibat(baris);
  if (!data.length) return <p className="mt-2 text-sm text-muted">Belum ada.</p>;
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <thead className="text-muted">
          <tr>
            <th className="py-2 pr-3 font-medium">Nama</th>
            <th className="py-2 pr-3 font-medium">Desa</th>
            <th className="py-2 pr-3 font-medium">Kelompok</th>
            <th className="py-2 pr-3 font-medium">Minat</th>
            <th className="py-2 font-medium">WhatsApp</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.id} className="border-t border-border">
              <td className="py-2 pr-3">{d.nama}</td>
              <td className="py-2 pr-3">{d.desa}</td>
              <td className="py-2 pr-3">{d.kelompok}</td>
              <td className="py-2 pr-3">{d.minat}</td>
              <td className="py-2">
                {d.whatsapp ? (
                  <a href={`https://wa.me/${d.whatsapp}`} target="_blank" rel="noreferrer" className="font-mono text-primary">
                    {d.whatsapp}
                  </a>
                ) : (
                  <span className="text-muted">-</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TeksBebas({ baris }: { baris: BarisRespons[] }) {
  const data = daftarTeksBebas(baris);
  return (
    <div className="mt-3 flex flex-col gap-5">
      {data.map((s) => (
        <div key={s.key}>
          <h3 className="font-medium">
            {s.label} <span className="text-sm font-normal text-muted">({s.isi.length})</span>
          </h3>
          {s.isi.length ? (
            <ul className="mt-2 flex flex-col gap-2">
              {s.isi.map((x) => (
                <li key={x.id} className="rounded-control bg-surface-muted p-3 text-sm">
                  <p className="whitespace-pre-wrap">{x.teks}</p>
                  <p className="mt-1 text-xs text-muted">{x.nama}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted">Belum ada.</p>
          )}
        </div>
      ))}
    </div>
  );
}

function tampil(v: unknown): string {
  if (Array.isArray(v)) return v.join(", ");
  if (v && typeof v === "object") return Object.entries(v).map(([k, n]) => `${k}: ${n}`).join(", ");
  return v == null || v === "" ? "-" : String(v);
}

/** Label pertanyaan untuk tampilan perbedaan jawaban. */
function labelJawaban(): Record<string, string> {
  const label: Record<string, string> = { desa: "Desa", desa_lainnya: "Desa (lainnya)", kelompok: "Kelompok", whatsapp: "WhatsApp" };
  for (const q of semuaPertanyaan()) {
    label[q.key] = q.label;
    if (q.jenis === "banyak") label[`${q.key}_lainnya`] = `${q.label} (lainnya)`;
  }
  return label;
}

function DaftarGanda({ gugus, semua, slug }: { gugus: GugusGanda[]; semua: BarisRespons[]; slug: string }) {
  const peta = new Map(semua.map((b) => [b.id, b]));
  const label = labelJawaban();
  const ringkas = (b: BarisRespons): ResponsGanda => ({ id: b.id, nama: rapikanNamaOrang(b.answers.nama) || "-", waktu: tanggalJam(b.created_at), answers: b.answers });
  return (
    <div className="flex flex-col gap-4">
      {gugus.map((g) => {
        // Satu pasangan per gugus (skor tertinggi); sisanya muncul lagi setelah digabung.
        const p = g.pasangan[0];
        const [x, y] = [peta.get(p.a)!, peta.get(p.b)!];
        const [lama, baru] = x.created_at <= y.created_at ? [x, y] : [y, x];
        return (
          <div key={g.ids.join()}>
            <p className="mb-2 text-sm font-medium">
              {namaDesa(baru.answers)} · {namaKelompok(baru.answers)}
              {g.ids.length > 2 ? <span className="text-muted"> · {g.ids.length} isian saling mirip</span> : null}
            </p>
            <GabungGanda
              slug={slug}
              baru={ringkas(baru)}
              lama={ringkas(lama)}
              berbeda={kunciBerbeda(lama.answers, baru.answers).map((k) => ({ kunci: k, cara: caraGabung(k, baru.answers, lama.answers) }))}
              gabungan={gabungJawaban([lama.answers, baru.answers])}
              label={label}
              alasan={p.alasan}
              tingkat={p.tingkat}
            />
          </div>
        );
      })}
    </div>
  );
}

function DaftarBukanGanda({ tanda, semua }: { tanda: BukanGanda[]; semua: BarisRespons[] }) {
  const peta = new Map(semua.map((b) => [b.id, b]));
  const sebut = (id: string) => {
    const b = peta.get(id);
    return b ? `${rapikanNamaOrang(b.answers.nama) || "-"} (${tanggalJam(b.created_at)})` : "-";
  };
  return (
    <Card>
      <details>
        <summary className="cursor-pointer text-lg font-semibold">Sudah diperiksa: bukan orang yang sama ({tanda.length})</summary>
        <p className="mt-1 mb-3 text-sm text-muted">
          Pasangan ini dihitung sebagai dua orang berbeda dan tidak ditampilkan di Kemungkinan orang yang sama. Batalkan tanda bila ternyata keliru.
        </p>
        <ul className="flex flex-col gap-2">
          {tanda.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 rounded-control bg-surface-muted p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="break-words">
                  {sebut(t.respons_a)} <span className="text-muted">dan</span> {sebut(t.respons_b)}
                </p>
                <p className="text-xs text-muted">Ditandai {tanggalJam(t.created_at)}</p>
              </div>
              <TombolBatalBukanGanda id={t.id} />
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

function RincianJawaban({ answers }: { answers: Jawaban }) {
  return (
    <dl className="grid gap-x-4 gap-y-1.5 rounded-control bg-surface-muted p-3 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      {semuaPertanyaan().map((q) => (
        <div key={q.key} className="contents">
          <dt className="text-muted">{q.label}</dt>
          <dd>
            {tampil(answers[q.key])}
            {q.jenis === "banyak" && answers[`${q.key}_lainnya`] ? ` (lainnya: ${tampil(answers[`${q.key}_lainnya`])})` : ""}
          </dd>
        </div>
      ))}
      <dt className="text-muted">WhatsApp</dt>
      <dd>{tampil(answers.whatsapp)}</dd>
    </dl>
  );
}

function DaftarResponden({ baris, arsip, ganda, slug }: { baris: BarisRespons[]; arsip: BarisArsip[]; ganda: Set<string>; slug: string }) {
  const terbaru = [...baris].reverse();
  const arsipDari = new Map<string, BarisArsip[]>();
  for (const a of arsip) arsipDari.set(a.digabung_ke, [...(arsipDari.get(a.digabung_ke) ?? []), a]);
  return (
    <ul className="flex flex-col divide-y divide-border">
      {terbaru.map((b) => (
        <li key={b.id}>
          <details className="group py-2">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-1">
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-medium">
                  {ganda.has(b.id) ? <TriangleAlert className="size-4 shrink-0 text-danger" aria-label="Kemungkinan orang yang sama" /> : null}
                  <span className="truncate">{rapikanNamaOrang(b.answers.nama) || "-"}</span>
                </span>
                <span className="block text-sm text-muted">
                  {namaDesa(b.answers)} · {namaKelompok(b.answers)}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted">{tanggalJam(b.created_at)}</span>
            </summary>
            <div className="mt-2">
              <RincianJawaban answers={b.answers} />
            </div>
            {b.answers_asli ? (
              <details className="mt-2 rounded-control ring-1 ring-border">
                <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
                  Gabungan dari {1 + (arsipDari.get(b.id)?.length ?? 0)} isian · lihat isian asli
                </summary>
                <div className="flex flex-col gap-3 px-3 pb-3">
                  {[{ id: b.id, answers: b.answers_asli, created_at: b.created_at }, ...(arsipDari.get(b.id) ?? [])]
                    .sort((x, y) => y.created_at.localeCompare(x.created_at))
                    .map((x) => (
                      <div key={x.id}>
                        <p className="mb-1 text-xs text-muted">
                          {rapikanNamaOrang(x.answers.nama) || "-"} · dikirim {tanggalJam(x.created_at)}
                        </p>
                        <RincianJawaban answers={x.answers} />
                      </div>
                    ))}
                </div>
              </details>
            ) : null}
            <div className="mt-2 flex">
              <TombolHapusRespons id={b.id} slug={slug} nama={String(b.answers.nama ?? "responden ini")} jumlahArsip={arsipDari.get(b.id)?.length ?? 0} />
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
