import { Lock } from "lucide-react";
import { CatatanAsisten } from "@/components/asisten/catatan-asisten";
import { TombolCetak } from "@/components/absensi/tombol-cetak";
import { KopDokumen } from "@/components/dokumen/kop-dokumen";
import { LATAR_NADA, nadaSkala, Ubin, type Nada } from "@/components/dokumen/warna";
import { LogoKuesioner } from "@/components/kuesioner/logo-kuesioner";
import { adaKataKasar, sensorKataKasar } from "@/lib/teks/kata-kasar";
import { analisisKuesioner, menyangkutPengurus, penyamarNama, type OpsiAnalisis, type TabelPertanyaan } from "@/lib/kuesioner/analisis";
import { rekapPerWilayah, type BarisWilayah } from "@/lib/kuesioner/cakupan";
import { daftarTeksBebas, daftarTerlibat, namaDesa, namaKelompok, type BarisRespons } from "@/lib/kuesioner/rekap";
import { desimal } from "@/lib/matematika/statistik";
import { tanggalJam } from "@/lib/waktu";

const pr = (v: number | null) => (v == null ? "–" : `${desimal(v * 100)}%`);
const tgl = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" });

function nadaRutin(v: number | null): Nada {
  return v == null ? "netral" : v >= 0.6 ? "baik" : v >= 0.4 ? "waspada" : "bahaya";
}

function Judul({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-[7mm] mb-[3mm] border-l-[1.5mm] border-paper-aksen pl-[3mm] text-[12.5pt] font-bold text-paper-aksen break-after-avoid">
      {children}
    </h2>
  );
}

const TH = "border-b border-paper-muted/40 bg-paper-aksen-soft px-[1.6mm] py-[1mm] text-left font-semibold";
const TD = "border-b border-paper-muted/20 px-[1.6mm] py-[0.8mm] align-top";

function Pil({ nada, children }: { nada: Nada; children: React.ReactNode }) {
  return <span className={`rounded-full px-1.5 py-px font-semibold tabular-nums ${LATAR_NADA[nada]}`}>{children}</span>;
}

function SelWilayah({ r, tebal = false }: { r: BarisWilayah; tebal?: boolean }) {
  return (
    <>
      <td className={`${TD} text-right tabular-nums ${tebal ? "font-semibold" : ""}`}>{r.responden}</td>
      <td className={`${TD} text-right`}>
        <Pil nada={nadaRutin(r.hadirRutin)}>{pr(r.hadirRutin)}</Pil>
      </td>
      <td className={`${TD} text-right`}>
        {r.nilai == null ? "–" : <Pil nada={nadaSkala(r.nilai)}>{desimal(r.nilai, 2)}</Pil>}
      </td>
      <td className={`${TD} text-right tabular-nums`}>{pr(r.siap)}</td>
      <td className={`${TD} text-right tabular-nums`}>{r.terlibat}</td>
    </>
  );
}

function TabelOpsiKecil({ t }: { t: TabelPertanyaan }) {
  return (
    <div className="break-inside-avoid rounded-[2mm] border border-paper-muted/30 px-[3mm] py-[2mm]">
      <p className="text-[8.5pt] leading-snug font-semibold">
        {t.no}. {t.label}
      </p>
      <p className="mb-[1mm] text-[7pt] text-paper-muted">
        {t.n} menjawab{t.jenis === "banyak" ? " · boleh lebih dari satu" : ""}
      </p>
      <table className="w-full text-[7.5pt]">
        <tbody>
          {t.baris.map((r) => (
            <tr key={r.label}>
              <td className="py-[0.4mm] pr-2">{r.label}</td>
              <td className="py-[0.4mm] text-right tabular-nums">{r.jumlah}</td>
              <td className="w-[13mm] py-[0.4mm] text-right font-semibold tabular-nums">{desimal(r.persen)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Laporan kuesioner LENGKAP (rahasia): rekap per desa/kelompok, setiap
 * pertanyaan, daftar yang bersedia terlibat (nama & WhatsApp), dan jawaban
 * terbuka beserta nama responden & desa/kelompok (nama orang lain di dalam
 * isian disamarkan). Isian berkata kasar disensor dan tanpa nama. Jawaban
 * yang menyangkut pengurus (`menyangkutPengurus()`) hanya dimuat bila
 * `masukanPengurus` (tingkat daerah), tanpa kelompok; di laporan desa/
 * kelompok cukup jumlahnya. Untuk pengurus berwenang; hanya pengembang yang
 * bisa membukanya (/cetak/kuesioner).
 */
export function LaporanKuesionerLengkap({
  judul,
  baris,
  cakupan,
  opsi,
  masukanPengurus = false,
}: {
  judul: string;
  baris: BarisRespons[];
  cakupan: string;
  opsi?: OpsiAnalisis;
  /** Tampilkan jawaban yang menyangkut pengurus (hanya tingkat daerah). */
  masukanPengurus?: boolean;
}) {
  const a = analisisKuesioner(baris, opsi);
  const periode = a.pertama && a.terakhir ? (tgl(a.pertama) === tgl(a.terakhir) ? tgl(a.pertama) : `${tgl(a.pertama)} – ${tgl(a.terakhir)}`) : "belum ada jawaban";
  const wilayah = rekapPerWilayah(baris);
  const terlibat = daftarTerlibat(baris);
  const semuaTeks = daftarTeksBebas(baris);
  const teksBebas = semuaTeks
    .map((s) => ({ ...s, isi: s.isi.filter((x) => !menyangkutPengurus(x.teks)) }))
    .filter((s) => s.isi.length);
  const tentangPengurus = semuaTeks.flatMap((s) => s.isi.filter((x) => menyangkutPengurus(x.teks)).map((x) => ({ ...x, label: s.label })));
  const samar = penyamarNama(opsi?.namaDikenal ?? baris.map((b) => String(b.answers.nama ?? "")));
  const peta = new Map(baris.map((b) => [b.id, b]));
  const keahlianDari = (id: string) => String(peta.get(id)?.answers.keahlian ?? "");
  const rataNilai = (() => {
    const r = a.penilaian.map((p) => p.ringkas.rataRata).filter((v): v is number => v != null);
    return r.length ? r.reduce((x, y) => x + y, 0) / r.length : null;
  })();
  let nomor = 0;
  const no = () => ++nomor;
  const siap = a.kesiapan?.ringkas.n ? (a.kesiapan.sebaran[3] + a.kesiapan.sebaran[4]) / a.kesiapan.ringkas.n : null;

  return (
    <div className="flex flex-col gap-6">
      <style>{`@page { size: A4 landscape; margin: 10mm; }`}</style>
      <div className="mx-auto flex w-full max-w-[297mm] flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-paper-muted">
          Laporan lengkap memuat nama dan nomor WhatsApp responden yang bersedia terlibat. Serahkan hanya kepada pengurus
          yang berwenang.
        </p>
        <TombolCetak />
      </div>

      <article className="mx-auto w-full max-w-[297mm] bg-paper px-[12mm] py-[10mm] text-[9pt] text-paper-fg shadow-sm print:max-w-none print:p-0 print:shadow-none">
        <KopDokumen
          judul="Laporan Lengkap Hasil Kuesioner"
          keterangan={`${judul} · ${cakupan} · ${periode}`}
          logoKustom={<LogoKuesioner tinggi={52} />}
          logoKanan
        />
        <p className="mt-[4mm] flex items-start gap-2 rounded-[2mm] border border-paper-bahaya/40 bg-paper-bahaya-soft px-[4mm] py-[2.5mm] text-[8.5pt] text-paper-bahaya">
          <Lock className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>
            <b>RAHASIA.</b> Memuat nama responden, nomor WhatsApp yang bersedia terlibat, dan jawaban terbuka beserta
            namanya. Hanya untuk bahan evaluasi pengurus yang berwenang; mohon tidak disebarkan, ditampilkan di layar,
            atau dipakai untuk membandingkan perorangan.
          </span>
        </p>

        <div className="mt-[5mm] grid grid-cols-6 gap-[3mm]">
          <Ubin label="Responden" nilai={a.n.toLocaleString("id-ID")} nada="cukup" ket={a.perKelompok ? `Desa ${a.perKelompok.desa}` : `${a.jumlahDesa} desa`} />
          <Ubin label="Kelompok terwakili" nilai={`${a.kelompokTerwakili}/${a.totalKelompok}`} nada="cukup" />
          <Ubin label="Hadir rutin" nilai={pr(a.hadirRutin)} nada={nadaRutin(a.hadirRutin)} ket="hampir selalu / sering" />
          <Ubin label="Rata-rata penilaian" nilai={rataNilai == null ? "–" : desimal(rataNilai, 2)} nada={nadaSkala(rataNilai)} ket="dari 5" />
          <Ubin label="Merasa siap menikah" nilai={pr(siap)} nada="cukup" ket="nilai 4–5" />
          <Ubin
            label="Kemungkinan orang yang sama"
            nilai={String(a.orangSama.length)}
            nada={a.orangSama.length ? "waspada" : "baik"}
            ket={a.orangSama.length ? `${a.orangSama.reduce((j, g) => j + g.ids.length, 0)} isian, lihat bagian 2` : "tidak ada yang terdeteksi"}
          />
        </div>

        <Judul>{no()}. Rekap per desa & kelompok</Judul>
        {a.perKelompok && (
          <p className="mb-[2mm] flex flex-wrap gap-x-[4mm] gap-y-[1mm] text-[9pt]">
            <span className="text-paper-muted">Kelompok yang mengisi:</span>
            {a.perKelompok.kelompok.map((k) => (
              <span key={k.kelompok} className={k.jumlah ? "" : "text-paper-muted"}>
                {k.kelompok}: <b className="tabular-nums">{k.jumlah}</b>
              </span>
            ))}
          </p>
        )}
        <table className="w-full border-collapse text-[8.5pt]">
          <thead>
            <tr>
              <th className={TH}>Desa</th>
              <th className={TH}>Kelompok</th>
              <th className={`${TH} text-right`}>Responden</th>
              <th className={`${TH} text-right`}>Hadir rutin</th>
              <th className={`${TH} text-right`}>Rata-rata nilai</th>
              <th className={`${TH} text-right`}>Siap menikah</th>
              <th className={`${TH} text-right`}>Bersedia terlibat</th>
            </tr>
          </thead>
          <tbody>
            {wilayah.map((w) => [
              <tr key={w.desa.desa} className="break-inside-avoid bg-paper-muted/10">
                <td className={`${TD} font-semibold`}>{w.desa.desa}</td>
                <td className={`${TD} text-paper-muted`}>Semua</td>
                <SelWilayah r={w.desa} tebal />
              </tr>,
              ...(w.kelompok.length > 1 || (w.kelompok[0] && w.kelompok[0].kelompok !== "-")
                ? w.kelompok.map((k) => (
                    <tr key={`${w.desa.desa}|${k.kelompok}`} className="break-inside-avoid">
                      <td className={TD} />
                      <td className={TD}>{k.kelompok}</td>
                      <SelWilayah r={k} />
                    </tr>
                  ))
                : []),
            ])}
          </tbody>
        </table>

        {a.orangSama.length > 0 && (
          <>
            <Judul>{no()}. Kemungkinan orang yang sama ({a.orangSama.length})</Judul>
            <p className="mb-[2mm] text-[8pt] text-paper-muted">
              Isian dari desa, kelompok, dan jenis kelamin yang sama dengan nama lengkap/pendek/panggilan yang mirip dan jawaban yang
              mirip. Bukan kepastian: mohon dicek dulu. Bila memang orang yang sama, isiannya bisa digabungkan di halaman rekap event.
            </p>
            <table className="w-full border-collapse text-[8.5pt]">
              <thead>
                <tr>
                  <th className={`${TH} w-[30mm]`}>Tingkat</th>
                  <th className={TH}>Isian (urut waktu)</th>
                  <th className={TH}>Alasan</th>
                </tr>
              </thead>
              <tbody>
                {a.orangSama.map((g) => (
                  <tr key={g.ids.join("|")} className="break-inside-avoid">
                    <td className={TD}>
                      <Pil nada={g.tingkat === "sangat mungkin" ? "bahaya" : "waspada"}><span className="whitespace-nowrap">{g.tingkat === "sangat mungkin" ? "Sangat mungkin" : "Mungkin"}</span></Pil>
                    </td>
                    <td className={TD}>
                      {g.ids.map((id) => {
                        const b = peta.get(id);
                        return (
                          <p key={id}>
                            <span className="font-medium">{String(b?.answers.nama ?? "") || "Tanpa nama"}</span>
                            <span className="text-paper-muted">
                              {" "}
                              · {b ? `${namaDesa(b.answers)} · ${namaKelompok(b.answers)} · ${tanggalJam(b.created_at)}` : ""}
                            </span>
                          </p>
                        );
                      })}
                    </td>
                    <td className={TD}>{g.pasangan[0]?.alasan.join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        <Judul>{no()}. Catatan Asisten KawanKu</Judul>
        <CatatanAsisten temuan={a.catatan} tampilCara={false} />

        <Judul>{no()}. Rekap setiap pertanyaan</Judul>
        <div className="grid grid-cols-3 items-start gap-[3mm]">
          {[...a.profil, ...a.pertanyaan]
            .sort((x, y) => parseFloat(x.no) - parseFloat(y.no) || x.no.localeCompare(y.no))
            .map((t) => (
              <TabelOpsiKecil key={t.key} t={t} />
            ))}
        </div>
        <table className="mt-[3mm] w-full border-collapse text-[8.5pt]">
          <thead>
            <tr>
              <th className={TH}>Penilaian (1–5)</th>
              <th className={`${TH} text-right`}>Rata-rata</th>
              <th className={`${TH} text-right`}>Median</th>
              {[1, 2, 3, 4, 5].map((v) => (
                <th key={v} className={`${TH} text-right`}>
                  Nilai {v}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...a.penilaian, ...(a.kesiapan ? [{ ...a.kesiapan, label: "Kesiapan menikah" }] : [])].map((s) => (
              <tr key={s.key} className="break-inside-avoid">
                <td className={TD}>{s.label}</td>
                <td className={`${TD} text-right`}>
                  {s.ringkas.rataRata == null ? "–" : <Pil nada={nadaSkala(s.ringkas.rataRata)}>{desimal(s.ringkas.rataRata, 2)}</Pil>}
                </td>
                <td className={`${TD} text-right tabular-nums`}>{s.ringkas.median == null ? "–" : desimal(s.ringkas.median, 1)}</td>
                {s.sebaran.map((j, i) => (
                  <td key={i} className={`${TD} text-right tabular-nums`}>
                    {j}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <Judul>{no()}. Bersedia terlibat ({terlibat.length} orang)</Judul>
        {terlibat.length ? (
          <table className="w-full border-collapse text-[8.5pt]">
            <thead>
              <tr>
                <th className={TH}>Nama</th>
                <th className={TH}>Desa</th>
                <th className={TH}>Kelompok</th>
                <th className={TH}>Minat</th>
                <th className={TH}>Skill / keahlian</th>
                <th className={TH}>WhatsApp</th>
              </tr>
            </thead>
            <tbody>
              {[...terlibat]
                .sort((x, y) => x.desa.localeCompare(y.desa) || x.kelompok.localeCompare(y.kelompok, "id", { numeric: true }))
                .map((t) => (
                  <tr key={t.id} className="break-inside-avoid">
                    <td className={`${TD} font-medium`}>{t.nama}</td>
                    <td className={TD}>{t.desa}</td>
                    <td className={TD}>{t.kelompok}</td>
                    <td className={TD}>{t.minat}</td>
                    <td className={TD}>{sensorKataKasar(keahlianDari(t.id)) || "–"}</td>
                    <td className={`${TD} tabular-nums`}>{t.whatsapp || "–"}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        ) : (
          <p className="text-paper-muted">Belum ada.</p>
        )}

        <Judul>{no()}. Jawaban terbuka</Judul>
        {teksBebas.length ? (
          teksBebas.map((s) => (
            <section key={s.label} className="mb-[4mm]">
              <p className="mb-[1mm] text-[9pt] font-semibold break-after-avoid">
                {s.label} <span className="font-normal text-paper-muted">({s.isi.length})</span>
              </p>
              <table className="w-full border-collapse text-[8.5pt]">
                <tbody>
                  {s.isi.map((x) => {
                    const b = peta.get(x.id);
                    // Isian berkata kasar: disensor & tanpa nama, sama seperti masukan tentang pengurus.
                    const kasar = adaKataKasar(x.teks);
                    return (
                      <tr key={x.id} className="break-inside-avoid">
                        <td className={`${TD} w-[38mm] ${kasar ? "text-paper-muted italic" : "font-medium"}`}>{kasar ? "Tanpa nama" : x.nama || "–"}</td>
                        <td className={`${TD} ${a.perKelompok ? "w-[24mm]" : "w-[48mm]"} text-paper-muted`}>
                          {b ? (a.perKelompok ? namaKelompok(b.answers) : `${namaDesa(b.answers)} · ${namaKelompok(b.answers)}`) : ""}
                        </td>
                        <td className={TD}>{sensorKataKasar(samar(x.teks))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ))
        ) : (
          <p className="text-paper-muted">Belum ada jawaban terbuka.</p>
        )}

        {tentangPengurus.length > 0 &&
          (masukanPengurus ? (
            <section>
              <Judul>{no()}. Masukan tentang pengurus ({tentangPengurus.length})</Judul>
              <p className="mb-[2mm] rounded-[2mm] border border-paper-waspada/40 bg-paper-waspada-soft px-[4mm] py-[2mm] text-[8pt] text-paper-waspada">
                Jawaban terbuka yang menyangkut pengurus. Hanya dimuat di laporan tingkat daerah dan tidak disertakan di laporan
                desa/kelompok. Mohon disikapi dengan bijak dan dibahas di tingkat yang tepat.
              </p>
              <table className="w-full border-collapse text-[8.5pt]">
                <tbody>
                  {tentangPengurus.map((x) => {
                    const b = peta.get(x.id);
                    return (
                      <tr key={`${x.label}|${x.id}`} className="break-inside-avoid">
                        <td className={`${TD} w-[40mm] text-paper-muted`}>{b ? namaDesa(b.answers) : ""}</td>
                        <td className={TD}>{sensorKataKasar(samar(x.teks))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ) : (
            <p className="mt-[2mm] text-[8pt] text-paper-muted">
              {tentangPengurus.length} jawaban terbuka yang menyangkut pengurus tidak dimuat di laporan ini; disampaikan
              melalui laporan tingkat daerah.
            </p>
          ))}

        <footer className="mt-[8mm] grid grid-cols-[1fr_auto] items-end gap-[6mm] rounded-[2.5mm] bg-paper-aksen-soft px-[5mm] py-[3.5mm] break-inside-avoid">
          <div>
            <p className="text-[11pt] font-semibold text-paper-aksen">
              Alhamdulillah Jazakumullahu Khoiro kepada seluruh muda-mudi yang sudah mengisi.
            </p>
            <p className="mt-[1mm] text-[7.5pt] leading-snug text-paper-muted">
              Persentase dari responden yang menjawab pertanyaan itu; responden mengisi sukarela. Nama orang lain yang disebut
              di dalam jawaban terbuka disamarkan; kata kasar disensor. Warna: hijau baik, biru cukup/netral, oranye perlu perhatian, merah perlu tindakan.
            </p>
          </div>
          <p className="text-right text-[7.5pt] whitespace-nowrap text-paper-muted">
            Disusun otomatis oleh KawanKu
            <br />
            {tanggalJam(new Date().toISOString())}
          </p>
        </footer>
      </article>
    </div>
  );
}
