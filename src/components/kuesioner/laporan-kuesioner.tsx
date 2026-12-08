import { CatatanAsisten } from "@/components/asisten/catatan-asisten";
import { TombolCetak } from "@/components/absensi/tombol-cetak";
import { KopDokumen } from "@/components/dokumen/kop-dokumen";
import { TombolLayar } from "@/components/dokumen/tombol-layar";
import { LogoKuesioner } from "@/components/kuesioner/logo-kuesioner";
import { Batang, LATAR_NADA, nadaSkala, Ubin, type Nada } from "@/components/dokumen/warna";
import { analisisKuesioner, type OpsiAnalisis, type StatSkala, type TabelPertanyaan } from "@/lib/kuesioner/analisis";
import type { BarisRespons } from "@/lib/kuesioner/rekap";
import { semuaPertanyaan } from "@/lib/kuesioner/usia-mandiri";
import { desimal } from "@/lib/matematika/statistik";
import { tanggalJam } from "@/lib/waktu";

const pr = (v: number | null) => (v == null ? "–" : `${desimal(v * 100)}%`);
const tgl = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" });

/** Makna warna tiap pilihan (yang tidak tercantum: biru netral). */
const NADA_OPSI: Record<string, Record<string, Nada>> = {
  frekuensi_hadir: { "Hampir selalu": "baik", Sering: "baik", "Kadang-kadang": "cukup", Jarang: "waspada", "Hampir tidak pernah": "bahaya" },
  kenyamanan_unik_pnkb: { "Sangat nyaman": "baik", Nyaman: "baik", "Biasa saja": "cukup", "Kurang nyaman": "waspada", "Tidak nyaman": "bahaya" },
  kesediaan_terlibat: { "Mau jadi panitia event muda-mudi": "baik", "Mau menyumbang ide": "baik" },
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

/** Warna segmen sebaran nilai 1..5 (merah → hijau). */
const SEGMEN = ["bg-paper-bahaya", "bg-paper-waspada", "bg-paper-muted/50", "bg-paper-aksen", "bg-paper-baik"];

// ---------------------------------------------------------------------
// Kerangka slide (A4 mendatar 297 × 210 mm; di layar penuh diperbesar)
// ---------------------------------------------------------------------

function Slide({ judul, sub, no, total, children }: { judul: string; sub: string; no: number; total: number; children: React.ReactNode }) {
  return (
    <div data-slide className="break-after-page last:break-after-auto [:fullscreen_&]:flex [:fullscreen_&]:h-dvh [:fullscreen_&]:snap-start [:fullscreen_&]:items-center [:fullscreen_&]:justify-center">
      <section className="mx-auto flex h-[210mm] w-[297mm] shrink-0 flex-col overflow-hidden bg-paper px-[11mm] py-[9mm] text-paper-fg shadow-sm [zoom:var(--skala,1)] print:shadow-none">
        <header className="mb-[5mm] flex items-center gap-3 border-b-2 border-paper-aksen pb-[3mm]">
          <div className="min-w-0 flex-1">
            <h2 className="text-[18pt] leading-tight font-bold text-paper-aksen">{judul}</h2>
            <p className="text-[8.5pt] text-paper-muted">{sub}</p>
          </div>
          <p className="text-[8pt] text-paper-muted tabular-nums">
            {no}/{total}
          </p>
          <LogoKuesioner tinggi={26} />
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-[4mm]">{children}</div>
      </section>
    </div>
  );
}

function Panel({ judul, ket, children, className = "" }: { judul: string; ket?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex min-h-0 flex-col overflow-hidden rounded-[2.5mm] border border-paper-muted/30 px-[4mm] py-[3mm] ${className}`}>
      <p className="text-[12pt] leading-snug font-semibold">{judul}</p>
      {ket ? <p className="mb-[2.5mm] text-[8.5pt] text-paper-muted">{ket}</p> : <div className="mb-[1.5mm]" />}
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}

/** Grafik batang mendatar ringkas untuk satu pertanyaan pilihan. */
function GrafikOpsi({ t, maks = 8 }: { t: TabelPertanyaan; maks?: number }) {
  const baris = t.baris.filter((r) => r.jumlah > 0 || t.jenis === "pilihan").slice(0, maks);
  return (
    <ul className="flex flex-col gap-[2.6mm] text-[10.5pt]">
      {baris.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_17mm] items-center gap-2">
          <span className="truncate" title={r.label}>
            {r.label}
          </span>
          <Batang tebal persen={r.persen} nada={nadaOpsi(t.key, r.label)} />
          <span className="text-right font-semibold tabular-nums">
            {desimal(r.persen)}%<span className="ml-1 text-[8pt] font-normal text-paper-muted">{r.jumlah}</span>
          </span>
        </li>
      ))}
      {baris.length === 0 && <li className="text-paper-muted">Belum ada jawaban.</li>}
    </ul>
  );
}

const ketOpsi = (t: TabelPertanyaan) => `${t.n} menjawab${t.jenis === "banyak" ? " · boleh lebih dari satu pilihan" : ""}`;

/** Satu baris skala 1–5: rata-rata berwarna + sebaran bertumpuk. */
function BarisSkala({ s }: { s: StatSkala }) {
  const n = s.ringkas.n || 1;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_16mm_55mm] items-center gap-2 text-[10.5pt]">
      <span className="leading-snug">{s.label}</span>
      <span className="text-right">
        {s.ringkas.rataRata == null ? (
          "–"
        ) : (
          <span className={`rounded-full px-1.5 py-px font-semibold tabular-nums ${LATAR_NADA[nadaSkala(s.ringkas.rataRata)]}`}>
            {desimal(s.ringkas.rataRata, 2)}
          </span>
        )}
      </span>
      <span className="flex h-[4mm] overflow-hidden rounded-full bg-paper-muted/15">
        {s.sebaran.map((j, i) => (
          <span key={i} className={`${SEGMEN[i]} h-full`} style={{ width: `${(j / n) * 100}%` }} title={`Nilai ${i + 1}: ${j}`} />
        ))}
      </span>
    </li>
  );
}

function LegendaSkala() {
  return (
    <p className="mt-[3mm] flex flex-wrap items-center gap-x-3 text-[8.5pt] text-paper-muted">
      {["1", "2", "3", "4", "5"].map((v, i) => (
        <span key={v} className="inline-flex items-center gap-1">
          <span className={`inline-block size-[2.2mm] rounded-full ${SEGMEN[i]}`} aria-hidden />
          nilai {v}
        </span>
      ))}
    </p>
  );
}

// ---------------------------------------------------------------------
// Laporan
// ---------------------------------------------------------------------

const ISIAN_KOSONG = /^(-+|\.+|tidak ada\.?|belum ada\.?|gak ada|ga ada|tidak|belum|opsional|bingung|apa ya)$/i;

/**
 * Laporan hasil kuesioner berbentuk slide A4 mendatar, berwarna: bisa
 * dicetak/disimpan PDF atau ditampilkan di layar (proyektor) untuk
 * pemateri, peserta, pengurus, dan panitia. Hanya angka gabungan; tanpa
 * nama & nomor WhatsApp. Dipakai /cetak/kuesioner/[slug].
 */
export function LaporanKuesioner({
  judul,
  baris,
  cakupan = "Daerah Bekasi Timur · semua desa & kelompok",
  opsi,
}: {
  judul: string;
  baris: BarisRespons[];
  /** Wilayah yang dicakup laporan (judul kecil di setiap slide). */
  cakupan?: string;
  opsi?: OpsiAnalisis;
}) {
  const a = analisisKuesioner(baris, opsi);
  const periode = a.pertama && a.terakhir ? (tgl(a.pertama) === tgl(a.terakhir) ? tgl(a.pertama) : `${tgl(a.pertama)} – ${tgl(a.terakhir)}`) : "belum ada jawaban";
  const t = (key: string) => a.pertanyaan.find((x) => x.key === key) ?? a.profil.find((x) => x.key === key);
  const terwakili = a.totalKelompok ? a.kelompokTerwakili / a.totalKelompok : 0;
  // Laporan satu kelompok: panel asal desa/kelompok hanya berisi satu batang, jadi tidak ditampilkan.
  const satuWilayah = a.totalKelompok === 1 && a.jumlahDesa <= 1;
  const siap = a.kesiapan?.ringkas.n ? (a.kesiapan.sebaran[3] + a.kesiapan.sebaran[4]) / a.kesiapan.ringkas.n : null;
  const suara = a.teksBebas.find((s) => s.label.startsWith("Satu hal"));
  // Isian kosong ("-", "Tidak ada") tidak ikut dikutip di layar.
  const kutipan = suara?.isi.filter((x) => x.teks.trim().length >= 4 && !ISIAN_KOSONG.test(x.teks.trim())) ?? [];
  const nomor = (key: string) => semuaPertanyaan().find((p) => p.key === key)?.no ?? "";
  const adaKey = (key: string) => (t(key)?.n ?? 0) > 0;
  // Slide jenjang hanya muncul bila ada respondennya (laporan menyesuaikan isian).
  const adaPelajar = a.perJenjang.pelajar > 0 && adaKey("waktu_hp");
  const adaMandiri = a.perJenjang.mandiri > 0;
  // Profil muballigh & pendidikan (versi 4): hanya pertanyaan yang sudah ada jawabannya.
  const kunciProfil = ["status_muballigh", "pernah_tugas", "status_sarjana", "jurusan", "gelar"].filter(adaKey);
  const URUTAN_SLIDE = ["ringkas", "catatan", ...(kunciProfil.length ? ["profil"] : []), "hadir", "format", ...(adaPelajar ? ["pelajar"] : []), ...(adaMandiri ? ["mandiri"] : []), "peran", "suara"];
  const noSlide = (id: string) => URUTAN_SLIDE.indexOf(id) + 1;
  const TOTAL = URUTAN_SLIDE.length;
  const panelNilai = () => (
    <Panel judul={`${nomor("penilaian_pengajian")}. Nilai pengajian kelompok`} ket="Rata-rata dari 5 dan sebaran nilainya">
      <ul className="flex flex-col gap-[3.5mm]">
        {a.penilaian
          .filter((s) => s.ringkas.n > 0)
          .map((s) => (
            <BarisSkala key={s.key} s={s} />
          ))}
      </ul>
      <LegendaSkala />
    </Panel>
  );
  const sub = `${judul} · ${cakupan} · ${periode} · ${a.n.toLocaleString("id-ID")} responden`;

  const panelOpsi = (key: string, maks?: number) => {
    const x = t(key);
    return x ? (
      <Panel judul={`${x.no}. ${x.label}`} ket={ketOpsi(x)}>
        <GrafikOpsi t={x} maks={maks} />
      </Panel>
    ) : null;
  };

  return (
    <div className="flex flex-col gap-6">
      <style>{`@page { size: A4 landscape; margin: 0; }`}</style>
      <div className="mx-auto flex w-full max-w-[297mm] flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-paper-muted">
          Pratinjau {TOTAL} slide A4 mendatar. &ldquo;Tampilkan di layar&rdquo; untuk proyektor (pindah slide dengan tombol panah,
          keluar dengan Esc), atau &ldquo;Cetak&rdquo; lalu &ldquo;Simpan sebagai PDF&rdquo;.
        </p>
        <div className="flex gap-2">
          <TombolLayar target="slide-kuesioner" />
          <TombolCetak />
        </div>
      </div>

      <div
        id="slide-kuesioner"
        className="flex flex-col gap-6 overflow-x-auto print:block print:gap-0 print:overflow-visible [&:fullscreen]:snap-y [&:fullscreen]:snap-mandatory [&:fullscreen]:gap-0 [&:fullscreen]:overflow-y-auto [&:fullscreen]:bg-paper-fg"
      >
        {/* 1. Ringkasan */}
        <div data-slide className="break-after-page last:break-after-auto [:fullscreen_&]:flex [:fullscreen_&]:h-dvh [:fullscreen_&]:snap-start [:fullscreen_&]:items-center [:fullscreen_&]:justify-center">
          <section className="mx-auto flex h-[210mm] w-[297mm] shrink-0 flex-col gap-[5mm] overflow-hidden bg-paper px-[11mm] py-[9mm] text-paper-fg shadow-sm [zoom:var(--skala,1)] print:shadow-none">
            <KopDokumen judul="Laporan Ringkas Hasil Kuesioner" keterangan={`${judul} · ${cakupan} · ${periode}`} logoKustom={<LogoKuesioner tinggi={40} />} logoKanan />
            <div className="grid grid-cols-5 gap-[3mm]">
              <Ubin label="Responden" nilai={a.n.toLocaleString("id-ID")} nada="cukup" ket={
                  a.perJenjang.pelajar
                    ? `${a.perJenjang.pelajar} pelajar · ${a.perJenjang.mandiri} usia mandiri`
                    : a.perKelompok
                      ? `Desa ${a.perKelompok.desa}`
                      : `dari ${a.jumlahDesa} desa`
                }
              />
              <Ubin
                label="Kelompok terwakili"
                nilai={`${a.kelompokTerwakili}/${a.totalKelompok}`}
                nada={terwakili >= 0.75 ? "baik" : terwakili >= 0.4 ? "cukup" : "waspada"}
                ket={`${Math.round(terwakili * 100)}% kelompok`}
              />
              <Ubin
                label="Hadir rutin"
                nilai={pr(a.hadirRutin)}
                nada={a.hadirRutin == null ? "netral" : a.hadirRutin >= 0.6 ? "baik" : a.hadirRutin >= 0.4 ? "waspada" : "bahaya"}
                ket="hampir selalu atau sering"
              />
              <Ubin
                label="Rata-rata penilaian pengajian"
                nilai={(() => {
                  const r = a.penilaian.map((p) => p.ringkas.rataRata).filter((v): v is number => v != null);
                  return r.length ? desimal(r.reduce((x, y) => x + y, 0) / r.length, 2) : "–";
                })()}
                nada={nadaSkala(
                  (() => {
                    const r = a.penilaian.map((p) => p.ringkas.rataRata).filter((v): v is number => v != null);
                    return r.length ? r.reduce((x, y) => x + y, 0) / r.length : null;
                  })(),
                )}
                ket="dari 5, empat aspek"
              />
              <Ubin label="Merasa siap menikah" nilai={pr(siap)} nada={siap == null ? "netral" : siap >= 0.5 ? "baik" : "cukup"} ket="usia mandiri, nilai 4–5" />
            </div>
            <div className={`grid min-h-0 flex-1 gap-[4mm] ${satuWilayah ? "grid-cols-2" : "grid-cols-3"}`}>
              {satuWilayah ? null : a.perKelompok ? (
                <Panel judul="Kelompok yang mengisi" ket={`${a.perKelompok.kelompok.filter((k) => k.jumlah > 0).length} dari ${a.perKelompok.kelompok.length} kelompok`}>
                  <ul className="flex flex-col gap-[2.6mm] text-[10.5pt]">
                    {a.perKelompok.kelompok.map((k) => (
                      <li key={k.kelompok} className="grid grid-cols-[minmax(0,1fr)_34mm_10mm] items-center gap-2">
                        <span className={`truncate ${k.jumlah ? "" : "text-paper-muted"}`}>{k.kelompok}</span>
                        <Batang tebal persen={a.n ? (k.jumlah / a.n) * 100 : 0} />
                        <span className="text-right font-semibold tabular-nums">{k.jumlah}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              ) : (
                <Panel judul="Asal desa" ket={`${a.jumlahDesa} desa`}>
                  <ul className="flex flex-col gap-[2.6mm] text-[10.5pt]">
                    {a.wilayah.slice(0, 11).map((w) => (
                      <li key={w.desa} className="grid grid-cols-[minmax(0,1fr)_34mm_10mm] items-center gap-2">
                        <span className="truncate">{w.desa}</span>
                        <Batang tebal persen={a.n ? (w.jumlah / a.n) * 100 : 0} />
                        <span className="text-right font-semibold tabular-nums">{w.jumlah}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
              <div className="flex min-h-0 flex-col gap-[4mm]">
                {panelOpsi("usia")}
                {panelOpsi("jenis_kelamin")}
              </div>
              {panelOpsi("kegiatan")}
            </div>
          </section>
        </div>

        {/* 2. Catatan Asisten */}
        <Slide judul="Catatan Asisten KawanKu" sub={sub} no={noSlide("catatan")} total={TOTAL}>
          <CatatanAsisten kolom maks={4} tampilCara={false} temuan={a.catatan} />
        </Slide>

        {/* Profil muballigh & pendidikan (hanya bila ada jawabannya) */}
        {kunciProfil.length > 0 && (
          <Slide judul="Profil muballigh & pendidikan" sub={sub} no={noSlide("profil")} total={TOTAL}>
            {kunciProfil.length === 5 ? (
              // Lengkap 5 panel: dua baris dengan lebar sendiri-sendiri (label status & jurusan panjang).
              <div className="flex min-h-0 flex-1 flex-col gap-[4mm]">
                <div className="grid min-h-0 flex-1 grid-cols-[2fr_1fr_1.3fr] gap-[4mm]">
                  {kunciProfil.slice(0, 3).map((k) => (
                    <div key={k} className="flex min-h-0 flex-col">
                      {panelOpsi(k)}
                    </div>
                  ))}
                </div>
                <div className="grid min-h-0 flex-1 grid-cols-2 gap-[4mm]">
                  {kunciProfil.slice(3).map((k) => (
                    <div key={k} className="flex min-h-0 flex-col">
                      {panelOpsi(k, 8)}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className={`grid min-h-0 flex-1 gap-[4mm] ${kunciProfil.length === 3 ? "grid-cols-3" : "grid-cols-2"} ${kunciProfil.length > 3 ? "grid-rows-2" : ""}`}>
                {kunciProfil.map((k) => (
                  <div key={k} className="flex min-h-0 flex-col">
                    {panelOpsi(k, k === "jurusan" || k === "gelar" ? 8 : undefined)}
                  </div>
                ))}
              </div>
            )}
          </Slide>
        )}

        {/* 3. Kehadiran */}
        <Slide judul="Kehadiran pengajian" sub={sub} no={noSlide("hadir")} total={TOTAL}>
          {adaKey("kendaraan") ? (
            <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-[4mm]">
              {panelOpsi("frekuensi_hadir")}
              <div className="row-span-2 flex min-h-0 flex-col">{panelOpsi("kendala_hadir")}</div>
              {panelOpsi("teman_sebaya")}
              {panelOpsi("dukungan_orang_tua")}
              {panelOpsi("kendaraan")}
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-[4mm]">
              {panelOpsi("frekuensi_hadir")}
              {panelOpsi("kendala_hadir")}
              {adaKey("teman_sebaya") ? panelOpsi("teman_sebaya") : panelOpsi("waktu_memungkinkan")}
              {adaKey("dukungan_orang_tua") ? panelOpsi("dukungan_orang_tua") : panelOpsi("format_diminati")}
            </div>
          )}
        </Slide>

        {/* 4. Waktu, format & penilaian (waktu & format pindah ke sini bila slide 3 memuat pertanyaan baru) */}
        <Slide judul="Waktu, format & penilaian pengajian" sub={sub} no={noSlide("format")} total={TOTAL}>
          {adaKey("teman_sebaya") ? (
            <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-[4mm]">
              {panelOpsi("waktu_memungkinkan")}
              <div className="col-start-2 row-span-2 row-start-1 flex min-h-0 flex-col">{panelNilai()}</div>
              {panelOpsi("format_diminati")}
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-[4mm]">{panelNilai()}</div>
          )}
        </Slide>

        {/* Keseharian usia pelajar (hanya bila ada responden pelajar) */}
        {adaPelajar && (
          <Slide judul="Keseharian usia pelajar" sub={`${sub} · ${a.perJenjang.pelajar} pelajar`} no={noSlide("pelajar")} total={TOTAL}>
            <div className={`grid min-h-0 flex-1 grid-rows-2 gap-[4mm] ${adaKey("kendala_asrama") ? "grid-cols-3" : "grid-cols-2"}`}>
              {panelOpsi("shalat_tepat_waktu")}
              {panelOpsi("waktu_hp")}
              {adaKey("kendala_asrama") && <div className="row-span-2 flex min-h-0 flex-col">{panelOpsi("kendala_asrama")}</div>}
              {panelOpsi("tantangan_pelajar")}
              {panelOpsi("dukungan_pelajar")}
            </div>
          </Slide>
        )}

        {/* Kesiapan menikah usia mandiri (hanya bila ada responden usia mandiri) */}
        {adaMandiri && (
          <Slide judul="Kesiapan menikah usia mandiri" sub={`${sub} · ${a.perJenjang.mandiri} usia mandiri`} no={noSlide("mandiri")} total={TOTAL}>
            <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-[4mm]">
              <Panel judul={`${nomor("kesiapan_diri")}. Kesiapan menikah`} ket="1 = belum siap, 5 = sangat siap">
                {a.kesiapan && (
                  <ul className="mb-[3mm]">
                    <BarisSkala s={{ ...a.kesiapan, label: "Kesiapan diri" }} />
                  </ul>
                )}
                {t("target_menikah") && (
                  <>
                    <p className="mb-[2mm] text-[10.5pt] font-semibold">Target menikah</p>
                    <GrafikOpsi t={t("target_menikah")!} />
                  </>
                )}
              </Panel>
              {panelOpsi("tantangan_menikah")}
              {panelOpsi("dukungan_dibutuhkan")}
              {panelOpsi("kenyamanan_unik_pnkb")}
            </div>
          </Slide>
        )}

        {/* Peran muda-mudi */}
        <Slide judul="Peran muda-mudi" sub={sub} no={noSlide("peran")} total={TOTAL}>
          <div className="grid min-h-0 flex-1 grid-cols-[3fr_2fr] gap-[4mm]">
            <Panel
              judul={`${nomor("keahlian")}. Skill / keahlian yang dikuasai`}
              ket={`${a.keahlian.responden} responden mengisi; yang sama digabung`}
            >
              {a.keahlian.isi.length ? (
                <ul className="flex flex-wrap gap-[2mm] text-[11pt]">
                  {a.keahlian.isi.slice(0, 40).map((k) => (
                    <li key={k.teks} className="rounded-full bg-paper-baik-soft px-[3mm] py-[1mm]">
                      {k.teks}
                      {k.jumlah > 1 && <span className="ml-1 text-[8.5pt] font-semibold text-paper-baik">{k.jumlah}×</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[9pt] text-paper-muted">Belum ada isian.</p>
              )}
            </Panel>
            {panelOpsi("kesediaan_terlibat")}
          </div>
        </Slide>

        {/* 6. Suara muda-mudi & penutup */}
        <Slide judul="Suara muda-mudi" sub={sub} no={noSlide("suara")} total={TOTAL}>
          <Panel
            judul={`${nomor("satu_perubahan")}. Satu hal yang paling ingin diubah`}
            ket={`${suara?.total ?? 0} jawaban terbuka, dikutip tanpa nama (nama yang tertulis disamarkan); yang sama digabung`}
            className="flex-1"
          >
            {kutipan.length ? (
              <ul
                className={`gap-[4mm] leading-snug ${
                  // Sedikit kutipan (laporan desa/kelompok): huruf lebih besar supaya slide tetap penuh & mudah dibaca.
                  kutipan.length <= 4 ? "columns-2 text-[14pt]" : kutipan.length <= 9 ? "columns-3 text-[12.5pt]" : "columns-3 text-[10.5pt]"
                }`}
              >
                {kutipan.slice(0, 18).map((x) => (
                  <li key={x.teks} className="mb-[3mm] break-inside-avoid rounded-[2mm] bg-paper-aksen-soft px-[3.5mm] py-[2.2mm]">
                    &ldquo;{x.teks.length > 160 ? `${x.teks.slice(0, 157).trimEnd()}…` : x.teks}&rdquo;
                    {x.jumlah > 1 && <span className="ml-1 text-[8.5pt] font-semibold text-paper-aksen">{x.jumlah}×</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[9pt] text-paper-muted">Belum ada jawaban terbuka.</p>
            )}
          </Panel>
          <footer className="grid shrink-0 grid-cols-[1fr_auto] items-end gap-[6mm] rounded-[2.5mm] bg-paper-aksen-soft px-[5mm] py-[3mm]">
            <div>
              <p className="text-[11pt] font-semibold text-paper-aksen">
                Alhamdulillah Jazakumullahu Khoiro kepada seluruh muda-mudi yang sudah mengisi.
              </p>
              <p className="mt-[1mm] text-[7.5pt] leading-snug text-paper-muted">
                Angka gabungan saja; nama dan nomor WhatsApp tidak ditampilkan. Persentase dari responden yang menjawab
                pertanyaan itu; responden mengisi sukarela. Warna: hijau baik, biru cukup/netral, oranye perlu perhatian,
                merah perlu tindakan.
              </p>
            </div>
            <p className="text-right text-[7.5pt] whitespace-nowrap text-paper-muted">
              Disusun otomatis oleh KawanKu
              <br />
              {tanggalJam(new Date().toISOString())}
            </p>
          </footer>
        </Slide>
      </div>
    </div>
  );
}
