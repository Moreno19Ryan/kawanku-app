"use client";

import { useState } from "react";
import { Merge } from "lucide-react";
import { useFormAksi } from "@/components/pengaturan/use-form-aksi";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { gabungResponsEvent } from "@/lib/kuesioner/actions";
import { TombolBukanGanda } from "./bukan-ganda";
import type { CaraGabung } from "@/lib/kuesioner/ganda";

export type ResponsGanda = { id: string; nama: string; waktu: string; answers: Record<string, unknown> };

function tampil(v: unknown): string {
  if (Array.isArray(v)) return v.join(", ");
  if (v && typeof v === "object") return Object.entries(v).map(([k, n]) => `${k}: ${n}`).join(", ");
  return v == null || v === "" ? "-" : String(v);
}

const KETERANGAN_CARA: Record<CaraGabung, string> = {
  terbaru: "dihitung isian terbaru",
  keduanya: "keduanya disimpan",
  "lebih lengkap": "dipakai yang lebih lengkap",
};

/**
 * Satu pasangan kemungkinan isian ganda: alasan (penanda identitas), isi
 * yang berbeda beserta cara menyatukannya, lalu "Gabungkan" (dua langkah).
 * Seluruh isi jawaban disatukan ke isian terbaru; tidak ada isian yang
 * dihapus (isian lama disimpan sebagai arsip). Bila ternyata dua orang
 * berbeda: "Bukan orang yang sama" (TombolBukanGanda).
 */
export function GabungGanda({
  slug,
  baru,
  lama,
  berbeda,
  gabungan,
  label,
  alasan,
  tingkat,
}: {
  slug: string;
  baru: ResponsGanda;
  lama: ResponsGanda;
  /** Jawaban yang isinya berbeda (keduanya terisi) dan cara menyatukannya. */
  berbeda: { kunci: string; cara: CaraGabung }[];
  /** Pratinjau jawaban gabungan. */
  gabungan: Record<string, unknown>;
  label: Record<string, string>;
  alasan: string[];
  tingkat: "sangat mungkin" | "mungkin";
}) {
  const [yakin, setYakin] = useState(false);
  const [state, onSubmit, pending] = useFormAksi(gabungResponsEvent);

  return (
    <div className="flex flex-col gap-3 rounded-card bg-surface-muted p-4">
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="simpan" value={baru.id} />
        <input type="hidden" name="buang" value={lama.id} />

        <div className="flex flex-wrap items-center gap-2">
          <Badge nada={tingkat === "sangat mungkin" ? "bahaya" : "utama"}>{tingkat === "sangat mungkin" ? "Sangat mungkin orang yang sama" : "Mungkin orang yang sama"}</Badge>
          <span className="text-sm text-muted">{alasan.join(" · ")}</span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          {[
            { r: lama, judul: "Isian lebih lama" },
            { r: baru, judul: "Isian terbaru" },
          ].map(({ r, judul }) => (
            <div key={r.id} className="rounded-control bg-surface p-3">
              <p className="text-xs text-muted">{judul}</p>
              <p className="font-semibold break-words">{r.nama}</p>
              <p className="text-xs text-muted">{r.waktu}</p>
            </div>
          ))}
        </div>

        {berbeda.length ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">Jawaban yang berbeda dan hasil gabungannya</p>
            {berbeda.map(({ kunci: k, cara }) => (
              <div key={k} className="rounded-control bg-surface p-3 text-sm">
                <p className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-muted">
                  <span className="font-medium">{label[k] ?? k}</span>
                  <span>{KETERANGAN_CARA[cara]}</span>
                </p>
                <div className="grid gap-x-3 gap-y-1 sm:grid-cols-2">
                  <p className="min-w-0 break-words text-muted">
                    <span className="text-xs">Lama: </span>
                    {tampil(lama.answers[k])}
                  </p>
                  <p className="min-w-0 break-words text-muted">
                    <span className="text-xs">Terbaru: </span>
                    {tampil(baru.answers[k])}
                  </p>
                </div>
                <p className="mt-1.5 min-w-0 break-words font-medium">
                  <span className="text-xs font-normal text-muted">Hasil: </span>
                  {tampil(gabungan[k])}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">Isi kedua jawaban sama persis.</p>
        )}
        <p className="text-xs text-muted">
          Bagian yang kosong di salah satu isian otomatis diisi dari isian lainnya. Kedua isian asli tetap tersimpan sebagai arsip.
        </p>

        {yakin ? (
          <div className="flex flex-col gap-2 rounded-control bg-primary-soft p-3 ring-1 ring-primary/30">
            <p className="text-sm">
              Jawaban gabungan disimpan di isian terbaru dan dihitung sekali di laporan. Isian lebih lama tidak dihapus, hanya
              diarsipkan.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={pending} className={buttonClass("utama")}>
                {pending ? "Menggabungkan…" : "Ya, gabungkan"}
              </button>
              <button type="button" onClick={() => setYakin(false)} className={buttonClass("netral")}>
                Batal
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setYakin(true)} className={`${buttonClass("kedua")} gap-1.5 self-start`}>
            <Merge className="size-4" aria-hidden />
            Gabungkan jadi satu
          </button>
        )}
        {state.galat ? <p className="text-sm text-danger">{state.galat}</p> : null}
        {state.pesan ? <p className="text-sm text-success">{state.pesan}</p> : null}
      </form>
      {/* Form terpisah (form tidak boleh bersarang). */}
      <TombolBukanGanda a={lama.id} b={baru.id} />
    </div>
  );
}
