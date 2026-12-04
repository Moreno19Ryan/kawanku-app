"use server";

import { refresh } from "next/cache";
import { bacaAdmin, punyaIzin } from "@/lib/auth/admin";
import type { StateAksi } from "@/lib/pengaturan/actions";
import { createClient } from "@/lib/supabase/server";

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
