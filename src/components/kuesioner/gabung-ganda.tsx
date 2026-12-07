"use client";

import { useState } from "react";
import { Merge } from "lucide-react";
import { useFormAksi } from "@/components/pengaturan/use-form-aksi";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { gabungResponsEvent } from "@/lib/kuesioner/actions";

export type ResponsGanda = { id: string; nama: string; waktu: string; answers: Record<string, unknown> };

function tampil(v: unknown): string {
  if (Array.isArray(v)) return v.join(", ");
  if (v && typeof v === "object") return Object.entries(v).map(([k, n]) => `${k}: ${n}`).join(", ");
  return v == null || v === "" ? "-" : String(v);
}

/**
 * Satu pasangan kemungkinan isian ganda: perbedaan jawaban berdampingan,
 * pilihan per pertanyaan, lalu "Gabungkan" (dua langkah). Jawaban terbaru
 * yang disimpan; jawaban lama dihapus setelah isinya digabungkan.
 */
export function GabungGanda({
  slug,
  baru,
  lama,
  berbeda,
  label,
  alasan,
  tingkat,
}: {
  slug: string;
  baru: ResponsGanda;
  lama: ResponsGanda;
  /** Kunci jawaban yang isinya berbeda (keduanya terisi). */
  berbeda: string[];
  label: Record<string, string>;
  alasan: string[];
  tingkat: "sangat mungkin" | "mungkin";
}) {
  // Bawaan: jawaban terbaru, kecuali nama memakai yang lebih lengkap.
  const awal = Object.fromEntries(
    berbeda.map((k) => [k, k === "nama" && tampil(lama.answers.nama).length > tampil(baru.answers.nama).length ? "buang" : "simpan"]),
  );
  const [pilih, setPilih] = useState<Record<string, string>>(awal);
  const [yakin, setYakin] = useState(false);
  const [state, onSubmit, pending] = useFormAksi(gabungResponsEvent);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-card bg-surface-muted p-4">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="simpan" value={baru.id} />
      <input type="hidden" name="buang" value={lama.id} />
      {berbeda.map((k) => (
        <input key={k} type="hidden" name={`pilih:${k}`} value={pilih[k]} />
      ))}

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
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Jawaban yang berbeda: pilih yang dipakai</legend>
          {berbeda.map((k) => (
            <div key={k} className="rounded-control bg-surface p-3">
              <p className="mb-1.5 text-xs font-medium text-muted">{label[k] ?? k}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Array.isArray(baru.answers[k]) && Array.isArray(lama.answers[k]) ? (["buang", "simpan", "keduanya"] as const) : (["buang", "simpan"] as const)).map((sisi) => {
                  const aktif = pilih[k] === sisi;
                  const isi =
                    sisi === "keduanya"
                      ? `Gabungan keduanya: ${tampil([...new Set([...(baru.answers[k] as unknown[]), ...(lama.answers[k] as unknown[])])])}`
                      : tampil((sisi === "simpan" ? baru : lama).answers[k]);
                  return (
                    <label
                      key={sisi}
                      className={`flex cursor-pointer items-start gap-2 rounded-control px-3 py-2 text-sm ring-1 ${sisi === "keduanya" ? "sm:col-span-2" : ""} ${aktif ? "bg-primary-soft ring-primary" : "ring-border"}`}
                    >
                      <input type="radio" name={`ui:${baru.id}:${k}`} checked={aktif} onChange={() => setPilih((p) => ({ ...p, [k]: sisi }))} className="mt-0.5" />
                      <span className="min-w-0 break-words">{isi}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </fieldset>
      ) : (
        <p className="text-sm text-muted">Isi kedua jawaban sama persis.</p>
      )}
      <p className="text-xs text-muted">Bagian yang kosong di salah satu isian otomatis diisi dari isian lainnya.</p>

      {yakin ? (
        <div className="flex flex-col gap-2 rounded-control bg-danger/5 p-3 ring-1 ring-danger/30">
          <p className="text-sm text-danger">
            Isian lebih lama akan dihapus setelah jawabannya digabungkan ke isian terbaru. Tindakan ini tidak bisa dibatalkan.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={buttonClass("bahaya")}>
              {pending ? "Menggabungkan…" : "Gabungkan permanen"}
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
  );
}
