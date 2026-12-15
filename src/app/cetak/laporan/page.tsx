import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Sparkles } from "lucide-react";
import { CatatanAsisten } from "@/components/asisten/catatan-asisten";
import { KopDokumen } from "@/components/dokumen/kop-dokumen";
import { TombolUnduhPdf } from "@/components/dokumen/tombol-unduh-pdf";
import { Batang, LATAR_NADA, LegendaKehadiran, nadaPersen, Ubin } from "@/components/dokumen/warna";
import { bulanWib, daftarBulan, namaBulan } from "@/lib/absensi/laporan-hitung";
import { bacaParamLaporan, getLaporan } from "@/lib/absensi/laporan";
import { getSapaanTerakhir } from "@/lib/absensi/sapaan";
import { catatanKehadiran } from "@/lib/asisten/analitik";
import { getAksesKegiatan } from "@/lib/kegiatan/akses";
import { getRekapPengajar } from "@/lib/kegiatan/rekap-pengajar";
import { tanggalJam } from "@/lib/waktu";

/** Judul halaman = nama berkas PDF yang diunduh. */
export async function generateMetadata({ searchParams }: PageProps<"/cetak/laporan">): Promise<Metadata> {
  await connection();
  const q = await searchParams;
  const bulan = typeof q.bulan === "string" && daftarBulan(12).includes(q.bulan) ? q.bulan : bulanWib(new Date().toISOString());
  const judul = `Laporan Bulanan ${namaBulan(bulan)}`;
  return { title: { absolute: q.peserta === "generus" ? `${judul} (Generus)` : judul }, robots: { index: false } };
}

/** Laporan bulanan kehadiran & kegiatan (A4 tegak, di luar layout admin). */
export default function CetakLaporanPage({ searchParams }: PageProps<"/cetak/laporan">) {
  return (
    <div className="min-h-dvh bg-paper px-gutter py-8 text-paper-fg print:p-0">
      <Suspense fallback={<p className="text-sm">Menyiapkan laporan…</p>}>
        <Lembar cari={searchParams} />
      </Suspense>
    </div>
  );
}

const persen = (n: number | null) => (n === null ? "–" : `${n}%`);

/** Persen kehadiran dalam pil berwarna (hijau baik … merah perlu tindakan). */
function Persen({ p }: { p: number | null }) {
  if (p === null) return <span className="text-paper-muted">–</span>;
  return <span className={`rounded-full px-1.5 py-px font-semibold tabular-nums ${LATAR_NADA[nadaPersen(p)]}`}>{p}%</span>;
}

function daftarNama(nama: string[], maks = 12): string {
  if (nama.length <= maks) return nama.join(", ");
  return `${nama.slice(0, maks).join(", ")}, dan ${nama.length - maks} lainnya`;
}

async function Lembar({ cari }: { cari: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const q = await cari;
  const pilihan = daftarBulan(12);
  const bulan = typeof q.bulan === "string" && pilihan.includes(q.bulan) ? q.bulan : bulanWib(new Date().toISOString());
  const hasil = await getLaporan(bacaParamLaporan(q), { bulan });
  if (!hasil) return <p className="text-sm">Mohon maaf, akun ini belum memiliki izin melihat laporan kehadiran.</p>;
  const { laporan: l, namaWilayah, param } = hasil;

  const perlu = l.jamaah.filter((b) => b.status === "perlu_disapa");
  const rajin = l.jamaah.filter((b) => b.status === "rajin");
  const [sapaan, kegiatan] = await Promise.all([getSapaanTerakhir(perlu.map((b) => b.id)), getAksesKegiatan()]);
  const pengajar = kegiatan?.kelompokLihat.length
    ? await getRekapPengajar(bulan, new Map(kegiatan.kelompokFitur.map((k) => [k.id, k.nama])))
    : [];
  const peserta = param.peserta === "generus" ? "generus" : "jamaah";

  return (
    <div className="mx-auto flex max-w-[190mm] flex-col gap-6 print:max-w-none">
      <style>{`@page { size: A4 portrait; margin: 12mm; }`}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-paper-muted">
          Pratinjau dokumen. Unduh PDF untuk menyimpan atau membagikan berkasnya.
        </p>
        <TombolUnduhPdf />
      </div>

      <article className="flex flex-col gap-5 bg-paper text-[10pt] text-paper-fg">
        <KopDokumen
          judul="Laporan Bulanan Kehadiran & Kegiatan"
          keterangan={`${namaWilayah} · ${namaBulan(bulan)}${param.peserta === "generus" ? " · generus" : ""}`}
        />

        <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
          <Ubin label="Rata-rata kehadiran" nilai={persen(l.ringkas.persen)} nada={nadaPersen(l.ringkas.persen)} />
          <Ubin label="Pertemuan" nilai={l.ringkas.pertemuan} nada="cukup" />
          <Ubin label={`Rajin (${peserta})`} nilai={l.ringkas.rajin} nada={l.ringkas.rajin ? "baik" : "netral"} ket="hadir ≥ 85%" />
          <Ubin label="Perlu disapa" nilai={l.ringkas.perluDisapa} nada={l.ringkas.perluDisapa ? "bahaya" : "baik"} ket="3 pertemuan tidak hadir" />
        </section>
        <LegendaKehadiran />

        {l.sorotan.length > 0 && (
          <section className="rounded-[2mm] bg-paper-aksen-soft px-4 py-3 break-inside-avoid">
            <p className="mb-1.5 flex items-center gap-1.5 text-[9pt] font-semibold text-paper-aksen">
              <Sparkles className="size-3.5" aria-hidden />
              Sorotan
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[9pt] leading-snug">
              {l.sorotan.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
        )}

        <CatatanAsisten
          temuan={catatanKehadiran(l)}
          pengantar={`Dihitung otomatis dari data kehadiran ${l.bulan.length} bulan (${namaBulan(l.bulan[0])} – ${namaBulan(l.bulan.at(-1)!)}), tanpa menyebut nama. Ini bahan pertimbangan untuk musyawarah, keputusan tetap di tangan pengurus.`}
        />

        <section className="break-inside-avoid">
          <h2 className="mb-1.5 break-after-avoid border-l-[1.5mm] border-paper-aksen pl-2 text-[11pt] font-semibold text-paper-aksen">Kehadiran per kegiatan</h2>
          {l.perKegiatan.length === 0 ? (
            <p className="text-paper-muted">Belum ada pertemuan berabsensi di bulan ini.</p>
          ) : (
            <table className="w-full border-collapse text-[9pt]">
              <thead>
                <tr className="border-y-2 border-paper-aksen text-left text-paper-aksen">
                  <th className="py-1.5 pr-2">Kegiatan</th>
                  <th className="py-1.5 pr-2 text-right">Pertemuan</th>
                  <th className="w-[40mm] py-1.5 pr-2" aria-label="Grafik" />
                  <th className="py-1.5 text-right">Kehadiran</th>
                </tr>
              </thead>
              <tbody>
                {l.perKegiatan.map((k) => (
                  <tr key={k.nama} className="border-b border-paper-muted/25">
                    <td className="py-1 pr-2">{k.nama}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">{k.pertemuan}</td>
                    <td className="py-1 pr-2"><Batang persen={k.persen ?? 0} nada={nadaPersen(k.persen)} /></td>
                    <td className="py-1 text-right"><Persen p={k.persen} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {l.seri.length > 1 && (
          <section className="break-inside-avoid">
            <h2 className="mb-1.5 break-after-avoid border-l-[1.5mm] border-paper-aksen pl-2 text-[11pt] font-semibold text-paper-aksen">Kehadiran per kelompok</h2>
            <table className="w-full border-collapse text-[9pt]">
              <tbody>
                {l.seri.map((s) => (
                  <tr key={s.id} className="border-b border-paper-muted/25">
                    <td className="py-1 pr-2">{s.nama}</td>
                    <td className="w-[60mm] py-1 pr-2"><Batang persen={s.persen ?? 0} nada={nadaPersen(s.persen)} /></td>
                    <td className="w-[16mm] py-1 text-right"><Persen p={s.persen} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {l.perKategori.length > 0 && (
          <section className="break-inside-avoid">
            <h2 className="mb-1.5 break-after-avoid border-l-[1.5mm] border-paper-aksen pl-2 text-[11pt] font-semibold text-paper-aksen">Kehadiran per kategori</h2>
            <table className="w-full border-collapse text-[9pt]">
              <tbody>
                {l.perKategori.map((k) => (
                  <tr key={k.nama} className="border-b border-paper-muted/25">
                    <td className="py-1 pr-2">{k.nama}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">{k.jumlah} orang</td>
                    <td className="py-1 text-right"><Persen p={k.persen} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {pengajar.length > 0 && (
          <section className="break-inside-avoid">
            <h2 className="mb-1.5 break-after-avoid border-l-[1.5mm] border-paper-aksen pl-2 text-[11pt] font-semibold text-paper-aksen">Pengajar bulan ini</h2>
            <table className="w-full border-collapse text-[9pt]">
              <thead>
                <tr className="border-y-2 border-paper-aksen text-left text-paper-aksen">
                  <th className="py-1.5 pr-2">Pemateri</th>
                  <th className="py-1.5 pr-2 text-right">Sesi</th>
                  <th className="py-1.5 pr-2">Kegiatan</th>
                  <th className="py-1.5">Materi terakhir</th>
                </tr>
              </thead>
              <tbody>
                {pengajar.map((p) => (
                  <tr key={p.nama} className="border-b border-paper-muted/25 align-top">
                    <td className="py-1 pr-2">{p.nama}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">{p.sesi}</td>
                    <td className="py-1 pr-2">{p.kegiatan.join(", ")}</td>
                    <td className="py-1">{p.materi.join(" · ") || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="break-inside-avoid">
          <h2 className="mb-1.5 break-after-avoid border-l-[1.5mm] border-paper-aksen pl-2 text-[11pt] font-semibold text-paper-aksen">Tindak lanjut</h2>
          {perlu.length === 0 ? (
            <p className="text-paper-baik">Alhamdulillah, tidak ada {peserta} yang tidak hadir 3 pertemuan berturut-turut.</p>
          ) : (
            <>
              <p className="mb-1 font-semibold text-paper-bahaya">
                {perlu.length} {peserta} perlu disapa, {perlu.filter((b) => sapaan.has(b.id)).length} di antaranya sudah
                disapa:
              </p>
              <ul className="list-disc space-y-0.5 pl-5 text-[9pt]">
                {perlu.map((b) => {
                  const s = sapaan.get(b.id);
                  return (
                    <li key={b.id}>
                      {b.nama} ({b.kelompok}){s ? ` · disapa ${tanggalJam(s.created_at)}${s.catatan ? `: ${s.catatan}` : ""}` : " · "}{!s && <span className="font-medium text-paper-bahaya">belum disapa</span>}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {rajin.length > 0 && (
            <p className="mt-2">
              <span className="font-semibold text-paper-baik">MasyaAllah, rajin hadir:</span> {daftarNama(rajin.map((b) => b.nama))}.
            </p>
          )}
        </section>

        <footer className="mt-2 border-t border-paper-muted/40 pt-3 text-[9pt] text-paper-muted">
          <p className="text-paper-fg">
            Alhamdulillah Jazakumullahu Khoiro atas amal sholih seluruh pengurus dan jamaah.
          </p>
          <p>Disusun otomatis oleh KawanKu · {tanggalJam(new Date().toISOString())}</p>
        </footer>
      </article>
    </div>
  );
}
