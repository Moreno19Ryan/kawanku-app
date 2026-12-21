"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleCheck, Lock, RotateCw, Send, UserPlus, WifiOff } from "lucide-react";
import { DESA_BOARDING, DESA_LAINNYA, PILIHAN_DESA, kelompokDesa } from "@/config/wilayah-bekasi-timur";
import { buttonClass } from "@/components/ui/button";
import { INPUT_CLASS } from "@/components/ui/input";
import { ucapanSyukur } from "@/lib/label";
import { HOBI_LAINNYA, KELOMPOK_HOBI } from "@/lib/pendataan/hobi";
import { DAFTAR_PEKERJAAN } from "@/lib/pendataan/pekerjaan";
import { DAFTAR_SUKU } from "@/lib/pendataan/suku";
import {
  BATAS_BERAT,
  BATAS_TINGGI,
  DAPUKAN,
  JENIS_KELAMIN,
  LANGKAH,
  PENDIDIKAN,
  PENGISI,
  galatLangkah,
  olehPengurus,
  perluKelompok,
  pilihanStatus,
  usiaDari,
  type Jawaban,
} from "@/lib/pendataan/usia-nikah";
import { rapikanNamaOrang } from "@/lib/teks/nama";

type Draf = { jawaban: Jawaban; langkah: number; mulaiAt: number | null; kirimId?: string };
type Status = "isi" | "mengirim" | "gagal" | "selesai";

const JUMLAH = LANGKAH.length;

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
  } catch {}
}
function hapus(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}
function buatKirimId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Formulir Pendataan Muda-Mudi Usia Nikah: Pembuka → 4 langkah → selesai.
 * Bisa diisi sendiri atau oleh pengurus (satu HP untuk banyak orang: tombol
 * "Isi data berikutnya" mengosongkan isian). Progres disimpan sementara di
 * perangkat sampai terkirim. Validasi sama dengan server (galatLangkah).
 */
export function FormUsiaNikah({ slug }: { slug: string }) {
  const KEY_DRAF = `kk-pendataan-${slug}-draf`;
  const [siap, setSiap] = useState(false);
  const [langkah, setLangkah] = useState(0);
  const [j, setJ] = useState<Jawaban>({});
  const [mulaiAt, setMulaiAt] = useState<number | null>(null);
  const [kirimId, setKirimId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("isi");
  const [galatKirim, setGalatKirim] = useState("");
  const [terkirim, setTerkirim] = useState<Jawaban>({});
  const honeypot = useRef<HTMLInputElement>(null);
  const atas = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- pulihkan draf sekali dari localStorage setelah mount */
    const d = baca<Draf>(KEY_DRAF);
    if (d && typeof d === "object" && d.jawaban && typeof d.jawaban === "object") {
      setJ(d.jawaban);
      setLangkah(Math.min(Math.max(Number(d.langkah) || 0, 0), JUMLAH));
      setMulaiAt(typeof d.mulaiAt === "number" ? d.mulaiAt : null);
      setKirimId(typeof d.kirimId === "string" ? d.kirimId : null);
    }
    setSiap(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [KEY_DRAF]);

  useEffect(() => {
    if (!siap || status === "selesai") return;
    if (langkah === 0 && Object.keys(j).length === 0) return;
    tulis(KEY_DRAF, { jawaban: j, langkah, mulaiAt, kirimId: kirimId ?? undefined } satisfies Draf);
  }, [siap, status, j, langkah, mulaiAt, kirimId, KEY_DRAF]);

  const galat = useMemo(() => (langkah >= 1 ? galatLangkah(langkah - 1, j) : []), [langkah, j]);

  const ubah = (key: string, nilai: unknown) =>
    setJ((x) => {
      const baru = { ...x, [key]: nilai };
      // Status menyesuaikan jenis kelamin; kelompok menyesuaikan desa.
      if (key === "jenis_kelamin" && !pilihanStatus(nilai).includes(String(x.status))) delete baru.status;
      if (key === "desa") {
        delete baru.kelompok;
        delete baru.desa_lainnya;
      }
      return baru;
    });

  function pindah(ke: number) {
    setLangkah(ke);
    setGalatKirim("");
    if (status === "gagal") setStatus("isi");
    requestAnimationFrame(() => atas.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  /** Isi data orang berikutnya: data pengisi (pengurus) dipertahankan, data orangnya dikosongkan. */
  function isiLagi() {
    const tetap: Jawaban = olehPengurus(terkirim)
      ? {
          diisi_oleh: terkirim.diisi_oleh,
          nama_pengurus: terkirim.nama_pengurus,
          desa: terkirim.desa,
          desa_lainnya: terkirim.desa_lainnya,
          kelompok: terkirim.kelompok,
          nama_ki: terkirim.nama_ki,
          hp_ki: terkirim.hp_ki,
          nama_pnkb: terkirim.nama_pnkb,
          hp_pnkb: terkirim.hp_pnkb,
        }
      : {};
    hapus(KEY_DRAF);
    setJ(tetap);
    setMulaiAt(Date.now());
    setKirimId(null);
    setStatus("isi");
    pindah(1);
  }

  async function kirim() {
    if (galat.length || status === "mengirim") return;
    setStatus("mengirim");
    setGalatKirim("");
    const durasiDetik = mulaiAt ? Math.round((Date.now() - mulaiAt) / 1000) : 0;
    const kode = kirimId ?? buatKirimId();
    if (!kirimId) {
      setKirimId(kode);
      tulis(KEY_DRAF, { jawaban: j, langkah, mulaiAt, kirimId: kode } satisfies Draf);
    }
    try {
      const res = await fetch(`/api/kuesioner/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: j, durasiDetik, kirimId: kode, kk_tt: honeypot.current?.value ?? "" }),
      });
      const isi = (await res.json().catch(() => null)) as { ok?: boolean; galat?: string } | null;
      if (!res.ok || !isi?.ok) {
        setGalatKirim(isi?.galat ?? "Mohon maaf, data belum terkirim. Silakan coba kirim lagi.");
        setStatus("gagal");
        return;
      }
      setTerkirim(j);
      setKirimId(null);
      hapus(KEY_DRAF);
      setStatus("selesai");
      requestAnimationFrame(() => atas.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch {
      setGalatKirim("Mohon maaf, sinyal sedang lemah sehingga data belum terkirim. Isian masih tersimpan, silakan coba kirim lagi.");
      setStatus("gagal");
    }
  }

  if (!siap) return <div className="h-80 animate-pulse rounded-card bg-surface" aria-busy="true" />;

  if (status === "selesai") {
    const pengurus = olehPengurus(terkirim);
    const jk = pengurus ? null : terkirim.jenis_kelamin === "Laki-laki" ? "L" : terkirim.jenis_kelamin === "Perempuan" ? "P" : null;
    return (
      <div ref={atas} className="scroll-mt-4 rounded-card bg-surface p-6 text-center">
        <CircleCheck className="mx-auto size-14 text-success" aria-hidden />
        <h2 className="mt-4 text-xl font-semibold">{ucapanSyukur(jk)}</h2>
        <p className="mt-2 text-muted">Data {pengurus ? `${String(terkirim.nama)} ` : ""}sudah tercatat.</p>
        <div className="mt-6 border-t border-border pt-5">
          <p className="text-sm text-muted">
            {pengurus ? "Masih ada yang perlu didata? Data pengisi, wilayah, dan kontak kelompok tetap terisi." : "Perangkat ini bisa dipakai bergantian."}
          </p>
          <button type="button" onClick={isiLagi} className={buttonClass("kedua", "mt-3 h-12 w-full text-base")}>
            <UserPlus className="size-5" aria-hidden />
            Isi data berikutnya
          </button>
        </div>
      </div>
    );
  }

  if (langkah === 0) {
    return (
      <div ref={atas} className="scroll-mt-4 rounded-card bg-surface p-6">
        <p className="leading-relaxed">
          Pendataan ini membantu Tim Pernikahan &amp; Keluarga Bahagia (PNKB) mengenal muda-mudi usia nikah ({18} tahun ke atas) di
          Daerah Bekasi Timur. Bisa diisi sendiri atau oleh pengurus, sekitar 5 menit. Semua isian wajib.
        </p>
        <p className="mt-4 flex gap-2 rounded-card bg-primary-soft p-4 text-sm text-primary">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          Data dijaga kerahasiaannya: hanya dibaca pengembang KawanKu dan Tim PNKB, tidak ditampilkan ke publik.
        </p>
        <button
          type="button"
          onClick={() => {
            if (mulaiAt === null) setMulaiAt(Date.now());
            pindah(1);
          }}
          className={buttonClass("utama", "mt-6 h-12 w-full text-base")}
        >
          Mulai
          <ArrowRight className="size-5" aria-hidden />
        </button>
      </div>
    );
  }

  const terakhir = langkah === JUMLAH;
  return (
    <div ref={atas} className="scroll-mt-4">
      <Progres langkah={langkah} />
      <div className="mt-4 flex flex-col gap-4">
        <h2 className="text-lg font-semibold">{LANGKAH[langkah - 1].judul}</h2>
        {langkah === 1 ? <Langkah1 j={j} ubah={ubah} /> : null}
        {langkah === 2 ? <Langkah2 j={j} ubah={ubah} /> : null}
        {langkah === 3 ? <Langkah3 j={j} ubah={ubah} /> : null}
        {langkah === 4 ? <Langkah4 j={j} ubah={ubah} /> : null}
      </div>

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
            <button type="button" onClick={kirim} disabled={galat.length > 0 || status === "mengirim"} className={buttonClass("utama", "h-12 flex-1 text-base")}>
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
            <button type="button" onClick={() => pindah(langkah + 1)} disabled={galat.length > 0} className={buttonClass("utama", "h-12 flex-1 text-base")}>
              Lanjut
              <ArrowRight className="size-5" aria-hidden />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

type PropsLangkah = { j: Jawaban; ubah: (key: string, nilai: unknown) => void };
const s = (v: unknown) => (v === undefined || v === null ? "" : String(v));

function Progres({ langkah }: { langkah: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs font-medium text-muted">
        <span>
          Langkah {langkah} dari {JUMLAH}
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-pill bg-surface-muted" role="progressbar" aria-valuemin={0} aria-valuemax={JUMLAH} aria-valuenow={langkah}>
        <div className="h-full rounded-pill bg-primary transition-[width] duration-300 ease-oneui" style={{ width: `${(langkah / JUMLAH) * 100}%` }} />
      </div>
    </div>
  );
}

function Kartu({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-3 rounded-card bg-surface p-5">{children}</div>;
}

function Isian({
  label,
  nilai,
  ubah,
  ket,
  nama = false,
  ...lain
}: { label: string; nilai: unknown; ubah: (v: string) => void; ket?: string; nama?: boolean } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange"
>) {
  return (
    <label className="flex flex-col gap-2">
      <span className="font-medium leading-snug">{label}</span>
      <input
        className={INPUT_CLASS}
        value={s(nilai)}
        onChange={(e) => ubah(e.target.value)}
        onBlur={nama ? () => ubah(rapikanNamaOrang(s(nilai))) : undefined}
        autoCapitalize={nama ? "words" : undefined}
        {...lain}
      />
      {ket ? <span className="text-xs text-muted">{ket}</span> : null}
    </label>
  );
}

function Pilih({ label, nilai, opsi, ubah }: { label: string; nilai: unknown; opsi: readonly string[]; ubah: (v: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <span className="font-medium leading-snug">{label}</span>
      <div className="flex flex-wrap gap-2">
        {opsi.map((o) => {
          const terpilih = nilai === o;
          return (
            <label
              key={o}
              className={`flex min-h-11 cursor-pointer items-center rounded-pill border px-4 text-[0.95rem] transition-colors duration-200 ease-oneui has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40 ${
                terpilih ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface-muted"
              }`}
            >
              <input type="radio" className="sr-only" checked={terpilih} onChange={() => ubah(o)} />
              {o}
            </label>
          );
        })}
      </div>
    </div>
  );
}

function Daftar({ label, nilai, opsi, ubah, placeholder }: { label: string; nilai: unknown; opsi: readonly string[]; ubah: (v: string) => void; placeholder: string }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="font-medium leading-snug">{label}</span>
      <select className={INPUT_CLASS} value={s(nilai)} onChange={(e) => ubah(e.target.value)}>
        <option value="" disabled>
          {placeholder}
        </option>
        {opsi.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function Langkah1({ j, ubah }: PropsLangkah) {
  return (
    <>
      <Kartu>
        <Pilih label="Data ini diisi oleh" nilai={j.diisi_oleh} opsi={PENGISI} ubah={(v) => ubah("diisi_oleh", v)} />
        {olehPengurus(j) ? (
          <Isian label="Nama pengurus yang mengisi" nilai={j.nama_pengurus} ubah={(v) => ubah("nama_pengurus", v)} maxLength={60} nama autoComplete="name" />
        ) : null}
      </Kartu>
      <label className="flex cursor-pointer gap-3 rounded-card bg-primary-soft p-5 text-sm">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={j.persetujuan === true} onChange={(e) => ubah("persetujuan", e.target.checked)} />
        <span>Data ini diisi atas sepengetahuan dan persetujuan yang bersangkutan.</span>
      </label>
    </>
  );
}

function Langkah2({ j, ubah }: PropsLangkah) {
  const usia = usiaDari(j.tanggal_lahir);
  return (
    <>
      <Kartu>
        <Isian label="Nama lengkap" nilai={j.nama} ubah={(v) => ubah("nama", v)} maxLength={60} nama autoComplete="off" />
        <Pilih label="Jenis kelamin" nilai={j.jenis_kelamin} opsi={JENIS_KELAMIN} ubah={(v) => ubah("jenis_kelamin", v)} />
      </Kartu>
      <Kartu>
        <Isian label="Tempat lahir" nilai={j.tempat_lahir} ubah={(v) => ubah("tempat_lahir", v)} maxLength={60} nama />
        <Isian
          label="Tanggal lahir"
          type="date"
          nilai={j.tanggal_lahir}
          ubah={(v) => ubah("tanggal_lahir", v)}
          ket={usia !== null ? `Usia ${usia} tahun` : undefined}
        />
        <div className="flex flex-col gap-2">
          <span className="font-medium">Anak ke- … dari … bersaudara</span>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
            <input className={INPUT_CLASS} inputMode="numeric" aria-label="Anak ke" placeholder="Anak ke" value={s(j.anak_ke)} onChange={(e) => ubah("anak_ke", e.target.value.replace(/\D/g, "").slice(0, 2))} />
            <span className="text-muted">dari</span>
            <input className={INPUT_CLASS} inputMode="numeric" aria-label="Jumlah bersaudara" placeholder="Bersaudara" value={s(j.jumlah_saudara)} onChange={(e) => ubah("jumlah_saudara", e.target.value.replace(/\D/g, "").slice(0, 2))} />
          </div>
        </div>
        <Isian label="Suku" nilai={j.suku} ubah={(v) => ubah("suku", v)} maxLength={60} list="daftar-suku" placeholder="Ketik untuk mencari, mis. Sunda" ket="Pilih dari daftar, atau ketik sendiri bila tidak ada." />
        <datalist id="daftar-suku">
          {DAFTAR_SUKU.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      </Kartu>
      <Kartu>
        <div className="grid grid-cols-2 gap-3">
          <Isian label="Tinggi badan (cm)" inputMode="numeric" nilai={j.tinggi_cm} ubah={(v) => ubah("tinggi_cm", v.replace(/[^\d]/g, "").slice(0, 3))} placeholder={`${BATAS_TINGGI[0]}–${BATAS_TINGGI[1]}`} />
          <Isian label="Berat badan (kg)" inputMode="numeric" nilai={j.berat_kg} ubah={(v) => ubah("berat_kg", v.replace(/[^\d]/g, "").slice(0, 3))} placeholder={`${BATAS_BERAT[0]}–${BATAS_BERAT[1]}`} />
        </div>
        {j.jenis_kelamin ? (
          <Pilih label="Status" nilai={j.status} opsi={pilihanStatus(j.jenis_kelamin)} ubah={(v) => ubah("status", v)} />
        ) : (
          <p className="text-sm text-muted">Pilihan status muncul setelah jenis kelamin dipilih.</p>
        )}
      </Kartu>
    </>
  );
}

function Langkah3({ j, ubah }: PropsLangkah) {
  const hobi = Array.isArray(j.hobi) ? (j.hobi as string[]) : [];
  const ganti = (h: string) => ubah("hobi", hobi.includes(h) ? hobi.filter((x) => x !== h) : [...hobi, h]);
  return (
    <>
      <Kartu>
        <Daftar label="Pendidikan terakhir" nilai={j.pendidikan} opsi={PENDIDIKAN} ubah={(v) => ubah("pendidikan", v)} placeholder="Pilih pendidikan" />
        <Isian label="Pekerjaan" nilai={j.pekerjaan} ubah={(v) => ubah("pekerjaan", v)} maxLength={80} list="daftar-pekerjaan" placeholder="Ketik untuk mencari, mis. Guru" ket="Pilih dari daftar, atau ketik sendiri bila tidak ada." />
        <datalist id="daftar-pekerjaan">
          {DAFTAR_PEKERJAAN.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      </Kartu>
      <div role="group" aria-label="Hobi" className="flex flex-col gap-3 rounded-card bg-surface p-5">
        <span className="font-medium">
          Hobi <span className="font-normal text-muted">· boleh lebih dari satu ({hobi.length} dipilih)</span>
        </span>
        {[...KELOMPOK_HOBI, { judul: "Lain", hobi: [HOBI_LAINNYA] }].map((k) => (
          <div key={k.judul}>
            {k.judul !== "Lain" ? <p className="mb-2 text-xs font-medium text-muted">{k.judul}</p> : null}
            <div className="flex flex-wrap gap-2">
              {k.hobi.map((h) => {
                const terpilih = hobi.includes(h);
                return (
                  <label
                    key={h}
                    className={`flex min-h-10 cursor-pointer items-center rounded-pill border px-3.5 text-sm transition-colors duration-200 ease-oneui has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40 ${
                      terpilih ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface-muted"
                    }`}
                  >
                    <input type="checkbox" className="sr-only" checked={terpilih} onChange={() => ganti(h)} />
                    {h}
                  </label>
                );
              })}
            </div>
          </div>
        ))}
        {hobi.includes(HOBI_LAINNYA) ? (
          <input className={INPUT_CLASS} maxLength={100} placeholder="Tuliskan hobi lainnya" aria-label="Hobi lainnya" value={s(j.hobi_lainnya)} onChange={(e) => ubah("hobi_lainnya", e.target.value)} />
        ) : null}
      </div>
      <Kartu>
        <Daftar label="Dapukan" nilai={j.dapukan} opsi={DAPUKAN} ubah={(v) => ubah("dapukan", v)} placeholder="Pilih salah satu" />
        {olehPengurus(j) ? (
          <label className="flex flex-col gap-2">
            <span className="font-medium">Akhlaq</span>
            <span className="text-xs text-muted">Keterangan singkat dari pengurus, bukan nilai atau peringkat.</span>
            <textarea rows={3} maxLength={300} className={`${INPUT_CLASS} h-auto py-3`} value={s(j.akhlaq)} onChange={(e) => ubah("akhlaq", e.target.value)} />
          </label>
        ) : null}
      </Kartu>
    </>
  );
}

function Langkah4({ j, ubah }: PropsLangkah) {
  const desa = s(j.desa);
  return (
    <>
      <Kartu>
        <Daftar label="Desa" nilai={j.desa} opsi={PILIHAN_DESA} ubah={(v) => ubah("desa", v)} placeholder="Pilih desa" />
        {desa === DESA_LAINNYA ? <Isian label="Nama desa" nilai={j.desa_lainnya} ubah={(v) => ubah("desa_lainnya", v)} maxLength={60} /> : null}
        {perluKelompok(desa) && desa !== DESA_LAINNYA ? (
          <Daftar label="Kelompok" nilai={j.kelompok} opsi={kelompokDesa(desa)} ubah={(v) => ubah("kelompok", v)} placeholder="Pilih kelompok" />
        ) : null}
        {desa === DESA_LAINNYA ? <Isian label="Kelompok" nilai={j.kelompok} ubah={(v) => ubah("kelompok", v)} maxLength={60} /> : null}
        {desa === DESA_BOARDING ? <p className="text-sm text-muted">Boarding/Pondok/KCM tidak memakai kelompok.</p> : null}
      </Kartu>
      <Kartu>
        <Isian label="Nama KI kelompok" nilai={j.nama_ki} ubah={(v) => ubah("nama_ki", v)} maxLength={60} nama />
        <Isian label="No. HP KI kelompok" type="tel" inputMode="tel" nilai={j.hp_ki} ubah={(v) => ubah("hp_ki", v)} maxLength={20} placeholder="0812xxxxxxxx" />
      </Kartu>
      <Kartu>
        <Isian label="Nama Tim PNKB kelompok" nilai={j.nama_pnkb} ubah={(v) => ubah("nama_pnkb", v)} maxLength={60} nama />
        <Isian label="No. HP Tim PNKB kelompok" type="tel" inputMode="tel" nilai={j.hp_pnkb} ubah={(v) => ubah("hp_pnkb", v)} maxLength={20} placeholder="0812xxxxxxxx" />
        <p className="text-xs text-muted">Kontak yang bersangkutan sengaja tidak diminta: semua lewat KI atau Tim PNKB kelompok.</p>
      </Kartu>
    </>
  );
}
