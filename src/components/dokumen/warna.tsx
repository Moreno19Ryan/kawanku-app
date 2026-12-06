/**
 * Warna makna untuk dokumen cetak (laporan, rekap, kuesioner): pembaca bisa
 * langsung melihat mana yang sudah baik dan mana yang perlu perhatian.
 * Ambang kehadiran sama dengan status jamaah di Laporan (rajin ≥ 85%,
 * jarang < 40%). Warna selalu disertai angka/teks (tidak hanya warna).
 */
export type Nada = "baik" | "cukup" | "waspada" | "bahaya" | "netral";

/** Nada untuk persen kehadiran (0–100). */
export function nadaPersen(p: number | null | undefined): Nada {
  if (p == null) return "netral";
  if (p >= 85) return "baik";
  if (p >= 60) return "cukup";
  if (p >= 40) return "waspada";
  return "bahaya";
}

/** Nada untuk nilai skala 1–5 (penilaian). */
export function nadaSkala(v: number | null | undefined): Nada {
  if (v == null) return "netral";
  if (v >= 4) return "baik";
  if (v >= 3) return "cukup";
  if (v >= 2) return "waspada";
  return "bahaya";
}

export const TEKS_NADA: Record<Nada, string> = {
  baik: "text-paper-baik",
  cukup: "text-paper-aksen",
  waspada: "text-paper-waspada",
  bahaya: "text-paper-bahaya",
  netral: "",
};

export const LATAR_NADA: Record<Nada, string> = {
  baik: "bg-paper-baik-soft text-paper-baik",
  cukup: "bg-paper-aksen-soft text-paper-aksen",
  waspada: "bg-paper-waspada-soft text-paper-waspada",
  bahaya: "bg-paper-bahaya-soft text-paper-bahaya",
  netral: "",
};

const ISI_BATANG: Record<Nada, string> = {
  baik: "bg-paper-baik",
  cukup: "bg-paper-aksen",
  waspada: "bg-paper-waspada",
  bahaya: "bg-paper-bahaya",
  netral: "bg-paper-aksen",
};

const GARIS_UBIN: Record<Nada, string> = {
  baik: "border-t-paper-baik",
  cukup: "border-t-paper-aksen",
  waspada: "border-t-paper-waspada",
  bahaya: "border-t-paper-bahaya",
  netral: "border-t-paper-muted/40",
};

/** Batang persentase mendatar. */
export function Batang({ persen, nada = "netral", tebal = false }: { persen: number; nada?: Nada; tebal?: boolean }) {
  return (
    <span className={`block ${tebal ? "h-[3.4mm]" : "h-[2.2mm]"} w-full rounded-full bg-paper-muted/15`}>
      <span className={`block h-full rounded-full ${ISI_BATANG[nada]}`} style={{ width: `${Math.max(0, Math.min(100, persen))}%` }} />
    </span>
  );
}

/** Ubin angka ringkas di bagian atas dokumen. */
export function Ubin({ label, nilai, nada = "netral", ket }: { label: string; nilai: React.ReactNode; nada?: Nada; ket?: string }) {
  return (
    <div className={`rounded-[2mm] border border-paper-muted/30 border-t-[1.2mm] px-3 py-2 ${GARIS_UBIN[nada]}`}>
      <p className="text-[8pt] text-paper-muted">{label}</p>
      <p className={`text-[14pt] leading-tight font-bold tabular-nums ${TEKS_NADA[nada]}`}>{nilai}</p>
      {ket ? <p className="text-[7pt] text-paper-muted">{ket}</p> : null}
    </div>
  );
}

/** Keterangan warna kehadiran. */
export function LegendaKehadiran() {
  const butir: [Nada, string][] = [
    ["baik", "≥ 85% baik"],
    ["cukup", "60–84% cukup"],
    ["waspada", "40–59% perlu perhatian"],
    ["bahaya", "< 40% perlu tindakan"],
  ];
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[7.5pt] text-paper-muted">
      <span>Warna kehadiran:</span>
      {butir.map(([n, t]) => (
        <span key={n} className="inline-flex items-center gap-1">
          <span className={`inline-block size-[2.2mm] rounded-full ${ISI_BATANG[n]}`} aria-hidden />
          {t}
        </span>
      ))}
    </p>
  );
}
