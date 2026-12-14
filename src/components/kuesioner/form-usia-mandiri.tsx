"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleCheck, Lock, RotateCw, Send, UserPlus, WifiOff } from "lucide-react";
import { DESA_BOARDING, DESA_LAINNYA, PILIHAN_DESA, kelompokDesa } from "@/config/wilayah-bekasi-timur";
import { buttonClass } from "@/components/ui/button";
import { INPUT_CLASS } from "@/components/ui/input";
import { ucapanSyukur } from "@/lib/label";
import { rapikanNamaOrang } from "@/lib/teks/nama";
import {
  BERSEDIA_TERLIBAT,
  PEMBUKA,
  TERIMA_KASIH_SUB,
  galatLangkah,
  langkahTampil,
  opsiTampil,
  pertanyaanTampil,
  rapikanPilihan,
  type Jawaban,
  type Langkah,
  type Pertanyaan,
} from "@/lib/kuesioner/usia-mandiri";

/** kirimId: kode kiriman sekali per isian, supaya kiriman ulang (balasan server tidak sampai) tidak tercatat dua kali. */
type Draf = { jawaban: Jawaban; langkah: number; mulaiAt: number | null; kirimId?: string };
type Status = "isi" | "mengirim" | "gagal" | "selesai" | "sudah";

/** 0 = pembuka, 1..4 = bagian A..D (bagian C menyesuaikan jenjang). */
const JUMLAH_BAGIAN = langkahTampil({}).length;

function baca<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
function tulis(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // Mode privat / penyimpanan penuh: tetap bisa mengisi, hanya tanpa simpan sementara.
  }
}
function hapus(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

/** Kode kiriman acak (UUID v4). crypto.randomUUID hanya ada di konteks aman (HTTPS). */
function buatKirimId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Form multi-langkah Kuesioner Generus: Pembuka → A → B → C (keseharian
 * untuk pelajar / kesiapan menikah untuk mandiri) → D →
 * Terima kasih. Progres disimpan sementara di localStorage (hilang setelah
 * terkirim); setelah terkirim perangkat ini ditandai "sudah mengisi"
 * (penanda ringan, bukan pengaman), dengan tombol "Isi lagi untuk teman"
 * supaya satu HP bisa dipakai bergantian. Validasi sama dengan server
 * (galatLangkah), server tetap memeriksa ulang.
 */
export function FormUsiaMandiri({ slug }: { slug: string }) {
  const KEY_DRAF = `kk-kuesioner-${slug}-draf`;
  const KEY_SELESAI = `kk-kuesioner-${slug}-selesai`;

  const [siap, setSiap] = useState(false);
  const [langkah, setLangkah] = useState(0);
  const [jawaban, setJawaban] = useState<Jawaban>({});
  const [mulaiAt, setMulaiAt] = useState<number | null>(null);
  const [kirimId, setKirimId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("isi");
  const [galatKirim, setGalatKirim] = useState("");
  const [jenisKelaminTerkirim, setJenisKelaminTerkirim] = useState<string | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const atas = useRef<HTMLDivElement>(null);

  // Pulihkan dari perangkat setelah hidrasi (server tidak tahu isi localStorage).
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- sinkronisasi sekali dari localStorage setelah mount */
    // Draf didahulukan: HP dipakai bergantian, jadi orang yang sedang mengisi
    // (draf ada) tidak boleh tertahan penanda "sudah mengisi" milik orang sebelumnya.
    const d = baca<Draf>(KEY_DRAF);
    if (d && typeof d === "object" && d.jawaban && typeof d.jawaban === "object") {
      setJawaban(d.jawaban);
      setLangkah(Math.min(Math.max(Number(d.langkah) || 0, 0), JUMLAH_BAGIAN));
      setMulaiAt(typeof d.mulaiAt === "number" ? d.mulaiAt : null);
      setKirimId(typeof d.kirimId === "string" ? d.kirimId : null);
    } else if (baca<string>(KEY_SELESAI)) {
      setStatus("sudah");
    }
    setSiap(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [KEY_DRAF, KEY_SELESAI]);

  // Simpan progres sementara setiap ada perubahan.
  useEffect(() => {
    if (!siap || status === "selesai" || status === "sudah") return;
    if (langkah === 0 && Object.keys(jawaban).length === 0) return;
    tulis(KEY_DRAF, { jawaban, langkah, mulaiAt, kirimId: kirimId ?? undefined } satisfies Draf);
  }, [siap, status, jawaban, langkah, mulaiAt, kirimId, KEY_DRAF]);

  const bagian: Langkah | null = langkah >= 1 ? (langkahTampil(jawaban)[langkah - 1] ?? null) : null;
  const galat = useMemo(() => (bagian ? galatLangkah(bagian, jawaban) : []), [bagian, jawaban]);

  function ubah(key: string, nilai: unknown) {
    // Kegiatan menentukan jenjang: pilihan yang tidak berlaku lagi dibuang.
    // Opsi bergantung pada kegiatan (jenjang) & jenis kelamin: rapikan pilihan yang tidak berlaku lagi.
    setJawaban((j) => (key === "kegiatan" || key === "jenis_kelamin" ? rapikanPilihan({ ...j, [key]: nilai }) : { ...j, [key]: nilai }));
  }

  function pindah(ke: number) {
    setLangkah(ke);
    setGalatKirim("");
    if (status === "gagal") setStatus("isi");
    requestAnimationFrame(() => atas.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  /**
   * Isi lagi untuk orang lain di perangkat yang sama (teman yang tidak
   * membawa HP). Semua jawaban sebelumnya dikosongkan, jadi orang berikutnya
   * mulai dari nol dan tidak melihat isian orang sebelumnya.
   */
  function isiLagi() {
    hapus(KEY_DRAF);
    hapus(KEY_SELESAI);
    setJawaban({});
    setMulaiAt(null);
    setKirimId(null);
    setJenisKelaminTerkirim(null);
    setGalatKirim("");
    setStatus("isi");
    setLangkah(0);
    requestAnimationFrame(() => atas.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function mulai() {
    if (mulaiAt === null) setMulaiAt(Date.now());
    pindah(1);
  }

  async function kirim() {
    if (galat.length || status === "mengirim") return;
    setStatus("mengirim");
    setGalatKirim("");
    const durasiDetik = mulaiAt ? Math.round((Date.now() - mulaiAt) / 1000) : 0;
    // Kode yang sama dipakai untuk setiap percobaan kirim isian ini, dan
    // ikut tersimpan di draf (tetap sama walau halaman dimuat ulang).
    const kode = kirimId ?? buatKirimId();
    if (!kirimId) {
      setKirimId(kode);
      tulis(KEY_DRAF, { jawaban, langkah, mulaiAt, kirimId: kode } satisfies Draf);
    }
    try {
      const res = await fetch(`/api/kuesioner/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: jawaban, durasiDetik, kirimId: kode, kk_tt: honeypot.current?.value ?? "" }),
      });
      const isi = (await res.json().catch(() => null)) as { ok?: boolean; galat?: string } | null;
      if (!res.ok || !isi?.ok) {
        setGalatKirim(isi?.galat ?? "Mohon maaf, jawaban belum terkirim. Silakan coba kirim lagi.");
        setStatus("gagal");
        return;
      }
      setJenisKelaminTerkirim(String(jawaban.jenis_kelamin ?? ""));
      setKirimId(null);
      hapus(KEY_DRAF);
      tulis(KEY_SELESAI, new Date().toISOString());
      setStatus("selesai");
      requestAnimationFrame(() => atas.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch {
      setGalatKirim("Mohon maaf, sinyal sedang lemah sehingga jawaban belum terkirim. Jawabanmu masih tersimpan, silakan coba kirim lagi.");
      setStatus("gagal");
    }
  }

  if (!siap) return <div className="h-80 animate-pulse rounded-card bg-surface" aria-busy="true" />;

  if (status === "sudah" || status === "selesai") {
    const jk = jenisKelaminTerkirim === "Laki-laki" ? "L" : jenisKelaminTerkirim === "Perempuan" ? "P" : null;
    return (
      <div ref={atas} className="scroll-mt-4 rounded-card bg-surface p-6 text-center shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
        <CircleCheck className="mx-auto size-14 text-success" aria-hidden />
        {status === "selesai" ? (
          <>
            <h2 className="mt-4 text-xl font-semibold">{ucapanSyukur(jk)} 🙏</h2>
            <p className="mt-2 text-muted">{TERIMA_KASIH_SUB}</p>
          </>
        ) : (
          <h2 className="mt-4 text-xl font-semibold">Kamu sudah mengisi, terima kasih 🙏</h2>
        )}
        <div className="mt-6 border-t border-border pt-5">
          <p className="text-sm text-muted">Ada teman yang tidak membawa HP? Perangkat ini bisa dipakai bergantian.</p>
          <button type="button" onClick={isiLagi} className={buttonClass("kedua", "mt-3 h-12 w-full text-base")}>
            <UserPlus className="size-5" aria-hidden />
            Isi lagi untuk teman
          </button>
          <p className="mt-2 text-xs text-muted">Jawaban sebelumnya tidak akan terlihat.</p>
        </div>
      </div>
    );
  }

  if (langkah === 0 || !bagian) {
    return (
      <div ref={atas} className="scroll-mt-4 rounded-card bg-surface p-6 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
        <p className="leading-relaxed">{PEMBUKA.isi}</p>
        <button type="button" onClick={mulai} className={buttonClass("utama", "mt-6 h-12 w-full text-base")}>
          {PEMBUKA.tombol}
          <ArrowRight className="size-5" aria-hidden />
        </button>
      </div>
    );
  }

  const terakhir = langkah === JUMLAH_BAGIAN;
  const bersedia = BERSEDIA_TERLIBAT.includes(String(jawaban.kesediaan_terlibat));

  return (
    <div ref={atas} className="scroll-mt-4">
      <Progres langkah={langkah} />

      <div className="mt-4 flex flex-col gap-4">
        <h2 className="text-lg font-semibold">
          {bagian.id}. {bagian.judul}
        </h2>
        {bagian.banner ? (
          <p className="flex gap-2 rounded-card bg-primary-soft p-4 text-sm text-primary">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            {bagian.banner}
          </p>
        ) : null}

        {pertanyaanTampil(bagian, jawaban).map((p) => (
          <KartuPertanyaan key={p.jenis === "wilayah" ? "wilayah" : p.key} p={p} jawaban={jawaban} ubah={ubah} setJawaban={setJawaban} />
        ))}

        {bagian.id === "D" && bersedia ? (
          <label className="flex flex-col gap-2 rounded-card bg-surface p-5">
            <span className="font-medium">Nomor WhatsApp (opsional)</span>
            <span className="text-sm text-muted">Supaya pengurus bisa menghubungimu.</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={20}
              className={INPUT_CLASS}
              placeholder="0812xxxxxxxx"
              value={String(jawaban.whatsapp ?? "")}
              onChange={(e) => ubah("whatsapp", e.target.value)}
            />
          </label>
        ) : null}
      </div>

      {/* Honeypot: tersembunyi dari manusia & pembaca layar. */}
      <div aria-hidden className="absolute -left-[9999px] size-px overflow-hidden">
        <label>
          Jangan diisi
          <input ref={honeypot} type="text" name="kk_tt" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      {status === "gagal" && galatKirim ? (
        <div role="alert" className="mt-4 flex gap-3 rounded-card bg-danger/10 p-4 text-sm text-danger">
          <WifiOff className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>{galatKirim}</span>
        </div>
      ) : null}

      <div className="sticky bottom-0 -mx-gutter mt-5 bg-bg/95 px-gutter pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
        {galat.length > 0 ? <p className="mb-2 text-center text-sm text-muted">{galat[0]}</p> : null}
        <div className="flex gap-3">
          <button type="button" onClick={() => pindah(langkah - 1)} className={buttonClass("netral", "h-12 px-4")} aria-label="Kembali">
            <ArrowLeft className="size-5" aria-hidden />
          </button>
          {terakhir ? (
            <button
              type="button"
              onClick={kirim}
              disabled={galat.length > 0 || status === "mengirim"}
              className={buttonClass("utama", "h-12 flex-1 text-base")}
            >
              {status === "mengirim" ? (
                "Mengirim…"
              ) : status === "gagal" ? (
                <>
                  <RotateCw className="size-5" aria-hidden />
                  Coba kirim lagi
                </>
              ) : (
                <>
                  Kirim
                  <Send className="size-5" aria-hidden />
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => pindah(langkah + 1)}
              disabled={galat.length > 0}
              className={buttonClass("utama", "h-12 flex-1 text-base")}
            >
              Lanjut
              <ArrowRight className="size-5" aria-hidden />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Progres({ langkah }: { langkah: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs font-medium text-muted">
        <span>
          Bagian {langkah} dari {JUMLAH_BAGIAN}
        </span>
        <span>{Math.round(((langkah - 1) / JUMLAH_BAGIAN) * 100)}%</span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-pill bg-surface-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={JUMLAH_BAGIAN}
        aria-valuenow={langkah}
      >
        <div
          className="h-full rounded-pill bg-primary transition-[width] duration-300 ease-oneui"
          style={{ width: `${(langkah / JUMLAH_BAGIAN) * 100}%` }}
        />
      </div>
    </div>
  );
}

type PropsPertanyaan = {
  p: Pertanyaan;
  jawaban: Jawaban;
  ubah: (key: string, nilai: unknown) => void;
  setJawaban: React.Dispatch<React.SetStateAction<Jawaban>>;
};

function KartuPertanyaan({ p, jawaban, ubah, setJawaban }: PropsPertanyaan) {
  if (p.jenis === "wilayah") return <PilihWilayah jawaban={jawaban} setJawaban={setJawaban} />;

  // Bukan <fieldset>/<legend>: legend dirender browser menempel di garis
  // tepi kartu. role="group" + aria-labelledby setara untuk pembaca layar.
  const idJudul = `q-${p.key}`;
  const judul = (
    <p id={idJudul} className="mb-3 font-medium leading-snug">
      {p.label}
    </p>
  );

  if (p.jenis === "teks") {
    const nilai = String(jawaban[p.key] ?? "");
    return (
      <div className="rounded-card bg-surface p-5">
        <label className="flex flex-col">
          <span className="mb-3 font-medium leading-snug">
            {p.label}
            {!p.wajib ? <span className="font-normal text-muted"> (opsional)</span> : null}
          </span>
          {p.panjang ? (
            <>
              <textarea
                rows={4}
                maxLength={p.max}
                className={`${INPUT_CLASS} h-auto py-3`}
                placeholder={p.placeholder}
                value={nilai}
                onChange={(e) => ubah(p.key, e.target.value)}
              />
              <span className="mt-1 text-right text-xs text-muted">
                {nilai.length}/{p.max}
              </span>
            </>
          ) : (
            <input
              type="text"
              maxLength={p.max}
              autoComplete={p.key === "nama" ? "name" : "off"}
              autoCapitalize={p.key === "nama" ? "words" : undefined}
              className={INPUT_CLASS}
              placeholder={p.placeholder}
              value={nilai}
              onChange={(e) => ubah(p.key, e.target.value)}
              // Nama dirapikan saat pindah dari kolom: "muhammad RIZKY" → "Muhammad Rizky".
              // Ejaan gelar/jurusan disamakan ke bentuk baku: "s.kom" → "S.Kom.".
              onBlur={
                p.key === "nama"
                  ? () => ubah(p.key, rapikanNamaOrang(nilai))
                  : p.baku && nilai.trim()
                    ? () => ubah(p.key, p.baku!(nilai.trim()))
                    : undefined
              }
              list={p.saran ? `saran-${p.key}` : undefined}
            />
          )}
          {p.saran ? (
            <>
              <datalist id={`saran-${p.key}`}>
                {p.saran.map((s) => (
                  <option key={s.nilai} value={s.nilai} label={s.label} />
                ))}
              </datalist>
              <span className="mt-1 text-xs text-muted">Pilih dari daftar, atau ketik sendiri bila tidak ada.</span>
            </>
          ) : null}
        </label>
      </div>
    );
  }

  if (p.jenis === "pilihan") {
    return (
      <div role="group" aria-labelledby={idJudul} className="rounded-card bg-surface p-5">
        {judul}
        <div className="flex flex-col gap-2">
          {opsiTampil(p.opsi, jawaban).map((o) => (
            <Opsi key={o.nilai} tipe="radio" name={p.key} label={o.label} terpilih={jawaban[p.key] === o.nilai} onChange={() => ubah(p.key, o.nilai)} />
          ))}
        </div>
      </div>
    );
  }

  if (p.jenis === "banyak") {
    const dipilih = Array.isArray(jawaban[p.key]) ? (jawaban[p.key] as string[]) : [];
    const tampil = opsiTampil(p.opsi, jawaban);
    // Batas tidak melebihi opsi yang tampil (opsi khusus jenjang lain disembunyikan).
    const maks = Math.min(p.max, tampil.length);
    const penuh = dipilih.length >= maks;
    const ganti = (nilai: string) => {
      let baru: string[];
      if (dipilih.includes(nilai)) baru = dipilih.filter((x) => x !== nilai);
      else if (p.eksklusif && nilai === p.eksklusif) baru = [nilai];
      else baru = [...dipilih.filter((x) => x !== p.eksklusif), nilai];
      if (baru.length > maks) return;
      ubah(p.key, baru);
    };
    return (
      <div role="group" aria-labelledby={idJudul} className="rounded-card bg-surface p-5">
        {judul}
        <p className="-mt-2 mb-3 text-sm text-muted">
          {p.petunjuk}
          {maks > 1 ? ` · ${dipilih.length}/${maks} dipilih` : null}
        </p>
        <div className="flex flex-col gap-2">
          {tampil.map((o) => {
            const terpilih = dipilih.includes(o.nilai);
            const kunci = !terpilih && penuh && !(p.eksklusif && o.nilai === p.eksklusif);
            return (
              <Opsi key={o.nilai} tipe="checkbox" name={p.key} label={o.label} terpilih={terpilih} nonaktif={kunci} onChange={() => ganti(o.nilai)} />
            );
          })}
        </div>
        {p.lainnya && dipilih.includes(p.lainnya) ? (
          <input
            type="text"
            maxLength={200}
            className={`${INPUT_CLASS} mt-3 w-full`}
            placeholder="Tuliskan lainnya"
            aria-label={`${p.label}: lainnya`}
            value={String(jawaban[`${p.key}_lainnya`] ?? "")}
            onChange={(e) => ubah(`${p.key}_lainnya`, e.target.value)}
          />
        ) : null}
      </div>
    );
  }

  if (p.jenis === "skala") {
    return (
      <div role="group" aria-labelledby={idJudul} className="rounded-card bg-surface p-5">
        {judul}
        <Skala name={p.key} nilai={jawaban[p.key]} onPilih={(n) => ubah(p.key, n)} />
        <div className="mt-2 flex justify-between text-xs text-muted">
          <span>{p.kiri}</span>
          <span>{p.kanan}</span>
        </div>
      </div>
    );
  }

  // matriks
  const isi = (jawaban[p.key] && typeof jawaban[p.key] === "object" ? jawaban[p.key] : {}) as Record<string, number>;
  return (
    <div role="group" aria-labelledby={idJudul} className="rounded-card bg-surface p-5">
      {judul}
      <p className="-mt-2 mb-3 text-sm text-muted">{p.petunjuk}</p>
      <div className="flex flex-col gap-4">
        {p.baris.map((b) => (
          <div key={b.nilai}>
            <p className="mb-2 text-sm">{b.label}</p>
            <Skala name={`${p.key}-${b.nilai}`} nilai={isi[b.nilai]} onPilih={(n) => ubah(p.key, { ...isi, [b.nilai]: n })} label={b.label} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Opsi({
  tipe,
  name,
  label,
  terpilih,
  nonaktif = false,
  onChange,
}: {
  tipe: "radio" | "checkbox";
  name: string;
  label: string;
  terpilih: boolean;
  nonaktif?: boolean;
  onChange: () => void;
}) {
  return (
    <label
      className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-control border px-4 py-3 transition-colors duration-200 ease-oneui has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40 ${
        terpilih ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface-muted"
      } ${nonaktif ? "cursor-not-allowed opacity-45" : ""}`}
    >
      <input type={tipe} name={name} className="sr-only" checked={terpilih} disabled={nonaktif} onChange={onChange} />
      <span
        aria-hidden
        className={`flex size-5 shrink-0 items-center justify-center border-2 ${tipe === "radio" ? "rounded-full" : "rounded-md"} ${
          terpilih ? "border-primary bg-primary" : "border-muted/60"
        }`}
      >
        {terpilih ? <span className={`bg-white ${tipe === "radio" ? "size-2 rounded-full" : "size-2.5 rounded-[3px]"}`} /> : null}
      </span>
      <span className="text-[0.95rem] leading-snug">{label}</span>
    </label>
  );
}

function Skala({ name, nilai, onPilih, label }: { name: string; nilai: unknown; onPilih: (n: number) => void; label?: string }) {
  return (
    <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => {
        const terpilih = nilai === n;
        return (
          <label
            key={n}
            className={`flex h-12 cursor-pointer items-center justify-center rounded-control border text-base font-semibold transition-colors duration-200 ease-oneui has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40 ${
              terpilih ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface-muted"
            }`}
          >
            <input type="radio" name={name} className="sr-only" checked={terpilih} onChange={() => onPilih(n)} />
            {n}
          </label>
        );
      })}
    </div>
  );
}

function PilihWilayah({ jawaban, setJawaban }: { jawaban: Jawaban; setJawaban: PropsPertanyaan["setJawaban"] }) {
  const desa = typeof jawaban.desa === "string" ? jawaban.desa : "";
  const daftarKelompok = kelompokDesa(desa);
  const gantiDesa = (baru: string) =>
    setJawaban((j) => {
      const { desa_lainnya: _a, kelompok: _b, ...sisa } = j;
      void _a;
      void _b;
      return { ...sisa, desa: baru };
    });

  return (
    <>
      <div className="rounded-card bg-surface p-5">
        <label className="flex flex-col">
          <span className="mb-3 font-medium">Asal desa</span>
          <select className={INPUT_CLASS} value={desa} onChange={(e) => gantiDesa(e.target.value)}>
            <option value="" disabled>
              Pilih desa
            </option>
            {PILIHAN_DESA.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
      </div>

      {desa && desa !== DESA_BOARDING && desa !== DESA_LAINNYA ? (
        <div className="rounded-card bg-surface p-5">
          <label className="flex flex-col">
            <span className="mb-3 font-medium">Asal kelompok</span>
            <select
              className={INPUT_CLASS}
              value={String(jawaban.kelompok ?? "")}
              onChange={(e) => setJawaban((j) => ({ ...j, kelompok: e.target.value }))}
            >
              <option value="" disabled>
                Pilih kelompok
              </option>
              {daftarKelompok.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {desa === DESA_LAINNYA ? (
        <div className="flex flex-col gap-3 rounded-card bg-surface p-5">
          <label className="flex flex-col gap-2">
            <span className="font-medium">Nama desa</span>
            <input
              type="text"
              maxLength={60}
              className={INPUT_CLASS}
              value={String(jawaban.desa_lainnya ?? "")}
              onChange={(e) => setJawaban((j) => ({ ...j, desa_lainnya: e.target.value }))}
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="font-medium">Kelompok</span>
            <input
              type="text"
              maxLength={60}
              className={INPUT_CLASS}
              value={String(jawaban.kelompok ?? "")}
              onChange={(e) => setJawaban((j) => ({ ...j, kelompok: e.target.value }))}
            />
          </label>
        </div>
      ) : null}
    </>
  );
}
