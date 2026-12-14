import { nadaSkala, LATAR_NADA } from "@/components/dokumen/warna";
import { analisisKuesioner, menyangkutPengurus, type OpsiAnalisis, type TabelPertanyaan } from "@/lib/kuesioner/analisis";
import { namaDesa, namaKelompok, type BarisRespons } from "@/lib/kuesioner/rekap";
import { LANGKAH, type Jawaban, type Pertanyaan } from "@/lib/kuesioner/usia-mandiri";
import { desimal } from "@/lib/matematika/statistik";
import { adaKataKasar, sensorKataKasar } from "@/lib/teks/kata-kasar";
import { rapikanNamaOrang } from "@/lib/teks/nama";

/**
 * Bagian tambahan laporan lengkap TINGKAT DAERAH saja (Reno, 14 Des 2026):
 * seluruh data tercantum jelas, yaitu sebaran setiap jawaban per desa dan
 * jawaban lengkap per responden. Laporan desa/kelompok tidak memuatnya.
 *
 * Jawaban terbuka yang menyangkut pengurus tetap tidak ditautkan ke nama
 * (dimuat tanpa nama di bagian Masukan tentang pengurus); kata kasar disensor;
 * nama orang lain di dalam isian disamarkan (`samar`).
 */

const TH = "border-b border-paper-muted/40 bg-paper-aksen-soft px-[1.4mm] py-[0.9mm] text-left font-semibold";
const TD = "border-b border-paper-muted/20 px-[1.4mm] py-[0.7mm] align-top";
const jam = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const teks = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

type PertanyaanIsi = Exclude<Pertanyaan, { jenis: "wilayah" }>;

function Judul({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-[7mm] mb-[3mm] border-l-[1.5mm] border-paper-aksen pl-[3mm] text-[12.5pt] font-bold text-paper-aksen break-after-avoid">
      {children}
    </h2>
  );
}

/** Urut desa → kelompok → nama. */
function urutWilayah(baris: BarisRespons[]): BarisRespons[] {
  return [...baris].sort(
    (x, y) =>
      namaDesa(x.answers).localeCompare(namaDesa(y.answers)) ||
      namaKelompok(x.answers).localeCompare(namaKelompok(y.answers), "id", { numeric: true }) ||
      rapikanNamaOrang(x.answers.nama).localeCompare(rapikanNamaOrang(y.answers.nama)),
  );
}

// ---------------------------------------------------------------------
// Sebaran jawaban per desa
// ---------------------------------------------------------------------

function TabelSebaranDesa({ t, desa, perDesa }: { t: TabelPertanyaan; desa: string[]; perDesa: Map<string, Map<string, TabelPertanyaan>> }) {
  return (
    <div className="mb-[4mm] break-inside-avoid">
      <p className="mb-[1mm] text-[9pt] font-semibold break-after-avoid">
        {t.no}. {t.label}
        <span className="font-normal text-paper-muted">
          {" "}
          · {t.n} menjawab{t.jenis === "banyak" ? " · boleh lebih dari satu" : ""}
        </span>
      </p>
      <table className="w-full table-fixed border-collapse text-[7pt]">
        <thead>
          <tr>
            <th className={`${TH} w-[58mm]`}>Jawaban</th>
            {desa.map((d) => (
              <th key={d} className={`${TH} text-right [overflow-wrap:anywhere]`}>
                {d.replace(/\//g, "/\u200b")}
                <span className="block font-normal text-paper-muted">n={perDesa.get(d)?.get(t.key)?.n ?? 0}</span>
              </th>
            ))}
            <th className={`${TH} text-right [overflow-wrap:anywhere]`}>
              Semua desa
              <span className="block font-normal text-paper-muted">n={t.n}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {t.baris.map((r) => (
            <tr key={r.label} className="break-inside-avoid">
              <td className={TD}>{r.label}</td>
              {desa.map((d) => {
                const x = perDesa.get(d)?.get(t.key)?.baris.find((b) => b.label === r.label);
                return (
                  <td key={d} className={`${TD} text-right tabular-nums`}>
                    {x && x.jumlah ? (
                      <>
                        {x.jumlah} <span className="text-paper-muted">({desimal(x.persen)}%)</span>
                      </>
                    ) : (
                      <span className="text-paper-muted">–</span>
                    )}
                  </td>
                );
              })}
              <td className={`${TD} text-right font-semibold tabular-nums whitespace-nowrap`}>
                {r.jumlah} <span className="font-normal text-paper-muted">({desimal(r.persen)}%)</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SebaranPerDesa({ baris, opsi }: { baris: BarisRespons[]; opsi?: OpsiAnalisis }) {
  const semua = analisisKuesioner(baris, opsi);
  const desa = [...new Set(baris.map((b) => namaDesa(b.answers)))].sort((x, y) => x.localeCompare(y));
  const analisisDesa = new Map(desa.map((d) => [d, analisisKuesioner(baris.filter((b) => namaDesa(b.answers) === d), opsi)]));
  const perDesa = new Map(
    [...analisisDesa].map(([d, a]) => [d, new Map([...a.profil, ...a.pertanyaan].map((t) => [t.key, t]))]),
  );
  const daftar = [...semua.profil, ...semua.pertanyaan]
    .filter((t) => t.n > 0)
    .sort((x, y) => parseFloat(x.no) - parseFloat(y.no) || x.no.localeCompare(y.no));
  const skala = [...semua.penilaian.filter((s) => s.ringkas.n > 0), ...(semua.kesiapan ? [{ ...semua.kesiapan, label: "Kesiapan menikah" }] : [])];

  return (
    <>
      <p className="mb-[3mm] text-[8pt] text-paper-muted">
        Setiap sel: jumlah responden (persen dari yang menjawab pertanyaan itu di desa tersebut). n = jumlah yang menjawab.
      </p>
      {daftar.map((t) => (
        <TabelSebaranDesa key={t.key} t={t} desa={desa} perDesa={perDesa} />
      ))}
      {skala.length > 0 && (
        <div className="break-inside-avoid">
          <p className="mb-[1mm] text-[9pt] font-semibold">Penilaian (rata-rata 1–5) per desa</p>
          <table className="w-full table-fixed border-collapse text-[7pt]">
            <thead>
              <tr>
                <th className={`${TH} w-[58mm]`}>Aspek</th>
                {desa.map((d) => (
                  <th key={d} className={`${TH} text-right [overflow-wrap:anywhere]`}>
                    {d.replace(/\//g, "/\u200b")}
                  </th>
                ))}
                <th className={`${TH} text-right [overflow-wrap:anywhere]`}>Semua desa</th>
              </tr>
            </thead>
            <tbody>
              {skala.map((s) => (
                <tr key={s.key} className="break-inside-avoid">
                  <td className={TD}>{s.label}</td>
                  {desa.map((d) => {
                    const a = analisisDesa.get(d)!;
                    const v = (s.key === semua.kesiapan?.key ? a.kesiapan : a.penilaian.find((p) => p.key === s.key))?.ringkas.rataRata ?? null;
                    return (
                      <td key={d} className={`${TD} text-right tabular-nums`}>
                        {v == null ? <span className="text-paper-muted">–</span> : <Nilai v={v} />}
                      </td>
                    );
                  })}
                  <td className={`${TD} text-right tabular-nums`}>{s.ringkas.rataRata == null ? "–" : <Nilai v={s.ringkas.rataRata} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Nilai({ v }: { v: number }) {
  return <span className={`rounded-full px-1.5 py-px font-semibold ${LATAR_NADA[nadaSkala(v)]}`}>{desimal(v, 2)}</span>;
}

// ---------------------------------------------------------------------
// Jawaban per responden
// ---------------------------------------------------------------------

/** Isi jawaban satu pertanyaan untuk ditampilkan; kosong = tidak dijawab. */
function isiJawaban(p: PertanyaanIsi, j: Jawaban, samar: (t: string) => string): { isi: string; redup?: boolean } | null {
  const v = j[p.key];
  if (p.jenis === "matriks") {
    const m = (v ?? {}) as Record<string, unknown>;
    const isi = p.baris.filter((r) => Number(m[r.nilai])).map((r) => `${r.label}: ${m[r.nilai]}`);
    return isi.length ? { isi: isi.join(" · ") } : null;
  }
  if (p.jenis === "skala") return Number(v) ? { isi: `${v} dari 5` } : null;
  if (p.jenis === "banyak") {
    const pilih = Array.isArray(v) ? v.map(teks).filter(Boolean) : [];
    if (!pilih.length) return null;
    const lain = teks(j[`${p.key}_lainnya`]).trim();
    return { isi: pilih.join(", ") + (lain ? ` (lainnya: ${sensorKataKasar(samar(lain))})` : "") };
  }
  const t = teks(v).trim();
  if (!t) return null;
  if (p.jenis === "teks") {
    if (menyangkutPengurus(t)) return { isi: "Menyangkut pengurus: dimuat tanpa nama di bagian Masukan tentang pengurus.", redup: true };
    if (adaKataKasar(t)) return { isi: "Memuat kata kasar: dimuat tanpa nama (disensor) di bagian Jawaban terbuka.", redup: true };
    return { isi: samar(t) };
  }
  return { isi: t };
}

/** Pertanyaan yang sudah tampil di kepala kartu. */
const DI_KEPALA = new Set(["nama", "usia", "jenis_kelamin", "kegiatan"]);

function KartuResponden({ b, no, samar }: { b: BarisRespons; no: number; samar: (t: string) => string }) {
  const j = b.answers;
  const bagian = LANGKAH.map((l) => ({
    l,
    isi: l.pertanyaan
      .filter((p): p is PertanyaanIsi => p.jenis !== "wilayah" && !DI_KEPALA.has(p.key))
      .map((p) => ({ p, x: isiJawaban(p, j, samar) }))
      .filter((r): r is { p: PertanyaanIsi; x: { isi: string; redup?: boolean } } => r.x != null),
  })).filter((g) => g.isi.length);
  const wa = teks(j.whatsapp);

  return (
    <article className="break-inside-avoid rounded-[2mm] border border-paper-muted/30">
      <header className="flex flex-wrap items-baseline gap-x-[4mm] gap-y-[0.5mm] rounded-t-[2mm] bg-paper-aksen-soft px-[3mm] py-[1.5mm] text-[8pt]">
        <span className="font-semibold text-paper-aksen tabular-nums">#{no}</span>
        <span className="text-[9.5pt] font-bold">{rapikanNamaOrang(j.nama) || "Tanpa nama"}</span>
        <span>
          {namaDesa(j)} · {namaKelompok(j)}
        </span>
        <span className="text-paper-muted">{[teks(j.jenis_kelamin), teks(j.usia) && `${teks(j.usia)} th`, teks(j.kegiatan)].filter(Boolean).join(" · ")}</span>
        {wa ? <span className="tabular-nums">WA {wa}</span> : null}
        <span className="ml-auto text-paper-muted tabular-nums">dikirim {jam(b.created_at)}</span>
      </header>
      <div className="grid grid-cols-3 gap-x-[4mm] gap-y-[1.2mm] px-[3mm] py-[2mm] text-[7.5pt] leading-snug">
        {bagian.flatMap(({ l, isi }) =>
          isi.map(({ p, x }, i) => (
            <div key={p.key} className="min-w-0">
              <p className="text-[6.5pt] text-paper-muted">
                {i === 0 ? <b className="text-paper-aksen">{l.id} · </b> : null}
                {p.no}. {p.label}
              </p>
              <p className={`break-words ${x.redup ? "text-paper-muted italic" : ""}`}>{x.isi}</p>
            </div>
          )),
        )}
      </div>
    </article>
  );
}

/**
 * Bagian rinci laporan lengkap tingkat daerah. `mulai` = nomor bagian
 * pertama (melanjutkan penomoran laporan).
 */
export function LaporanDaerahRinci({
  baris,
  opsi,
  samar,
  mulai,
}: {
  baris: BarisRespons[];
  opsi?: OpsiAnalisis;
  samar: (t: string) => string;
  mulai: number;
}) {
  const urut = urutWilayah(baris);
  return (
    <>
      <Judul>{mulai}. Sebaran jawaban per desa</Judul>
      <SebaranPerDesa baris={baris} opsi={opsi} />

      <Judul>
        {mulai + 1}. Jawaban per responden ({urut.length} orang)
      </Judul>
      <p className="mb-[3mm] text-[8pt] text-paper-muted">
        Urut desa, kelompok, lalu nama. Hanya pertanyaan yang dijawab yang dicantumkan (pertanyaan menyesuaikan jenjang).
        Isian yang digabungkan dari orang yang sama ditampilkan sekali. Jawaban yang menyangkut pengurus atau memuat kata kasar
        tidak dicantumkan di sini supaya penulisnya tidak dikenali.
      </p>
      <div className="flex flex-col gap-[2.5mm]">
        {urut.map((b, i) => (
          <KartuResponden key={b.id} b={b} no={i + 1} samar={samar} />
        ))}
      </div>
    </>
  );
}
