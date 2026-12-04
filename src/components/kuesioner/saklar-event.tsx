"use client";

import { useFormAksi } from "@/components/pengaturan/use-form-aksi";
import { buttonClass } from "@/components/ui/button";
import { ubahStatusEvent } from "@/lib/kuesioner/actions";

/** Tombol buka/tutup event publik (Panel pengembang & halaman rekap). */
export function SaklarEvent({ slug, terbuka }: { slug: string; terbuka: boolean }) {
  const [state, onSubmit, pending] = useFormAksi(ubahStatusEvent, () =>
    terbuka ? window.confirm("Tutup kuesioner? Kiriman baru akan ditolak dan tombol di halaman masuk disembunyikan.") : true,
  );
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="buka" value={terbuka ? "0" : "1"} />
      <button type="submit" disabled={pending} className={buttonClass(terbuka ? "bahaya" : "utama")}>
        {pending ? "Menyimpan…" : terbuka ? "Tutup kuesioner" : "Buka kuesioner"}
      </button>
      {state.galat ? <p className="text-sm text-danger">{state.galat}</p> : null}
      {state.pesan ? <p className="text-sm text-muted">{state.pesan}</p> : null}
    </form>
  );
}
