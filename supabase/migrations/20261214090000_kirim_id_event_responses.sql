-- =====================================================================
-- Kiriman kuesioner tidak tercatat dua kali (Reno, 14 Des 2026)
--
-- Temuan: satu responden tercatat 4 kali dalam 3 menit, berpasangan
-- persis sama. Penyebab paling mungkin: jawaban sudah tersimpan, tetapi
-- balasan server tidak sampai ke HP (sinyal lemah), sehingga form
-- meminta "coba kirim lagi" dan jawaban yang sama terkirim ulang.
--
-- Perbaikan: setiap isian di perangkat membawa kode kiriman acak
-- (kirim_id, dibuat di perangkat, disimpan bersama draf). Kiriman ulang
-- dengan kode yang sama ditolak unique index; aplikasi menganggapnya
-- sudah terkirim. Kolom boleh kosong (baris lama & kiriman tanpa kode).
-- =====================================================================

alter table public.event_responses add column kirim_id uuid;
comment on column public.event_responses.kirim_id is
  'Kode kiriman dari perangkat (sekali per isian). Kiriman ulang dengan kode yang sama ditolak.';

create unique index event_responses_kirim_id_unik
  on public.event_responses (event_slug, kirim_id)
  where kirim_id is not null;

grant insert (kirim_id) on public.event_responses to anon;
