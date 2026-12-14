-- =====================================================================
-- Gabungkan isian ganda tanpa menghapus isian aslinya (Reno, 14 Des 2026)
--
-- Sebelumnya "Gabungkan" menyimpan jawaban gabungan di isian terbaru lalu
-- MENGHAPUS isian lama. Sekarang tidak ada isian yang dihapus:
--   - isian terbaru menyimpan jawaban gabungan (dihitung di laporan), dan
--     isi aslinya disalin ke `answers_asli` (sekali, saat pertama digabung);
--   - isian lama tetap utuh, ditandai `digabung_ke` = id isian terbaru,
--     dan tidak dihitung lagi di laporan (arsip).
-- Bila isian gabungan dihapus pengembang, arsipnya ikut terhapus (cascade),
-- supaya tidak muncul kembali sebagai isian aktif.
-- =====================================================================

alter table public.event_responses
  add column digabung_ke uuid references public.event_responses (id) on delete cascade,
  add column answers_asli jsonb,
  add constraint event_responses_digabung_bukan_diri check (digabung_ke is null or digabung_ke <> id),
  add constraint event_responses_answers_asli_objek check (answers_asli is null or jsonb_typeof(answers_asli) = 'object');
comment on column public.event_responses.digabung_ke is
  'Isian ini sudah digabungkan ke isian lain (arsip, tidak dihitung di laporan).';
comment on column public.event_responses.answers_asli is
  'Jawaban asli isian ini sebelum menerima jawaban gabungan.';
create index event_responses_digabung_ke_idx on public.event_responses (digabung_ke) where digabung_ke is not null;

grant update (answers_asli, digabung_ke) on public.event_responses to authenticated;

create or replace function public.gabung_respons_event(p_simpan uuid, p_buang uuid, p_answers jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_simpan public.event_responses;
  v_buang  public.event_responses;
begin
  if p_simpan is null or p_buang is null or p_simpan = p_buang then
    raise exception 'Mohon maaf, pilih dua jawaban yang berbeda.' using errcode = '22023';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'Mohon maaf, jawaban gabungan tidak valid.' using errcode = '22023';
  end if;

  -- Baris yang tidak terlihat (bukan pengembang) dianggap tidak ada.
  select * into v_simpan from public.event_responses where id = p_simpan for update;
  select * into v_buang from public.event_responses where id = p_buang for update;
  if v_simpan.id is null or v_buang.id is null then
    raise exception 'Mohon maaf, jawaban tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_simpan.event_slug <> v_buang.event_slug then
    raise exception 'Mohon maaf, kedua jawaban berasal dari event yang berbeda.' using errcode = '22023';
  end if;
  if v_simpan.digabung_ke is not null or v_buang.digabung_ke is not null then
    raise exception 'Mohon maaf, salah satu jawaban sudah digabungkan sebelumnya. Silakan muat ulang halaman.' using errcode = '22023';
  end if;

  update public.event_responses
     set answers_asli = coalesce(answers_asli, answers), answers = p_answers
   where id = p_simpan;
  if not found then
    raise exception 'Mohon maaf, jawaban tidak bisa diubah.' using errcode = '42501';
  end if;
  -- Isian lama (beserta arsip yang dulu digabung ke sana) menjadi arsip isian terbaru.
  update public.event_responses set digabung_ke = p_simpan where id = p_buang or digabung_ke = p_buang;
  if not found then
    raise exception 'Mohon maaf, jawaban lama tidak bisa diarsipkan.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.gabung_respons_event(uuid, uuid, jsonb) from public, anon;
grant execute on function public.gabung_respons_event(uuid, uuid, jsonb) to authenticated;
