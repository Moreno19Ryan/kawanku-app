"use client";

import { startTransition, useActionState, useState } from "react";
import { X } from "lucide-react";
import { LABEL_ALASAN_IZIN } from "@/lib/label";
import type { StateAksi } from "@/lib/pengaturan/actions";

type Aksi = (prev: StateAksi, formData: FormData) => Promise<StateAksi>;

const TOMBOL = [
  { kode: "hadir", huruf: "H", label: "Hadir", nyala: "bg-success/15 text-success" },
  { kode: "izin", huruf: "I", label: "Izin", nyala: "bg-primary-soft text-primary" },
  { kode: "sakit", huruf: "S", label: "Sakit", nyala: "bg-warning/15 text-warning" },
] as const;

/**
 * Status kehadiran cepat: tombol H / I / S (izin memilih alasan dulu), × untuk
 * mengosongkan. Nilai: "" | "hadir" | "sakit" | "izin:<alasan>"; langsung
 * tersimpan lewat Server Action yang sama dengan sebelumnya.
 */
export function PilihStatus({ aksi, nilai, nama }: { aksi: Aksi; nilai: string; nama: string }) {
  const [state, action, pending] = useActionState(aksi, {});
  const [pilihIzin, setPilihIzin] = useState(false);
  const aktif = nilai.split(":")[0];

  function kirim(status: string) {
    setPilihIzin(false);
    if (status === nilai) return;
    const data = new FormData();
    data.set("status", status);
    startTransition(() => action(data));
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div role="group" aria-label={`Status kehadiran ${nama}`} className="flex items-center gap-1">
        {TOMBOL.map((t) => (
          <button
            key={t.kode}
            type="button"
            disabled={pending}
            aria-pressed={aktif === t.kode}
            title={t.label}
            onClick={() => (t.kode === "izin" ? setPilihIzin((v) => !v) : kirim(t.kode))}
            className={`flex size-9 items-center justify-center rounded-pill text-sm font-semibold transition-colors duration-200 ease-oneui disabled:opacity-50 ${
              aktif === t.kode ? t.nyala : "bg-surface-muted text-muted hover:bg-border"
            }`}
          >
            <span aria-hidden>{t.huruf}</span>
            <span className="sr-only">{t.label}</span>
          </button>
        ))}
        {nilai && (
          <button
            type="button"
            disabled={pending}
            title="Kosongkan catatan"
            aria-label={`Kosongkan catatan ${nama}`}
            onClick={() => kirim("")}
            className="flex size-9 items-center justify-center rounded-pill text-muted transition-colors duration-200 ease-oneui hover:bg-surface-muted"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {pilihIzin && (
        <div className="flex flex-wrap justify-end gap-1.5" role="group" aria-label="Alasan izin">
          {Object.entries(LABEL_ALASAN_IZIN).map(([v, l]) => (
            <button
              key={v}
              type="button"
              disabled={pending}
              onClick={() => kirim(`izin:${v}`)}
              className={`rounded-pill px-3 py-1 text-xs font-medium transition-colors duration-200 ease-oneui ${
                nilai === `izin:${v}` ? "bg-primary text-primary-fg" : "bg-primary-soft text-primary hover:bg-primary-soft/70"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      {state.galat && <p className="max-w-56 text-right text-xs text-danger">{state.galat}</p>}
    </div>
  );
}
