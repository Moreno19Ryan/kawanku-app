import { CatatanAsisten } from "@/components/asisten/catatan-asisten";
import { TombolCetak } from "@/components/absensi/tombol-cetak";
import { KopDokumen } from "@/components/dokumen/kop-dokumen";
import { analisisKuesioner, MINIMAL_ANALISIS, type StatSkala, type TabelPertanyaan } from "@/lib/kuesioner/analisis";
import type { BarisRespons } from "@/lib/kuesioner/rekap";
import { bulat, desimal } from "@/lib/matematika/statistik";
import { tanggalJam } from "@/lib/waktu";

const pr = (v: number | null) => (v == null ? "–" : `${desimal(v * 100)}%`);
const tgl = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" });

function Batang({ persen }: { persen: number }) {
  return (
    <span className="block h-[2.2mm] w-full rounded-full bg-paper-muted/20 [print-color-adjust:exact]">
      <span className="block h-full rounded-full bg-paper-fg/70 [print-color-adjust:exact]" style={{ width: `${Math.min(100, persen)}%` }} />
    </span>
  );
}

function TabelOpsi({ t, ci = true }: { t: TabelPertanyaan; ci?: boolean }) {
  return (
    <section className="break-inside-avoid">
      <h3 className="text-[10pt] font-semibold">
        {t.no}. {t.label}
      </h3>
      <p className="mb-1 text-[8pt] text-paper-muted">
        {t.n} responden menjawab{t.jenis === "banyak" ? ` · pilihan ganda${t.petunjuk ? ` (${t.petunjuk.toLowerCase()})` : ""}, total bisa lebih dari 100%` : ""}
      </p>
      <table className="w-full border-collapse text-[9pt]">
        <thead>
          <tr className="border-y-2 border-paper-fg text-left">
            <th className="py-1 pr-2">Pilihan</th>
            <th className="w-[12mm] py-1 pr-2 text-right">Jumlah</th>
            <th className="w-[12mm] py-1 pr-2 text-right">%</th>
            <th className="w-[34mm] py-1 pr-2" aria-label="Grafik" />
            {ci && <th className="w-[26mm] py-1 text-right">Selang 95%</th>}
          </tr>
        </thead>
        <tbody>
          {t.baris.map((r) => (
            <tr key={r.label} className="border-b border-paper-muted/30">
              <td className="py-0.5 pr-2">{r.label}</td>
              <td className="py-0.5 pr-2 text-right tabular-nums">{r.jumlah}</td>
              <td className="py-0.5 pr-2 text-right tabular-nums">{desimal(r.persen)}%</td>
              <td className="py-0.5 pr-2">
                <Batang persen={r.persen} />
              </td>
              {ci && (
                <td className="py-0.5 text-right text-[8pt] tabular-nums text-paper-muted">
                  {r.bawah == null || t.n < 5 ? "–" : `${pr(r.bawah)}–${pr(r.atas)}`}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function BarisSkala({ s }: { s: StatSkala }) {
  const r = s.ringkas;
  return (
    <tr className="border-b border-paper-muted/30">
      <td className="py-1 pr-2">{s.label}</td>
      <td className="py-1 pr-2 text-right tabular-nums">{r.n}</td>
      <td className="py-1 pr-2 text-right font-semibold tabular-nums">{r.rataRata == null ? "–" : desimal(r.rataRata, 2)}</td>
      <td className="py-1 pr-2 text-right tabular-nums">{r.median ?? "–"}</td>
      <td className="py-1 pr-2 text-right tabular-nums">{r.simpangan == null ? "–" : desimal(r.simpangan, 2)}</td>
      <td className="py-1 text-right text-[8pt] tabular-nums text-paper-muted">{s.sebaran.join(" · ")}</td>
    </tr>
  );
}

/**
 * Isi laporan hasil kuesioner (A4): angka gabungan + Catatan Asisten
 * KawanKu. Tanpa nama & nomor WhatsApp. Dipakai /cetak/kuesioner/[slug].
 */
export function LaporanKuesioner({ judul, baris }: { judul: string; baris: BarisRespons[] }) {
  const a = analisisKuesioner(baris);
  const periode = a.pertama && a.terakhir ? (tgl(a.pertama) === tgl(a.terakhir) ? tgl(a.pertama) : `${tgl(a.pertama)} – ${tgl(a.terakhir)}`) : "belum ada jawaban";
  const bagianB = a.pertanyaan.filter((t) => ["frekuensi_hadir", "kendala_hadir", "waktu_memungkinkan", "format_diminati"].includes(t.key));
  const bagianC = a.pertanyaan.filter((t) => ["target_menikah", "tantangan_menikah", "dukungan_dibutuhkan", "kenyamanan_unik_pnkb"].includes(t.key));
  const bagianD = a.pertanyaan.filter((t) => !bagianB.includes(t) && !bagianC.includes(t));

  return (
    <div className="mx-auto flex max-w-[190mm] flex-col gap-6 print:max-w-none">
      <style>{`@page { size: A4 portrait; margin: 12mm; }`}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-paper-muted">
          Pratinjau cetak. Pilih &ldquo;Simpan sebagai PDF&rdquo; di jendela cetak untuk membuat PDF.
        </p>
        <TombolCetak />
      </div>

      <article className="flex flex-col gap-5 bg-paper text-[10pt] text-paper-fg">
        <KopDokumen judul="Laporan Hasil Kuesioner" keterangan={`${judul} · ${periode}`} hitamPutih />

        <p className="text-[8.5pt] leading-snug text-paper-muted">
          Laporan ini hanya memuat angka gabungan. Nama, nomor WhatsApp, dan jawaban per orang tidak ditampilkan, sesuai
          janji di halaman pembuka kuesioner. Persentase dihitung dari responden yang menjawab pertanyaan tersebut.
        </p>

        <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
          {[
            { l: "Responden", v: a.n.toLocaleString("id-ID") },
            { l: "Desa asal", v: a.jumlahDesa },
            { l: "Kelompok terwakili", v: `${a.kelompokTerwakili}/${a.totalKelompok}` },
            { l: "Kemungkinan isian ganda", v: a.kemungkinanGanda },
          ].map((x) => (
            <div key={x.l} className="rounded-[2mm] border border-paper-muted/40 px-3 py-2">
              <p className="text-[8pt] text-paper-muted">{x.l}</p>
              <p className="text-[14pt] font-bold leading-tight tabular-nums">{x.v}</p>
            </div>
          ))}
        </section>

        <CatatanAsisten
          bagian={a.catatan}
          pengantar={`Dihitung otomatis dari jawaban yang masuk dengan enam cara berpikir. Analisis lanjutan (logika, aljabar linear, efek marginal) baru tampil setelah minimal ${MINIMAL_ANALISIS} jawaban, supaya tidak menyimpulkan dari data yang terlalu sedikit. Ini bahan pertimbangan, keputusan tetap di tangan pengurus.`}
        />

        <section className="flex flex-col gap-3">
          <h2 className="border-b border-paper-fg pb-1 text-[12pt] font-bold">A. Profil responden</h2>
          {a.wilayah.length > 0 && (
            <section className="break-inside-avoid">
              <h3 className="mb-1 text-[10pt] font-semibold">Asal desa</h3>
              <table className="w-full border-collapse text-[9pt]">
                <tbody>
                  {a.wilayah.map((w) => (
                    <tr key={w.desa} className="border-b border-paper-muted/30">
                      <td className="py-0.5 pr-2">{w.desa}</td>
                      <td className="w-[12mm] py-0.5 pr-2 text-right tabular-nums">{w.jumlah}</td>
                      <td className="w-[12mm] py-0.5 pr-2 text-right tabular-nums">{a.n ? desimal((w.jumlah / a.n) * 100) : 0}%</td>
                      <td className="w-[60mm] py-0.5">
                        <Batang persen={a.n ? (w.jumlah / a.n) * 100 : 0} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          {a.profil.map((t) => (
            <TabelOpsi key={t.key} t={t} ci={false} />
          ))}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="border-b border-paper-fg pb-1 text-[12pt] font-bold">B. Kehadiran pengajian</h2>
          {bagianB.map((t) => (
            <TabelOpsi key={t.key} t={t} />
          ))}
          <section className="break-inside-avoid">
            <h3 className="text-[10pt] font-semibold">10. Penilaian pengajian kelompok</h3>
            <p className="mb-1 text-[8pt] text-paper-muted">Skala 1 (sangat kurang) s.d. 5 (sangat baik). Sebaran = jumlah yang memberi nilai 1 · 2 · 3 · 4 · 5.</p>
            <table className="w-full border-collapse text-[9pt]">
              <thead>
                <tr className="border-y-2 border-paper-fg text-left">
                  <th className="py-1 pr-2">Aspek</th>
                  <th className="py-1 pr-2 text-right">n</th>
                  <th className="py-1 pr-2 text-right">Rata-rata</th>
                  <th className="py-1 pr-2 text-right">Median</th>
                  <th className="py-1 pr-2 text-right">Simp. baku</th>
                  <th className="py-1 text-right">Sebaran</th>
                </tr>
              </thead>
              <tbody>
                {a.penilaian.map((s) => (
                  <BarisSkala key={s.key} s={s} />
                ))}
              </tbody>
            </table>
          </section>
          {a.korelasi && (
            <section className="break-inside-avoid">
              <h3 className="text-[10pt] font-semibold">Matriks korelasi</h3>
              <p className="mb-1 text-[8pt] text-paper-muted">
                Nilai −1 s.d. 1: mendekati 1 berarti dua hal naik bersama, mendekati 0 berarti tidak berkaitan. Frekuensi
                hadir disandikan 5 (hampir selalu) s.d. 1 (hampir tidak pernah).
              </p>
              <table className="w-full border-collapse text-[8.5pt]">
                <thead>
                  <tr className="border-y-2 border-paper-fg">
                    <th className="py-1 pr-2 text-left" />
                    {a.korelasi.label.map((l, i) => (
                      <th key={l} className="py-1 pr-1 text-right font-semibold" title={l}>
                        ({i + 1})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {a.korelasi.label.map((l, i) => (
                    <tr key={l} className="border-b border-paper-muted/30">
                      <td className="py-0.5 pr-2">
                        ({i + 1}) {l}
                      </td>
                      {a.korelasi!.nilai[i].map((v, j) => (
                        <td key={j} className={`py-0.5 pr-1 text-right tabular-nums ${i === j ? "text-paper-muted" : v != null && Math.abs(v) >= 0.5 ? "font-bold" : ""}`}>
                          {v == null ? "–" : bulat(v, 2).toLocaleString("id-ID", { minimumFractionDigits: 2 })}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="border-b border-paper-fg pb-1 text-[12pt] font-bold">C. Kesiapan menikah</h2>
          {a.kesiapan && (
            <section className="break-inside-avoid">
              <h3 className="text-[10pt] font-semibold">11. {a.kesiapan.label}</h3>
              <p className="mb-1 text-[8pt] text-paper-muted">Skala 1 (belum siap) s.d. 5 (sangat siap).</p>
              <table className="w-full border-collapse text-[9pt]">
                <thead>
                  <tr className="border-y-2 border-paper-fg text-left">
                    <th className="py-1 pr-2">Ukuran</th>
                    <th className="py-1 pr-2 text-right">n</th>
                    <th className="py-1 pr-2 text-right">Rata-rata</th>
                    <th className="py-1 pr-2 text-right">Median</th>
                    <th className="py-1 pr-2 text-right">Simp. baku</th>
                    <th className="py-1 text-right">Sebaran</th>
                  </tr>
                </thead>
                <tbody>
                  <BarisSkala s={{ ...a.kesiapan, label: "Kesiapan diri" }} />
                </tbody>
              </table>
            </section>
          )}
          {bagianC.map((t) => (
            <TabelOpsi key={t.key} t={t} />
          ))}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="border-b border-paper-fg pb-1 text-[12pt] font-bold">D. Peran &amp; suara muda-mudi</h2>
          {bagianD.map((t) => (
            <TabelOpsi key={t.key} t={t} />
          ))}
          <section>
            <h3 className="mb-1 text-[10pt] font-semibold">Jawaban terbuka</h3>
            {a.teksBebas.length === 0 ? (
              <p className="text-[9pt] text-paper-muted">Belum ada jawaban terbuka.</p>
            ) : (
              a.teksBebas.map((s) => (
                <div key={s.label} className="mb-2">
                  <p className="text-[9pt] font-medium">
                    {s.label} ({s.total} jawaban)
                  </p>
                  <ul className="list-disc space-y-0.5 pl-5 text-[8.5pt] leading-snug">
                    {s.isi.map((x) => (
                      <li key={x.teks} className="break-inside-avoid">
                        {x.teks}
                        {x.jumlah > 1 && <span className="text-paper-muted"> ({x.jumlah}×)</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
            <p className="mt-1 text-[8pt] text-paper-muted">Dikutip apa adanya tanpa nama responden; jawaban yang sama digabung dengan jumlahnya.</p>
          </section>
        </section>

        <section className="break-inside-avoid rounded-[2mm] border border-paper-muted/40 px-4 py-3 text-[8pt] leading-snug text-paper-muted">
          <p className="mb-1 font-semibold text-paper-fg">Catatan metode</p>
          <ul className="list-disc space-y-0.5 pl-4">
            <li>
              Selang 95% (metode Wilson) memperkirakan rentang persentase bila seluruh muda-mudi ditanya; makin banyak
              responden, makin sempit rentangnya. Tidak ditampilkan bila responden kurang dari 5.
            </li>
            <li>Kemungkinan isian ganda: nama, desa, dan kelompok sama persis. Tetap dihitung; periksa di halaman rekap pengembang.</li>
            <li>Responden mengisi sukarela, jadi hasilnya menggambarkan yang mengisi, belum tentu seluruh muda-mudi.</li>
            <li>Semua perhitungan dilakukan di server KawanKu sendiri, tanpa layanan kecerdasan buatan berbayar.</li>
          </ul>
        </section>

        <footer className="mt-2 border-t border-paper-muted/40 pt-3 text-[9pt] text-paper-muted">
          <p className="text-paper-fg">Alhamdulillah Jazakumullahu Khoiro kepada seluruh muda-mudi yang sudah meluangkan waktu mengisi.</p>
          <p>Disusun otomatis oleh KawanKu · {tanggalJam(new Date().toISOString())}</p>
        </footer>
      </article>
    </div>
  );
}
