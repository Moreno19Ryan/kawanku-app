"use client";

import { useEffect, useRef, useState } from "react";
import { Presentation } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

/** Ukuran satu slide A4 mendatar dalam px CSS (297 × 210 mm). */
const LEBAR = 1123;
const TINGGI = 794;

/**
 * Tampilkan dokumen berslide (elemen `target`, anak-anaknya ber-`data-slide`)
 * di layar penuh untuk proyektor: slide diperbesar mengikuti layar, pindah
 * dengan panah/PageDown/spasi, keluar dengan Esc.
 */
export function TombolLayar({ target }: { target: string }) {
  const [aktif, setAktif] = useState(false);
  const ke = useRef(0);

  useEffect(() => {
    const el = document.getElementById(target);
    if (!el) return;
    const atur = () => {
      const on = document.fullscreenElement === el;
      setAktif(on);
      el.style.setProperty("--skala", on ? String(Math.min(innerWidth / LEBAR, innerHeight / TINGGI) * 0.98) : "1");
    };
    const tombol = (e: KeyboardEvent) => {
      if (document.fullscreenElement !== el) return;
      const slide = el.querySelectorAll<HTMLElement>("[data-slide]");
      const maju = ["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key);
      const mundur = ["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key);
      if (!maju && !mundur) return;
      e.preventDefault();
      ke.current = Math.max(0, Math.min(slide.length - 1, ke.current + (maju ? 1 : -1)));
      slide[ke.current]?.scrollIntoView({ behavior: "smooth" });
    };
    document.addEventListener("fullscreenchange", atur);
    window.addEventListener("resize", atur);
    window.addEventListener("keydown", tombol);
    return () => {
      document.removeEventListener("fullscreenchange", atur);
      window.removeEventListener("resize", atur);
      window.removeEventListener("keydown", tombol);
    };
  }, [target]);

  return (
    <button
      type="button"
      className={buttonClass("kedua")}
      onClick={() => {
        ke.current = 0;
        void document.getElementById(target)?.requestFullscreen?.();
      }}
      disabled={aktif}
    >
      <Presentation className="size-4" aria-hidden />
      Tampilkan di layar
    </button>
  );
}
