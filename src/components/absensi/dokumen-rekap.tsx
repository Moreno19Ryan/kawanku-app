import { Sparkles } from "lucide-react";
import { KopDokumen } from "@/components/dokumen/kop-dokumen";
import { LATAR_NADA, LegendaKehadiran, nadaPersen, TEKS_NADA, Ubin } from "@/components/dokumen/warna";
import type { Rekap, Sel } from "@/lib/absensi/rekap";
import { tanggalJam } from "@/lib/waktu";

const LABEL_SEL: Record<Sel, string> = { H: "Hadir", I: "Izin", S: "Sakit", A: "Tidak hadir", "-": "—" };
const WARNA_SEL: Record<Sel, string> = {
  H: "font-semibold text-paper-baik",
  I: "text-paper-aksen",
  S: "text-paper-waspada",
  A: "font-semibold text-paper-bahaya",
  "-": "text-paper-muted/60",
};

function tglKolom(iso: string) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "numeric", timeZone: "Asia/Jakarta" }).format(
    new Date(iso),
  );
}

/**
 * Dokumen rekap absensi (kertas putih, dengan KopDokumen). Dipakai untuk
 * pratinjau di aplikasi dan halaman cetak, supaya hasil cetak sama persis
 * dengan pratinjau.
 */
export function DokumenRekap({ rekap, dicetak }: { rekap: Rekap; dicetak?: string }) {
  const { kolom, baris, total, param } = rekap;
  const perSesi = param.jenis === "sesi";
  const banyakKelompok = new Set(baris.map((b) => b.kelompok)).size > 1;
  const sesiId = kolom[0]?.id;

  return (
    <article className="flex flex-col gap-5 bg-paper text-paper-fg">
      <KopDokumen judul={rekap.judul} keterangan={rekap.keterangan} />

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-5 print:grid-cols-5">
        <Ubin label="Kehadiran" nilai={total.persen === null ? "–" : `${total.persen}%`} nada={nadaPersen(total.persen)} />
        <Ubin label="Hadir" nilai={total.hadir} nada="baik" />
        <Ubin label="Izin" nilai={total.izin} nada="cukup" />
        <Ubin label="Sakit" nilai={total.sakit} nada="waspada" />
        <Ubin label="Tidak hadir" nilai={total.alpa} nada={total.alpa ? "bahaya" : "netral"} />
      </section>
      {!perSesi && <LegendaKehadiran />}

      {rekap.catatan.length > 0 && (
        <section className="rounded-[2mm] bg-paper-aksen-soft px-4 py-3 break-inside-avoid">
          <p className="mb-1.5 flex items-center gap-1.5 text-[9pt] font-semibold text-paper-aksen">
            <Sparkles className="size-3.5" aria-hidden />
            Catatan otomatis
          </p>
          <ul className="list-disc space-y-1 pl-5 text-[9pt] leading-snug">
            {rekap.catatan.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      )}

      {baris.length === 0 ? (
        <p className="text-[10pt] text-paper-muted">Tidak ada peserta untuk rekap ini.</p>
      ) : perSesi ? (
        <table className="w-full border-collapse text-[9pt]">
          <thead>
            <tr className="border-y-2 border-paper-aksen text-left text-paper-aksen">
              <th className="w-8 py-1.5 pr-2">No</th>
              <th className="py-1.5 pr-2">Nama</th>
              <th className="py-1.5 pr-2">Kode</th>
              {banyakKelompok && <th className="py-1.5 pr-2">Kelompok</th>}
              <th className="py-1.5 pr-2">Kategori</th>
              <th className="py-1.5 pr-2">Status</th>
              <th className="py-1.5">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {baris.map((b, i) => (
              <tr key={b.id} className="border-b border-paper-muted/30 break-inside-avoid">
                <td className="py-1 pr-2 text-paper-muted">{i + 1}</td>
                <td className="py-1 pr-2 font-medium">{b.nama}</td>
                <td className="py-1 pr-2 font-mono text-[8pt]">{b.kode}</td>
                {banyakKelompok && <td className="py-1 pr-2">{b.kelompok}</td>}
                <td className="py-1 pr-2">{b.kategori ?? "-"}</td>
                <td className={`py-1 pr-2 ${WARNA_SEL[b.sel[sesiId]]}`}>{LABEL_SEL[b.sel[sesiId]]}</td>
                <td className="py-1 text-paper-muted">{b.ket[sesiId] ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse text-[8pt]">
            <thead>
              <tr className="border-y-2 border-paper-aksen text-paper-aksen">
                <th className="w-7 py-1.5 pr-1 text-left">No</th>
                <th className="py-1.5 pr-2 text-left">Nama</th>
                {banyakKelompok && <th className="py-1.5 pr-2 text-left">Kelompok</th>}
                {kolom.map((k) => (
                  <th key={k.id} title={k.nama} className="px-1 py-1.5 text-center font-semibold whitespace-nowrap">
                    {tglKolom(k.mulai)}
                  </th>
                ))}
                <th className="border-l border-paper-muted/40 px-1 py-1.5 text-center">H</th>
                <th className="px-1 py-1.5 text-center">I</th>
                <th className="px-1 py-1.5 text-center">S</th>
                <th className="px-1 py-1.5 text-center">A</th>
                <th className="px-1 py-1.5 text-right">%</th>
              </tr>
            </thead>
            <tbody>
              {baris.map((b, i) => (
                <tr key={b.id} className="border-b border-paper-muted/30 break-inside-avoid">
                  <td className="py-0.5 pr-1 text-paper-muted">{i + 1}</td>
                  <td className="py-0.5 pr-2 font-medium whitespace-nowrap">{b.nama}</td>
                  {banyakKelompok && <td className="py-0.5 pr-2 whitespace-nowrap">{b.kelompok}</td>}
                  {kolom.map((k) => (
                    <td key={k.id} className={`px-1 py-0.5 text-center ${WARNA_SEL[b.sel[k.id]]}`}>
                      {b.sel[k.id] === "-" ? "·" : b.sel[k.id]}
                    </td>
                  ))}
                  <td className="border-l border-paper-muted/40 px-1 py-0.5 text-center font-semibold">{b.hadir}</td>
                  <td className="px-1 py-0.5 text-center">{b.izin}</td>
                  <td className="px-1 py-0.5 text-center">{b.sakit}</td>
                  <td className="px-1 py-0.5 text-center">{b.alpa}</td>
                  <td className="px-1 py-0.5 text-right">
                    {b.persen == null ? "–" : <span className={`rounded-full px-1 font-semibold ${LATAR_NADA[nadaPersen(b.persen)]}`}>{b.persen}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-paper-fg">
                <td colSpan={banyakKelompok ? 3 : 2} className="py-1 pr-2 font-semibold">
                  Hadir per pertemuan
                </td>
                {kolom.map((k) => (
                  <td key={k.id} className="px-1 py-1 text-center font-semibold">
                    {k.hadir}
                  </td>
                ))}
                <td className="border-l border-paper-muted/40 px-1 py-1 text-center font-semibold">{total.hadir}</td>
                <td className="px-1 py-1 text-center">{total.izin}</td>
                <td className="px-1 py-1 text-center">{total.sakit}</td>
                <td className="px-1 py-1 text-center">{total.alpa}</td>
                <td className={`px-1 py-1 text-right font-semibold ${TEKS_NADA[nadaPersen(total.persen)]}`}>{total.persen ?? "–"}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {!perSesi && kolom.length > 0 && (
        <section className="text-[8pt] text-paper-muted break-inside-avoid">
          <p className="mb-1 font-semibold text-paper-fg">Daftar pertemuan</p>
          <ol className="columns-1 gap-6 sm:columns-2 print:columns-2">
            {kolom.map((k) => (
              <li key={k.id}>
                {tglKolom(k.mulai)}: {k.nama} ({k.hadir}/{k.peserta} hadir)
              </li>
            ))}
          </ol>
        </section>
      )}

      <footer className="flex flex-wrap justify-between gap-2 border-t border-paper-muted/40 pt-2 text-[7.5pt] text-paper-muted">
        <span>
          {perSesi
            ? "Status dari catatan absensi KawanKu (scan kartu, QR layar, atau dicatat admin)."
            : "H hadir · I izin · S sakit · A tidak hadir · · bukan peserta pertemuan itu · % = hadir ÷ pertemuan yang diikuti"}
        </span>
        <span>{dicetak ? `Dicetak ${tanggalJam(dicetak)} · KawanKu` : "KawanKu"}</span>
      </footer>
    </article>
  );
}
