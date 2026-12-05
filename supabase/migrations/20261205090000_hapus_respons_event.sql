-- =====================================================================
-- Hapus jawaban kuesioner event (Reno, 5 Des 2026)
--
-- Pengembang perlu membuang jawaban uji coba / isian yang salah dari
-- halaman rekap (/dev/event/[slug]). Hanya pemegang sistem.kelola (dan
-- aal2 lewat kebijakan wajib_aal2 yang sudah ada) yang boleh menghapus.
-- Anon dan admin lain tetap tidak bisa. Setiap penghapusan tercatat di
-- Jejak aktivitas (trigger catat_jejak).
-- Di aplikasi, tombol hapus memakai dua kali konfirmasi.
-- =====================================================================

grant delete on public.event_responses to authenticated;

create policy event_responses_delete on public.event_responses
  for delete to authenticated
  using (private.boleh('sistem.kelola', null));

create trigger catat_jejak after delete on public.event_responses
  for each row execute function private.catat_jejak();
