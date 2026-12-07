-- =====================================================================
-- Gabungkan isian ganda kuesioner event (Reno, 7 Des 2026)
--
-- Satu orang bisa mengisi dua kali (kadang dengan nama berbeda). Halaman
-- rekap (/dev/event/[slug]) mendeteksinya lalu menawarkan "Gabungkan":
-- jawaban gabungan disimpan di satu baris dan baris lainnya dihapus, dalam
-- satu transaksi lewat RPC gabung_respons_event (security invoker: batasnya
-- tetap RLS, yaitu hanya pemegang sistem.kelola + aal2 lewat wajib_aal2).
-- Ubah & hapus tercatat di Jejak aktivitas (trigger catat_jejak).
-- =====================================================================

-- Hanya kolom answers yang boleh diubah.
grant update (answers) on public.event_responses to authenticated;

create policy event_responses_update on public.event_responses
  for update to authenticated
  using (private.boleh('sistem.kelola', null))
  with check (private.boleh('sistem.kelola', null));

-- Jejak aktivitas: sebelumnya hanya hapus, sekarang ubah & hapus.
drop trigger if exists catat_jejak on public.event_responses;
create trigger catat_jejak after update or delete on public.event_responses
  for each row execute function private.catat_jejak();

create or replace function public.gabung_respons_event(p_simpan uuid, p_buang uuid, p_answers jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_slug_simpan text;
  v_slug_buang  text;
begin
  if p_simpan is null or p_buang is null or p_simpan = p_buang then
    raise exception 'Mohon maaf, pilih dua jawaban yang berbeda.' using errcode = '22023';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'Mohon maaf, jawaban gabungan tidak valid.' using errcode = '22023';
  end if;

  -- Baris yang tidak terlihat (bukan pengembang) dianggap tidak ada.
  select event_slug into v_slug_simpan from public.event_responses where id = p_simpan for update;
  select event_slug into v_slug_buang from public.event_responses where id = p_buang for update;
  if v_slug_simpan is null or v_slug_buang is null then
    raise exception 'Mohon maaf, jawaban tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_slug_simpan <> v_slug_buang then
    raise exception 'Mohon maaf, kedua jawaban berasal dari event yang berbeda.' using errcode = '22023';
  end if;

  update public.event_responses set answers = p_answers where id = p_simpan;
  if not found then
    raise exception 'Mohon maaf, jawaban tidak bisa diubah.' using errcode = '42501';
  end if;
  delete from public.event_responses where id = p_buang;
  if not found then
    raise exception 'Mohon maaf, jawaban ganda tidak bisa dihapus.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.gabung_respons_event(uuid, uuid, jsonb) from public, anon;
grant execute on function public.gabung_respons_event(uuid, uuid, jsonb) to authenticated;
