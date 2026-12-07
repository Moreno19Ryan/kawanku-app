"use server";

import { refresh } from "next/cache";
import { bacaAdmin, punyaIzin } from "@/lib/auth/admin";
import type { StateAksi } from "@/lib/pengaturan/actions";
import { createClient } from "@/lib/supabase/server";
import { gabungJawaban, type SumberJawaban } from "./ganda";
import type { Jawaban } from "./usia-mandiri";

/** Buka/tutup event publik (hanya pengembang; RLS tetap pembatasnya). */
export async function ubahStatusEvent(_prev: StateAksi, formData: FormData): Promise<StateAksi> {
  const supabase = await createClient();
  const admin = await bacaAdmin(supabase);
  if (!admin || !punyaIzin(admin, "sistem.kelola")) {
    return { galat: "Mohon maaf, tindakan ini di luar wewenang akun ini." };
  }

  const slug = String(formData.get("slug") ?? "");
  const buka = formData.get("buka") === "1";
  const { data, error } = await supabase
    .from("events")
    .update({ is_open: buka })
    .eq("slug", slug)
    .select("id");
  if (error || !data?.length) return { galat: "Mohon maaf, status event belum berhasil diubah. Silakan coba lagi." };

  refresh();
  return { pesan: buka ? "Kuesioner dibuka. Tombol di halaman masuk tampil lagi." : "Kuesioner ditutup. Kiriman baru ditolak." };
}

/**
 * Hapus satu jawaban kuesioner (hanya pengembang; RLS & aal2 tetap
 * pembatasnya, tercatat di Jejak aktivitas). Tombolnya memakai dua kali
 * konfirmasi (TombolHapusRespons).
 */
export async function hapusResponsEvent(_prev: StateAksi, formData: FormData): Promise<StateAksi> {
  const supabase = await createClient();
  const admin = await bacaAdmin(supabase);
  if (!admin || !punyaIzin(admin, "sistem.kelola")) {
    return { galat: "Mohon maaf, tindakan ini di luar wewenang akun ini." };
  }
  if (String(formData.get("konfirmasi") ?? "").trim().toUpperCase() !== "HAPUS") {
    return { galat: "Mohon ketik HAPUS untuk melanjutkan." };
  }

  const id = String(formData.get("id") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const { data, error } = await supabase.from("event_responses").delete().eq("id", id).eq("event_slug", slug).select("id");
  if (error || !data?.length) return { galat: "Mohon maaf, jawaban belum berhasil dihapus. Silakan coba lagi." };

  refresh();
  return { pesan: "Jawaban sudah dihapus." };
}

/**
 * Gabungkan dua jawaban yang kemungkinan dari orang yang sama (hanya
 * pengembang). Jawaban gabungan disimpan di `simpan`, lalu `buang` dihapus,
 * dalam satu transaksi lewat RPC gabung_respons_event (RLS & aal2 tetap
 * pembatasnya; tercatat di Jejak aktivitas). Untuk setiap pertanyaan yang
 * jawabannya berbeda, form mengirim `pilih:<kunci>` = "simpan" | "buang";
 * bagian yang kosong di satu sisi otomatis diisi dari sisi lain.
 */
export async function gabungResponsEvent(_prev: StateAksi, formData: FormData): Promise<StateAksi> {
  const supabase = await createClient();
  const admin = await bacaAdmin(supabase);
  if (!admin || !punyaIzin(admin, "sistem.kelola")) {
    return { galat: "Mohon maaf, tindakan ini di luar wewenang akun ini." };
  }

  const simpan = String(formData.get("simpan") ?? "");
  const buang = String(formData.get("buang") ?? "");
  const slug = String(formData.get("slug") ?? "");
  if (!simpan || !buang || simpan === buang) return { galat: "Mohon maaf, pilih dua jawaban yang berbeda." };

  const { data, error } = await supabase.from("event_responses").select("id, answers").eq("event_slug", slug).in("id", [simpan, buang]);
  const utama = data?.find((r) => r.id === simpan);
  const lain = data?.find((r) => r.id === buang);
  if (error || !utama || !lain) return { galat: "Mohon maaf, jawaban tidak ditemukan. Silakan muat ulang halaman." };

  const pilihan: Record<string, SumberJawaban> = {};
  for (const [k, v] of formData.entries()) {
    if (!k.startsWith("pilih:")) continue;
    pilihan[k.slice(6)] = v === "buang" ? "lain" : v === "keduanya" ? "keduanya" : "utama";
  }
  const hasil = gabungJawaban(utama.answers as Jawaban, lain.answers as Jawaban, pilihan);

  const { error: galatGabung } = await supabase.rpc("gabung_respons_event", { p_simpan: simpan, p_buang: buang, p_answers: hasil });
  if (galatGabung) return { galat: "Mohon maaf, jawaban belum berhasil digabungkan. Silakan coba lagi." };

  refresh();
  return { pesan: "Dua jawaban sudah digabungkan menjadi satu." };
}
