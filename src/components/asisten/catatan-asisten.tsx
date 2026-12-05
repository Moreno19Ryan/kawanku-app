import { CircleCheck, Lightbulb, Sparkles, TriangleAlert, type LucideIcon } from "lucide-react";
import type { NadaCatatan, Temuan } from "@/lib/asisten/catatan";

const KELOMPOK: { nada: NadaCatatan; judul: string; Ikon: LucideIcon; kotak: string; kepala: string }[] = [
  { nada: "perhatian", judul: "Perlu perhatian", Ikon: TriangleAlert, kotak: "bg-paper-bahaya-soft", kepala: "text-paper-bahaya" },
  { nada: "baik", judul: "Sudah baik", Ikon: CircleCheck, kotak: "bg-paper-baik-soft", kepala: "text-paper-baik" },
  { nada: "saran", judul: "Saran langkah", Ikon: Lightbulb, kotak: "bg-paper-aksen-soft", kepala: "text-paper-aksen" },
];

/** Kotak "Catatan Asisten KawanKu" untuk dokumen cetak (A4, latar kertas). */
export function CatatanAsisten({ temuan, pengantar }: { temuan: Temuan[]; pengantar: string }) {
  const ada = KELOMPOK.filter((k) => temuan.some((t) => t.nada === k.nada));
  return (
    <section className="rounded-[2mm] border border-paper-aksen/40 px-4 py-3">
      <p className="flex items-center gap-1.5 text-[11pt] font-semibold text-paper-aksen">
        <Sparkles className="size-4" aria-hidden />
        Catatan Asisten KawanKu
      </p>
      <p className="mb-2.5 text-[8pt] text-paper-muted">{pengantar}</p>
      {ada.length === 0 ? (
        <p className="text-[9pt] text-paper-muted">Belum ada catatan; data masih terlalu sedikit.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {ada.map(({ nada, judul, Ikon, kotak, kepala }) => (
            <div key={nada} className={`rounded-[2mm] px-3 py-2 break-inside-avoid ${kotak}`}>
              <p className={`mb-1 flex items-center gap-1.5 text-[9.5pt] font-semibold ${kepala}`}>
                <Ikon className="size-3.5" aria-hidden />
                {judul}
              </p>
              <ul className="list-disc space-y-1 pl-5 text-[8.5pt] leading-snug text-paper-fg">
                {temuan
                  .filter((t) => t.nada === nada)
                  .map((t) => (
                    <li key={t.judul}>
                      <span className="font-semibold">{t.judul}.</span> {t.isi}{" "}
                      <span className="text-[7pt] whitespace-nowrap text-paper-muted">· {t.cara}</span>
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
