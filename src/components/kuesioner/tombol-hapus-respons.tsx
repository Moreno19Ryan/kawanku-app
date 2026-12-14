"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useFormAksi } from "@/components/pengaturan/use-form-aksi";
import { buttonClass } from "@/components/ui/button";
import { INPUT_CLASS } from "@/components/ui/input";
import { hapusResponsEvent } from "@/lib/kuesioner/actions";

/**
 * Hapus satu jawaban kuesioner dengan dua kali konfirmasi, supaya tidak
 * terhapus karena salah pencet: (1) tombol "Hapus jawaban ini" membuka
 * peringatan, (2) tombol "Hapus permanen" baru aktif setelah mengetik HAPUS.
 */
export function TombolHapusRespons({ id, slug, nama, jumlahArsip = 0 }: { id: string; slug: string; nama: string; /** Isian asli yang digabungkan ke jawaban ini (ikut terhapus). */ jumlahArsip?: number }) {
  const [terbuka, setTerbuka] = useState(false);
  const [ketik, setKetik] = useState("");
  const [state, onSubmit, pending] = useFormAksi(hapusResponsEvent);
  const siap = ketik.trim().toUpperCase() === "HAPUS";

  if (!terbuka) {
    return (
      <button type="button" onClick={() => setTerbuka(true)} className={`${buttonClass("bahaya")} gap-1.5 self-start`}>
        <Trash2 className="size-4" aria-hidden />
        Hapus jawaban ini
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 rounded-control bg-danger/5 p-3 ring-1 ring-danger/30">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="slug" value={slug} />
      <p className="text-sm font-semibold text-danger">Hapus jawaban dari {nama}?</p>
      <p className="text-sm text-muted">
        Jawaban terhapus permanen dan tidak bisa dikembalikan
        {jumlahArsip ? `, termasuk ${jumlahArsip} isian asli yang sudah digabungkan ke jawaban ini` : ""}. Ketik HAPUS untuk melanjutkan.
      </p>
      <input
        name="konfirmasi"
        value={ketik}
        onChange={(e) => setKetik(e.target.value)}
        autoComplete="off"
        placeholder="HAPUS"
        aria-label="Ketik HAPUS untuk konfirmasi"
        className={INPUT_CLASS}
      />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!siap || pending} className={buttonClass("bahaya")}>
          {pending ? "Menghapus…" : "Hapus permanen"}
        </button>
        <button
          type="button"
          onClick={() => {
            setTerbuka(false);
            setKetik("");
          }}
          className={buttonClass("netral")}
        >
          Batal
        </button>
      </div>
      {state.galat ? <p className="text-sm text-danger">{state.galat}</p> : null}
    </form>
  );
}
