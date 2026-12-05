import { CatatanAsisten } from "@/components/asisten/catatan-asisten";
import { TombolCetak } from "@/components/absensi/tombol-cetak";
import { KopDokumen } from "@/components/dokumen/kop-dokumen";
import { Batang, LATAR_NADA, nadaSkala, Ubin, type Nada } from "@/components/dokumen/warna";
import { analisisKuesioner, MINIMAL_ANALISIS, type StatSkala, type TabelPertanyaan } from "@/lib/kuesioner/analisis";
import type { BarisRespons } from "@/lib/kuesioner/rekap";
import { desimal } from "@/lib/matematika/statistik";
import { tanggalJam } from "@/lib/waktu";

const pr = (v: number | null) => (v == null ? "–" : `${desimal(v * 100)}%`);
const tgl = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" });

/** Makna warna tiap pilihan (yang tidak tercantum: biru netral). */
const NADA_OPSI: Record<string, Record<string, Nada>> = {
  frekuensi_hadir: { "Hampir selalu": "baik", Sering: "baik", "Kadang-kadang": "cukup", Jarang: "waspada", "Hampir tidak pernah": "bahaya" },
  kenyamanan_unik_pnkb: { "Sangat nyaman": "baik", Nyaman: "baik", "Biasa saja": "cukup", "Kurang nyaman": "waspada", "Tidak nyaman": "bahaya" },
  kesediaan_terlibat: { "Mau jadi panitia": "baik", "Mau menyumbang ide": "baik" },
  kesiapan_diri: {},
};
/** Pertanyaan yang semua pilihannya berupa masalah (oranye), kecuali yang dikecualikan. */
const OPSI_MASALAH: Record<string, string[]> = {
  kendala_hadir: [],
  tantangan_menikah: ["Tidak ada kendala berarti"],
};

function nadaOpsi(key: string, label: string): Nada {
  if (key in OPSI_MASALAH) return OPSI_MASALAH[key].includes(label) ? "baik" : "waspada";
  return NADA_OPSI[key]?.[label] ?? "netral";
}

function Judul({ children }: { children: React.ReactNode }) {
  return <h2 className="break-after-avoid border-l-[1.5mm] border-paper-aksen pl-2 text-[12pt] font-bold text-paper-aksen">{children}</h2>;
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
          <tr className="border-y-2 border-paper-aksen text-left text-paper-aksen">
            <th className="py-1 pr-2">Pilihan</th>
            <th className="w-[12mm] py-1 pr-2 text-right">Jumlah</th>
            <th className="w-[12mm] py-1 pr-2 text-right">%</th>
            <th className="w-[34mm] py-1 pr-2" aria-label="Grafik" />
            {ci && <th className="w-[26mm] py-1 text-right">Selang 95%</th>}
          </tr>
        </thead>
        <tbody>
          {t.baris.map((r) => (
            <tr key={r.label} className="border-b border-paper-muted/25">
              <td className="py-0.5 pr-2">{r.label}</td>
              <td className="py-0.5 pr-2 text-right tabular-nums">{r.jumlah}</td>
              <td className="py-0.5 pr-2 text-right font-semibold tabular-nums">{desimal(r.persen)}%</td>
              <td className="py-0.5 pr-2">
                <Batang persen={r.persen} nada={nadaOpsi(t.key, r.label)} />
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

function TabelSkala({ baris, kepala }: { baris: StatSkala[]; kepala: string }) {
  return (
    <table className="w-full border-collapse text-[9pt]">
      <thead>
        <tr className="border-y-2 border-paper-aksen text-left text-paper-aksen">
          <th className="py-1 pr-2">{kepala}</th>
          <th className="py-1 pr-2 text-right">n</th>
          <th className="py-1 pr-2 text-right">Rata-rata</th>
          <th className="py-1 pr-2 text-right">Nilai tengah</th>
          <th className="py-1 text-right">Sebaran 1 · 2 · 3 · 4 · 5</th>
        </tr>
      </thead>
      <tbody>
        {baris.map((s) => {
          const r = s.ringkas;
          return (
            <tr key={s.key} className="border-b border-paper-muted/25">
              <td className="py-1 pr-2">{s.label}</td>
              <td className="py-1 pr-2 text-right tabular-nums">{r.n}</td>
              <td className="py-1 pr-2 text-right">
                {r.rataRata == null ? (
                  "–"
                ) : (
                  <span className={`rounded-full px-1.5 py-px font-semibold tabular-nums ${LATAR_NADA[nadaSkala(r.rataRata)]}`}>
                    {desimal(r.rataRata, 2)}
                  </span>
                )}
              </td>
              <td className="py-1 pr-2 text-right tabular-nums">{r.median ?? "–"}</td>
              <td className="py-1 text-right text-[8pt] tabular-nums text-paper-muted">{s.sebaran.join(" · ")}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * Isi laporan hasil kuesioner (A4, berwarna): angka gabungan + Catatan
 * Asisten KawanKu. Tanpa nama & nomor WhatsApp. Dipakai /cetak/kuesioner/[slug].
 */
export function LaporanKuesioner({ judul, baris }: { judul: string; baris: BarisRespons[] }) {
  const a = analisisKuesioner(baris);
  const periode = a.pertama && a.terakhir ? (tgl(a.pertama) === tgl(a.terakhir) ? tgl(a.pertama) : `${tgl(a.pertama)} – ${tgl(a.terakhir)}`) : "belum ada jawaban";
  const bagianB = a.pertanyaan.filter((t) => ["frekuensi_hadir", "kendala_hadir", "waktu_memungkinkan", "format_diminati"].includes(t.key));
  const bagianC = a.pertanyaan.filter((t) => ["target_menikah", "tantangan_menikah", "dukungan_dibutuhkan", "kenyamanan_unik_pnkb"].includes(t.key));
  const bagianD = a.pertanyaan.filter((t) => !bagianB.includes(t) && !bagianC.includes(t));
  const cakupan = a.totalKelompok ? a.kelompokTerwakili / a.totalKelompok : 0;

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
        <KopDokumen judul="Laporan Hasil Kuesioner" keterangan={`${judul} · ${periode}`} />

        <p className="text-[8.5pt] leading-snug text-paper-muted">
          Laporan ini hanya memuat angka gabungan. Nama, nomor WhatsApp, dan jawaban per orang tidak ditampilkan, sesuai
          janji di halaman pembuka kuesioner. Persentase dihitung dari responden yang menjawab pertanyaan tersebut.
          Warna: hijau = baik, biru = netral/cukup, oranye = perlu perhatian, merah = perlu tindakan.
        </p>

        <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
          <Ubin label="Responden" nilai={a.n.toLocaleString("id-ID")} nada="cukup" ket={`dari ${a.jumlahDesa} desa`} />
          <Ubin
            label="Hadir rutin"
            nilai={a.hadirRutin == null ? "–" : pr(a.hadirRutin)}
            nada={a.hadirRutin == null ? "netral" : a.hadirRutin >= 0.6 ? "baik" : a.hadirRutin >= 0.4 ? "waspada" : "bahaya"}
            ket="hampir selalu atau sering"
          />
          <Ubin
            label="Kelompok terwakili"
            nilai={`${a.kelompokTerwakili}/${a.totalKelompok}`}
            nada={cakupan >= 0.75 ? "baik" : cakupan >= 0.4 ? "cukup" : "waspada"}
            ket={`${Math.round(cakupan * 100)}% kelompok`}
          />
          <Ubin
            label="Kemungkinan isian ganda"
            nilai={a.kemungkinanGanda}
            nada={a.kemungkinanGanda ? "waspada" : "baik"}
            ket={a.kemungkinanGanda ? "periksa di rekap" : "tidak ada"}
          />
        </section>

        <CatatanAsisten
          temuan={a.catatan}
          pengantar={`Dihitung otomatis dari jawaban yang masuk. Pola “jika … maka …” dan perbandingan baru tampil setelah minimal ${MINIMAL_ANALISIS} jawaban, supaya tidak menyimpulkan dari data yang terlalu sedikit. Ini bahan pertimbangan, keputusan tetap di tangan pengurus.`}
        />

        <section className="flex flex-col gap-3">
          <Judul>A. Profil responden</Judul>
          {a.wilayah.length > 0 && (
            <section className="break-inside-avoid">
              <h3 className="mb-1 text-[10pt] font-semibold">Asal desa</h3>
              <table className="w-full border-collapse text-[9pt]">
                <tbody>
                  {a.wilayah.map((w) => (
                    <tr key={w.desa} className="border-b border-paper-muted/25">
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
          <Judul>B. Kehadiran pengajian</Judul>
          {bagianB.map((t) => (
            <TabelOpsi key={t.key} t={t} />
          ))}
          <section className="break-inside-avoid">
            <h3 className="text-[10pt] font-semibold">10. Penilaian pengajian kelompok</h3>
            <p className="mb-1 text-[8pt] text-paper-muted">Skala 1 (sangat kurang) s.d. 5 (sangat baik). Warna rata-rata: hijau ≥ 4, biru 3–3,9, oranye 2–2,9, merah di bawah 2.</p>
            <TabelSkala baris={a.penilaian} kepala="Aspek" />
          </section>
        </section>

        <section className="flex flex-col gap-3">
          <Judul>C. Kesiapan menikah</Judul>
          {a.kesiapan && (
            <section className="break-inside-avoid">
              <h3 className="text-[10pt] font-semibold">11. {a.kesiapan.label}</h3>
              <p className="mb-1 text-[8pt] text-paper-muted">Skala 1 (belum siap) s.d. 5 (sangat siap).</p>
              <TabelSkala baris={[{ ...a.kesiapan, label: "Kesiapan diri" }]} kepala="Ukuran" />
            </section>
          )}
          {bagianC.map((t) => (
            <TabelOpsi key={t.key} t={t} />
          ))}
        </section>

        <section className="flex flex-col gap-3">
          <Judul>D. Peran &amp; suara muda-mudi</Judul>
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
            <li>Tanda kecil di Catatan Asisten (statistika, aturan, algoritma, struktur data) menunjukkan cara menghitungnya.</li>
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
