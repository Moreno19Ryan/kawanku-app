"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { CircleAlert, CircleCheck, ScanLine } from "lucide-react";
import { INPUT_CLASS } from "@/components/ui/input";
import type { HasilScan } from "@/lib/absensi/actions";
import { bunyi } from "@/lib/absensi/bunyi";
import { jamDetik } from "@/lib/waktu";

const PESAN: Partial<Record<HasilScan["hasil"], string>> = {
  sudah: "Sudah tercatat sebelumnya",
  tidak_dikenal: "Kartu tidak dikenal",
  kartu_dicabut: "Kartu ini sudah diganti kartu baru",
  pakai_akun: "Generus absen lewat akunnya: scan QR di layar",
  sesi_ditutup: "Absensi sudah ditutup",
  belum_waktunya: "Absensi belum terbuka",
  lewat_waktu: "Absensi sudah lewat waktunya",
  bukan_peserta: "Bukan peserta pertemuan ini",
  jamaah_nonaktif: "Jamaah tidak aktif",
  tidak_berhak: "Di luar wewenang akun ini",
  galat: "Mohon maaf, belum tercatat. Silakan scan ulang.",
};

type Hasil = HasilScan & { no: number };

/** Nama depan saja: layar ini bisa dipancarkan ke proyektor. */
function namaDepan(nama?: string) {
  return nama?.trim().split(/\s+/)[0] ?? "";
}

/**
 * Kolom scan kartu untuk Layar absensi (scanner USB = keyboard + Enter).
 * Kolom selalu siap menerima ketikan: fokus kembali sendiri setelah scan,
 * saat layar diklik, dan saat jendela kembali aktif. Untuk layar umum:
 * hanya nama depan & jam tercatat, tanpa penanda keringanan.
 */
export function ScanLayar({ catat, besar = false }: { catat: (kode: string) => Promise<HasilScan>; besar?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [riwayat, setRiwayat] = useState<Hasil[]>([]);
  const [pending, startTransition] = useTransition();
  const terakhir = riwayat[0];

  useEffect(() => {
    const fokus = () => {
      // Jangan merebut fokus dari tombol/isian lain yang sedang dipakai.
      const aktif = document.activeElement;
      if (aktif && aktif !== input.current && ["INPUT", "TEXTAREA", "SELECT"].includes(aktif.tagName)) return;
      input.current?.focus();
    };
    const jeda = setInterval(fokus, 1500);
    window.addEventListener("focus", fokus);
    document.addEventListener("click", fokus);
    fokus();
    return () => {
      clearInterval(jeda);
      window.removeEventListener("focus", fokus);
      document.removeEventListener("click", fokus);
    };
  }, []);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const el = input.current;
    const kode = el?.value.trim() ?? "";
    if (!el || !kode) return;
    el.value = "";
    startTransition(async () => {
      const hasil = await catat(kode).catch((): HasilScan => ({ hasil: "galat" }));
      bunyi(hasil.hasil === "tercatat" ? "berhasil" : hasil.hasil === "sudah" ? "sudah" : "gagal");
      setRiwayat((r) => [{ ...hasil, no: (r[0]?.no ?? 0) + 1 }, ...r].slice(0, 5));
      el.focus();
    });
  }

  const ok = terakhir && (terakhir.hasil === "tercatat" || terakhir.hasil === "sudah");

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={onSubmit}>
        <label className="relative block">
          <span className="sr-only">Scan kartu atau ketik kode jamaah</span>
          <ScanLine className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            ref={input}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="send"
            maxLength={40}
            placeholder={pending ? "Mencatat…" : "Scan kartu QR di sini"}
            className={`${INPUT_CLASS} w-full pl-12 font-mono tracking-wider ${besar ? "h-16 text-lg" : "text-base"}`}
          />
        </label>
      </form>

      <div
        role="status"
        aria-live="assertive"
        className={`flex items-center gap-4 rounded-card px-5 ${besar ? "min-h-28 py-6" : "min-h-20 py-4"} ${
          !terakhir ? "bg-surface-muted text-muted" : ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
        }`}
      >
        {terakhir ? (
          <>
            {ok ? (
              <CircleCheck className={besar ? "size-12 shrink-0" : "size-8 shrink-0"} aria-hidden />
            ) : (
              <CircleAlert className={besar ? "size-12 shrink-0" : "size-8 shrink-0"} aria-hidden />
            )}
            <span className="min-w-0">
              <span className={`block font-semibold ${besar ? "text-3xl" : "text-xl"}`}>
                {terakhir.hasil === "tercatat"
                  ? `${namaDepan(terakhir.nama) || "Jamaah"} · hadir`
                  : (PESAN[terakhir.hasil] ?? "Mohon maaf, belum tercatat.")}
              </span>
              {terakhir.dicatatAt && ok && (
                <span className={`block tabular-nums ${besar ? "text-lg" : "text-sm"}`}>
                  Tercatat pukul {jamDetik(terakhir.dicatatAt)} WIB
                </span>
              )}
            </span>
          </>
        ) : (
          <span className={besar ? "text-lg" : "text-sm"}>Dekatkan kartu QR ke scanner. Hasilnya tampil di sini.</span>
        )}
      </div>

      {riwayat.length > 1 && (
        <ul className="flex flex-col gap-1 text-sm text-muted">
          {riwayat.slice(1).map((r) => (
            <li key={r.no} className="flex justify-between gap-3 px-1">
              <span className="truncate">{r.hasil === "tercatat" || r.hasil === "sudah" ? namaDepan(r.nama) || "Jamaah" : "Tidak tercatat"}</span>
              <span className="tabular-nums">{r.dicatatAt ? jamDetik(r.dicatatAt) : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
