import { Lock } from "lucide-react";
import { CatatanAsisten } from "@/components/asisten/catatan-asisten";
import { TombolUnduhPdf } from "@/components/dokumen/tombol-unduh-pdf";
import { KopDokumen } from "@/components/dokumen/kop-dokumen";
import { LATAR_NADA, nadaSkala, Ubin, type Nada } from "@/components/dokumen/warna";
import { LaporanDaerahRinci } from "@/components/kuesioner/laporan-daerah-rinci";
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

/**
 * Satu dari tiga kolom kartu. Float, bukan flex/grid: Chrome memindahkan
 * seluruh baris flex/grid ke halaman berikutnya bila satu kartu pertama saja
 * tidak muat, sedangkan kolom float pindah halaman sendiri-sendiri.
 */
export const KOLOM_FLOAT = "float-left mr-[3mm] w-[calc((100%-6mm)/3)] last:mr-0 [&>*]:mb-[3mm]";

/**
 * Susun kartu pertanyaan ke beberapa kolom ala "masonry": urut nomor, setiap
 * kartu masuk ke kolom yang paling pendek (perkiraan tinggi = baris judul +
 * baris opsi). Tiap kolom mengalir sendiri antarhalaman saat dicetak
 * (`KOLOM_FLOAT`), jadi tidak ada baris kartu yang terdorong utuh dan
 * menyisakan ruang kosong.
 */
function susunKolom(daftar: TabelPertanyaan[], jumlah: number, padat = false): TabelPertanyaan[][] {
  const kolom = Array.from({ length: jumlah }, () => ({ isi: [] as TabelPertanyaan[], tinggi: 0 }));
  for (const t of daftar) {
    const k = kolom.reduce((a, b) => (b.tinggi < a.tinggi ? b : a));
    k.isi.push(t);
    // Padat: hanya pilihan yang dipilih, ditambah satu-dua baris "Tidak dipilih".
    const nol = t.baris.filter((r) => r.jumlah === 0).reduce((j, r) => j + r.label.length + 2, 0);
    const isi = padat ? t.baris.filter((r) => r.jumlah > 0).length + (nol ? Math.ceil(nol / 60) : 0) : t.baris.length;
    k.tinggi += 3 + Math.ceil(`${t.no}. ${t.label}`.length / 48) + isi;
  }
  return kolom.map((k) => k.isi);
}

/** Pilihan jawaban yang tidak dipilih siapa pun (tata letak padat: diringkas satu baris). */
export function TidakDipilih({ t, className = "" }: { t: TabelPertanyaan; className?: string }) {
  const nol = t.baris.filter((r) => r.jumlah === 0).map((r) => r.label);
  return nol.length ? (
    <p className={`leading-snug text-paper-muted ${className}`}>
      <span className="font-semibold">Tidak dipilih:</span> {nol.join(", ")}
    </p>
  ) : null;
}

function TabelOpsiKecil({ t, padat = false }: { t: TabelPertanyaan; padat?: boolean }) {
  const baris = padat ? t.baris.filter((r) => r.jumlah > 0) : t.baris;
  return (
    // Padat: boleh terbelah antarhalaman (garis tepi diulang, judul menempel pada baris pertama),
    // supaya tidak ada kolom yang terdorong utuh ke halaman berikutnya.
    <div
      className={`rounded-[2mm] border border-paper-muted/30 px-[3mm] py-[2mm] ${padat ? "[box-decoration-break:clone]" : "break-inside-avoid"}`}
    >
      <div className="break-after-avoid break-inside-avoid">
        <p className="text-[8.5pt] leading-snug font-semibold">
          {t.no}. {t.label}
        </p>
        <p className="mb-[1mm] text-[7pt] text-paper-muted">
          {t.n} menjawab{t.jenis === "banyak" ? " · boleh lebih dari satu" : ""}
        </p>
      </div>
      <table className="w-full text-[7.5pt]">
        <tbody>
          {baris.map((r) => (
            <tr key={r.label} className="break-inside-avoid">
              <td className="py-[0.4mm] pr-2">{r.label}</td>
              <td className="py-[0.4mm] text-right tabular-nums">{r.jumlah}</td>
              <td className="w-[13mm] py-[0.4mm] text-right font-semibold tabular-nums">{desimal(r.persen)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      {padat && <TidakDipilih t={t} className="mt-[0.8mm] text-[7pt]" />}
    </div>
  );
}

/**
 * Laporan kuesioner LENGKAP (rahasia): rekap per desa/kelompok, setiap
 * pertanyaan, daftar yang bersedia terlibat (nama & WhatsApp), dan jawaban
 * terbuka beserta nama responden & desa/kelompok (nama orang lain di dalam
 * isian disamarkan). Isian berkata kasar disensor dan tanpa nama. Jawaban
 * yang menyangkut pengurus (`menyangkutPengurus()`) dipisah ke bagian
 * sendiri tanpa nama (koreksi Reno, 12 Des 2026: dimuat di semua tingkat);
 * tingkat daerah bertanda desa, tingkat desa/kelompok tanpa keterangan
 * wilayah supaya penulisnya tidak mudah dikenali. Untuk pengurus berwenang; hanya pengembang yang
 * bisa membukanya (/cetak/kuesioner).
 */
export function LaporanKuesionerLengkap({
  judul,
  baris,
  cakupan,
  opsi,
  tingkatDaerah = false,
  padat = false,
}: {
  judul: string;
  baris: BarisRespons[];
  cakupan: string;
  opsi?: OpsiAnalisis;
  /**
   * Laporan tingkat daerah: masukan tentang pengurus bertanda desa, plus
   * sebaran jawaban per desa & jawaban per responden (`LaporanDaerahRinci`).
   */
  tingkatDaerah?: boolean;
  /** Tata letak padat (data sedikit): pilihan yang tidak dipilih diringkas. */
  padat?: boolean;
}) {
  const a = analisisKuesioner(baris, opsi);
  const periode = a.pertama && a.terakhir ? (tgl(a.pertama) === tgl(a.terakhir) ? tgl(a.pertama) : `${tgl(a.pertama)} – ${tgl(a.terakhir)}`) : "belum ada jawaban";
  const wilayah = rekapPerWilayah(baris);
  const terlibat = daftarTerlibat(baris);
  // Tebengan per kelompok (versi 4): yang butuh barengan & yang siap memberi tebengan.
  const tebengan = new Map<string, { desa: string; kelompok: string; butuh: string[]; siap: string[] }>();
  for (const b of baris) {
    const k = String(b.answers.kendaraan ?? "");
    const butuh = k === "Tidak ada kendaraan, butuh barengan";
    if (!butuh && k !== "Punya kendaraan & siap memberi tebengan teman") continue;
    const desa = namaDesa(b.answers);
    const kelompok = namaKelompok(b.answers);
    const r = tebengan.get(`${desa}|${kelompok}`) ?? { desa, kelompok, butuh: [], siap: [] };
    (butuh ? r.butuh : r.siap).push(String(b.answers.nama ?? "").trim() || "Tanpa nama");
    tebengan.set(`${desa}|${kelompok}`, r);
  }
  const daftarTebengan = [...tebengan.values()].sort(
    (x, y) => x.desa.localeCompare(y.desa) || x.kelompok.localeCompare(y.kelompok, "id", { numeric: true }),
  );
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
  const satuKelompok = a.totalKelompok === 1;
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
        <TombolUnduhPdf />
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
            namanya{tingkatDaerah ? ", serta jawaban lengkap setiap responden" : ""}. Hanya untuk bahan evaluasi pengurus yang berwenang; mohon tidak disebarkan, ditampilkan di layar,
            atau dipakai untuk membandingkan perorangan.
          </span>
        </p>

        <div className="mt-[5mm] grid grid-cols-6 gap-[3mm]">
          <Ubin label="Responden" nilai={a.n.toLocaleString("id-ID")} nada="cukup" ket={
              a.perJenjang.pelajar
                ? `${a.perJenjang.pelajar} pelajar · ${a.perJenjang.mandiri} usia mandiri`
                : a.perKelompok
                  ? `Desa ${a.perKelompok.desa}`
                  : `${a.jumlahDesa} desa`
            }
          />
          <Ubin label="Kelompok terwakili" nilai={`${a.kelompokTerwakili}/${a.totalKelompok}`} nada="cukup" />
          <Ubin label="Hadir rutin" nilai={pr(a.hadirRutin)} nada={nadaRutin(a.hadirRutin)} ket="hampir selalu / sering" />
          <Ubin label="Rata-rata penilaian" nilai={rataNilai == null ? "–" : desimal(rataNilai, 2)} nada={nadaSkala(rataNilai)} ket="dari 5" />
          <Ubin label="Merasa siap menikah" nilai={pr(siap)} nada="cukup" ket="usia mandiri, nilai 4–5" />
          <Ubin label="Bersedia terlibat" nilai={String(terlibat.length)} nada={terlibat.length ? "baik" : "netral"} ket="orang, lihat daftar" />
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
                <td className={`${TD} ${satuKelompok ? "" : "text-paper-muted"}`}>{satuKelompok ? (w.kelompok[0]?.kelompok ?? "-") : "Semua"}</td>
                <SelWilayah r={w.desa} tebal />
              </tr>,
              // Laporan satu kelompok: baris desa sudah sama dengan baris kelompoknya.
              ...(!satuKelompok && (w.kelompok.length > 1 || (w.kelompok[0] && w.kelompok[0].kelompok !== "-"))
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

        <Judul>{no()}. Catatan Asisten KawanKu</Judul>
        <CatatanAsisten temuan={a.catatan} tampilCara={false} tampilTeknis />

        <Judul>{no()}. Rekap setiap pertanyaan</Judul>
        {/* Kolom float (bukan flex/grid): saat dicetak setiap kolom pindah halaman sendiri-sendiri. */}
        <div className="flow-root">
          {susunKolom([...a.profil, ...a.pertanyaan].filter((x) => x.n > 0).sort((x, y) => parseFloat(x.no) - parseFloat(y.no) || x.no.localeCompare(y.no)), 3, padat).map((kolom, i) => (
            <div key={i} className={KOLOM_FLOAT}>
              {kolom.map((t) => (
                <TabelOpsiKecil key={t.key} t={t} padat={padat} />
              ))}
            </div>
          ))}
        </div>
        <table className="mt-[3mm] w-full border-collapse text-[8.5pt] break-inside-avoid">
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
            {[...a.penilaian.filter((s) => s.ringkas.n > 0), ...(a.kesiapan ? [{ ...a.kesiapan, label: "Kesiapan menikah" }] : [])].map((s) => (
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

        {daftarTebengan.length > 0 && (
          <>
            <Judul>{no()}. Tebengan per kelompok</Judul>
            <table className="w-full border-collapse text-[8.5pt]">
              <thead>
                <tr>
                  <th className={TH}>Desa · Kelompok</th>
                  <th className={TH}>Butuh barengan</th>
                  <th className={TH}>Siap memberi tebengan</th>
                </tr>
              </thead>
              <tbody>
                {daftarTebengan.map((r) => (
                  <tr key={`${r.desa}|${r.kelompok}`} className="break-inside-avoid">
                    <td className={`${TD} w-[48mm] font-medium`}>{a.perKelompok ? r.kelompok : `${r.desa} · ${r.kelompok}`}</td>
                    <td className={TD}>{r.butuh.join(", ") || "–"}</td>
                    <td className={TD}>{r.siap.join(", ") || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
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

        {tentangPengurus.length > 0 && (
          <section>
            <Judul>{no()}. Masukan tentang pengurus ({tentangPengurus.length})</Judul>
            <p className="mb-[2mm] rounded-[2mm] border border-paper-waspada/40 bg-paper-waspada-soft px-[4mm] py-[2mm] text-[8pt] text-paper-waspada">
              Jawaban terbuka yang menyangkut pengurus, ditampilkan tanpa nama
              {tingkatDaerah ? "" : " dan tanpa keterangan wilayah"}. Mohon disikapi dengan bijak, tidak dicari
              siapa penulisnya, dan dibahas di tingkat yang tepat.
            </p>
            <table className="w-full border-collapse text-[8.5pt]">
              <tbody>
                {tentangPengurus.map((x) => {
                  const b = peta.get(x.id);
                  return (
                    <tr key={`${x.label}|${x.id}`} className="break-inside-avoid">
                      {tingkatDaerah ? <td className={`${TD} w-[40mm] text-paper-muted`}>{b ? namaDesa(b.answers) : ""}</td> : null}
                      <td className={TD}>{sensorKataKasar(samar(x.teks))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        {tingkatDaerah && (
          <LaporanDaerahRinci
            baris={baris}
            opsi={opsi}
            samar={samar}
            mulai={(() => {
              const m = no();
              no();
              return m;
            })()}
          />
        )}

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
