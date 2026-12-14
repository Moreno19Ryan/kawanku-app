"use client";

import { useState } from "react";
import { Undo2, UserX } from "lucide-react";
import { useFormAksi } from "@/components/pengaturan/use-form-aksi";
import { buttonClass } from "@/components/ui/button";
import { batalkanBukanGanda, tandaiBukanGanda } from "@/lib/kuesioner/actions";

/**
 * "Bukan orang yang sama" (dua langkah): pasangan ini tidak muncul lagi di
 * Kemungkinan orang yang sama dan tidak ditandai ganda di ekspor CSV.
 * Kedua isian tidak diubah.
 */
export function TombolBukanGanda({ a, b }: { a: string; b: string }) {
  const [yakin, setYakin] = useState(false);
  const [state, onSubmit, pending] = useFormAksi(tandaiBukanGanda);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <input type="hidden" name="a" value={a} />
      <input type="hidden" name="b" value={b} />
      {yakin ? (
        <div className="flex flex-col gap-2 rounded-control bg-surface p-3 ring-1 ring-border">
          <p className="text-sm">
            Kedua isian dihitung sebagai dua orang berbeda dan pasangan ini tidak ditampilkan lagi di sini. Isinya tidak diubah. Tanda ini bisa
            dibatalkan.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={buttonClass("utama")}>
              {pending ? "Menyimpan…" : "Ya, bukan orang yang sama"}
            </button>
            <button type="button" onClick={() => setYakin(false)} className={buttonClass("netral")}>
              Batal
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setYakin(true)} className={`${buttonClass("netral")} gap-1.5 self-start`}>
          <UserX className="size-4" aria-hidden />
          Bukan orang yang sama
        </button>
      )}
      {state.galat ? <p className="text-sm text-danger">{state.galat}</p> : null}
    </form>
  );
}

/** Batalkan tanda "bukan orang yang sama"; pasangannya bisa muncul lagi. */
export function TombolBatalBukanGanda({ id }: { id: string }) {
  const [state, onSubmit, pending] = useFormAksi(batalkanBukanGanda);
  return (
    <form onSubmit={onSubmit} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className={`${buttonClass("netral")} gap-1.5`}>
        <Undo2 className="size-4" aria-hidden />
        {pending ? "Membatalkan…" : "Batalkan tanda"}
      </button>
      {state.galat ? <p className="text-sm text-danger">{state.galat}</p> : null}
    </form>
  );
}
