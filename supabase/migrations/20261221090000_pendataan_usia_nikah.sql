-- Pendataan Muda-Mudi Usia Nikah (Tim PNKB, se-Daerah Bekasi Timur).
-- Memakai tabel event yang sudah ada (events/event_responses, RLS: anon hanya
-- bisa mengirim saat event terbuka; baca hanya sistem.kelola). Dibuat dalam
-- keadaan TERTUTUP; dibuka pengembang lewat saklar di halaman event.
insert into public.events (slug, title, is_open)
values ('pendataan-usia-nikah-2026-12', 'Pendataan Muda-Mudi Usia Nikah', false)
on conflict (slug) do nothing;
