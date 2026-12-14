"use server";

import { refresh } from "next/cache";
import { bacaAdmin, punyaIzin } from "@/lib/auth/admin";
import type { StateAksi } from "@/lib/pengaturan/actions";
import { createClient } from "@/lib/supabase/server";
import { gabungJawaban } from "./ganda";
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
 * pengembang). Seluruh isi jawaban disatukan (`gabungJawaban`) dan disimpan
 * di isian terbaru; tidak ada isian yang dihapus: isi asli isian terbaru
 * disalin ke `answers_asli`, isian lama ditandai `digabung_ke` (arsip).
 * Satu transaksi lewat RPC gabung_respons_event (RLS & aal2 tetap
 * pembatasnya; tercatat di Jejak aktivitas).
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

  const { data, error } = await supabase.from("event_responses").select("id, answers, created_at").eq("event_slug", slug).in("id", [simpan, buang]);
  const utama = data?.find((r) => r.id === simpan);
  const lain = data?.find((r) => r.id === buang);
  if (error || !utama || !lain) return { galat: "Mohon maaf, jawaban tidak ditemukan. Silakan muat ulang halaman." };

  // Urut waktu isi: isian yang lebih baru menjadi dasar jawaban gabungan.
  const urut = [utama, lain].sort((x, y) => String(x.created_at).localeCompare(String(y.created_at)));
  const hasil = gabungJawaban(urut.map((r) => r.answers as Jawaban));

  const { error: galatGabung } = await supabase.rpc("gabung_respons_event", { p_simpan: simpan, p_buang: buang, p_answers: hasil });
  if (galatGabung) return { galat: "Mohon maaf, jawaban belum berhasil digabungkan. Silakan coba lagi." };

  refresh();
  return { pesan: "Jawaban sudah digabungkan. Isian aslinya tetap tersimpan sebagai arsip." };
}

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Tandai dua isian "bukan orang yang sama" (hanya pengembang; RLS & aal2
 * tetap pembatasnya, tercatat di Jejak aktivitas). Pasangan ini tidak
 * muncul lagi di Kemungkinan orang yang sama dan tidak ditandai ganda di
 * ekspor CSV. Isian tidak diubah sama sekali.
 */
export async function tandaiBukanGanda(_prev: StateAksi, formData: FormData): Promise<StateAksi> {
  const supabase = await createClient();
  const admin = await bacaAdmin(supabase);
  if (!admin || !punyaIzin(admin, "sistem.kelola")) {
    return { galat: "Mohon maaf, tindakan ini di luar wewenang akun ini." };
  }

  const a = String(formData.get("a") ?? "").toLowerCase();
  const b = String(formData.get("b") ?? "").toLowerCase();
  if (!POLA_UUID.test(a) || !POLA_UUID.test(b) || a === b) return { galat: "Mohon maaf, pilih dua jawaban yang berbeda." };

  const [respons_a, respons_b] = a < b ? [a, b] : [b, a];
  const { error } = await supabase.from("event_bukan_ganda").insert({ respons_a, respons_b });
  // 23505 = sudah pernah ditandai: anggap berhasil.
  if (error && error.code !== "23505") return { galat: "Mohon maaf, tanda belum berhasil disimpan. Silakan coba lagi." };

  refresh();
  return { pesan: "Ditandai bukan orang yang sama." };
}

/** Batalkan tanda "bukan orang yang sama"; pasangannya bisa muncul lagi. */
export async function batalkanBukanGanda(_prev: StateAksi, formData: FormData): Promise<StateAksi> {
  const supabase = await createClient();
  const admin = await bacaAdmin(supabase);
  if (!admin || !punyaIzin(admin, "sistem.kelola")) {
    return { galat: "Mohon maaf, tindakan ini di luar wewenang akun ini." };
  }

  const id = String(formData.get("id") ?? "");
  const { data, error } = await supabase.from("event_bukan_ganda").delete().eq("id", id).select("id");
  if (error || !data?.length) return { galat: "Mohon maaf, tanda belum berhasil dibatalkan. Silakan coba lagi." };

  refresh();
  return { pesan: "Tanda dibatalkan." };
}
