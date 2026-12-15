"use client";

import { Download, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button";

/**
 * Unduh dokumen cetak ini sebagai PDF yang dibuat di server (/api/pdf),
 * pengganti dialog cetak browser yang lambat untuk dokumen panjang.
 * Orientasi & ukuran kertas mengikuti `@page` halaman (A4 mendatar).
 */
export function TombolUnduhPdf() {
  const [mulai, setMulai] = useState<number | null>(null);
  const [detik, setDetik] = useState(0);
  const [pesan, setPesan] = useState<string | null>(null);

  useEffect(() => {
    if (mulai == null) return;
    const t = setInterval(() => setDetik(Math.floor((Date.now() - mulai) / 1000)), 1000);
    return () => clearInterval(t);
  }, [mulai]);

  async function unduh() {
    setPesan(null);
    setDetik(0);
    setMulai(Date.now());
    try {
      const q = new URLSearchParams({ jalur: location.pathname, tanya: location.search.replace(/^\?/, "") });
      const res = await fetch(`/api/pdf?${q}`);
      // Dialihkan ke halaman masuk (sesi habis) juga berstatus 200 tapi bukan PDF.
      if (!res.ok || !res.headers.get("Content-Type")?.includes("application/pdf")) {
        throw new Error(res.ok ? "Mohon maaf, sesi sudah berakhir. Silakan muat ulang halaman lalu masuk kembali." : (await res.text()) || "gagal");
      }
      const nama = /filename\*=UTF-8''([^;]+)/.exec(res.headers.get("Content-Disposition") ?? "")?.[1];
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = nama ? decodeURIComponent(nama) : `${document.title}.pdf`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      const isi = e instanceof Error && e.message.startsWith("Mohon maaf") ? e.message : "Mohon maaf, PDF belum berhasil dibuat. Silakan coba lagi.";
      setPesan(isi);
    } finally {
      setMulai(null);
    }
  }

  const sibuk = mulai != null;
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" onClick={unduh} disabled={sibuk} className={buttonClass("utama")}>
        {sibuk ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
        {sibuk ? `Menyiapkan PDF… ${detik} dtk` : "Unduh PDF"}
      </button>
      {pesan && (
        <span role="alert" className="text-xs text-paper-bahaya">
          {pesan}
        </span>
      )}
    </span>
  );
}
