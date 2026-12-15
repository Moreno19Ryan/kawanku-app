import { CircleCheck, Lightbulb, Sparkles, TriangleAlert, type LucideIcon } from "lucide-react";
import type { NadaCatatan, Temuan } from "@/lib/asisten/catatan";

const KELOMPOK: { nada: NadaCatatan; judul: string; Ikon: LucideIcon; kotak: string; kepala: string }[] = [
  { nada: "perhatian", judul: "Perlu perhatian", Ikon: TriangleAlert, kotak: "bg-paper-bahaya-soft", kepala: "text-paper-bahaya" },
  { nada: "baik", judul: "Sudah baik", Ikon: CircleCheck, kotak: "bg-paper-baik-soft", kepala: "text-paper-baik" },
  { nada: "saran", judul: "Saran langkah", Ikon: Lightbulb, kotak: "bg-paper-aksen-soft", kepala: "text-paper-aksen" },
];

/** Kotak "Catatan Asisten KawanKu" untuk dokumen cetak (A4, latar kertas). */
export function CatatanAsisten({
  temuan,
  pengantar,
  kolom = false,
  maks,
  tampilCara = true,
  tampilTeknis = false,
}: {
  temuan: Temuan[];
  /** Keterangan kecil di bawah judul (dilewati bila kosong). */
  pengantar?: string;
  /** Tanda kecil cara hitung di akhir tiap butir. */
  tampilCara?: boolean;
  /** Angka teknis pendukung di akhir butir (laporan lengkap). */
  tampilTeknis?: boolean;
  /** Tiga kolom berdampingan (laporan mendatar/layar). */
  kolom?: boolean;
  /** Batas butir per kelompok (urutan = prioritas). */
  maks?: number;
}) {
  const ada = KELOMPOK.filter((k) => temuan.some((t) => t.nada === k.nada));
  return (
    <section className={`rounded-[2mm] border border-paper-aksen/40 px-4 py-3 ${kolom ? "flex h-full flex-col" : ""}`}>
      <p className="flex items-center gap-1.5 text-[11pt] font-semibold text-paper-aksen">
        <Sparkles className="size-4" aria-hidden />
        Catatan Asisten KawanKu
      </p>
      {pengantar ? <p className="mb-2.5 text-[8pt] text-paper-muted">{pengantar}</p> : <div className="mb-2" />}
      {ada.length === 0 ? (
        <p className="text-[9pt] text-paper-muted">Belum ada catatan; data masih terlalu sedikit.</p>
      ) : (
        <div className={kolom ? "grid flex-1 grid-cols-3 gap-3" : "space-y-2"}>
          {ada.map(({ nada, judul, Ikon, kotak, kepala }) => (
            <div key={nada} className={`rounded-[2mm] ${kolom ? "break-inside-avoid px-4 py-3" : "px-3 py-2"} ${kotak}`}>
              <p className={`mb-1 flex items-center gap-1.5 font-semibold break-after-avoid ${kolom ? "text-[12pt]" : "text-[9.5pt]"} ${kepala}`}>
                <Ikon className="size-3.5" aria-hidden />
                {judul}
              </p>
              <ul className={`list-disc pl-5 leading-snug text-paper-fg ${kolom ? "space-y-2 text-[9.5pt]" : "space-y-1 text-[8.5pt]"}`}>
                {temuan
                  .filter((t) => t.nada === nada)
                  .slice(0, maks)
                  .map((t) => (
                    <li key={t.judul} className="break-inside-avoid">
                      <span className="font-semibold">{t.judul}.</span> {t.isi}
                      {tampilTeknis && t.teknis && <span className="ml-1 text-[7pt] text-paper-muted">({t.teknis})</span>}
                      {tampilCara && <span className="ml-1 text-[7pt] whitespace-nowrap text-paper-muted">· {t.cara}</span>}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
