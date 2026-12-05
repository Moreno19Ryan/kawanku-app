import { Sparkles } from "lucide-react";
import type { BagianCatatan } from "@/lib/asisten/catatan";

/** Kotak "Catatan Asisten KawanKu" untuk dokumen cetak (A4, latar kertas). */
export function CatatanAsisten({ bagian, pengantar }: { bagian: BagianCatatan[]; pengantar: string }) {
  return (
    <section className="rounded-[2mm] border border-paper-muted/40 px-4 py-3">
      <p className="flex items-center gap-1.5 text-[11pt] font-semibold">
        <Sparkles className="size-4" aria-hidden />
        Catatan Asisten KawanKu
      </p>
      <p className="mb-2 text-[8pt] text-paper-muted">{pengantar}</p>
      <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2 print:grid-cols-2">
        {bagian.map((c) => (
          <div key={c.kode} className="break-inside-avoid">
            <p className="text-[9.5pt] font-semibold">{c.judul}</p>
            <p className="mb-1 text-[7.5pt] italic text-paper-muted">{c.metode}</p>
            <ul className="list-disc space-y-1 pl-4 text-[8.5pt] leading-snug">
              {c.temuan.map((t) => (
                <li key={t.judul}>
                  <span className="font-medium">{t.judul}.</span> {t.isi}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
