-- =====================================================================
-- Tanda "bukan orang yang sama" untuk pasangan isian kuesioner (Reno, 14 Des 2026)
--
-- Pasangan yang sudah diperiksa pengembang dan ternyata dua orang berbeda
-- dicatat di sini supaya tidak muncul lagi di "Kemungkinan orang yang
-- sama" dan tidak ditandai ganda di ekspor CSV. Pasangan disimpan urut
-- (respons_a < respons_b) supaya satu pasangan hanya punya satu baris.
-- Bila salah satu isian dihapus, tandanya ikut terhapus (cascade).
-- Hanya pengembang (sistem.kelola + aal2) yang bisa membaca & mengubah.
-- =====================================================================

create table public.event_bukan_ganda (
  id uuid primary key default gen_random_uuid(),
  respons_a uuid not null references public.event_responses (id) on delete cascade,
  respons_b uuid not null references public.event_responses (id) on delete cascade,
  dibuat_oleh uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_bukan_ganda_urut check (respons_a < respons_b),
  constraint event_bukan_ganda_unik unique (respons_a, respons_b)
);
comment on table public.event_bukan_ganda is
  'Pasangan isian kuesioner yang sudah diperiksa pengembang: bukan orang yang sama.';
create index event_bukan_ganda_respons_b_idx on public.event_bukan_ganda (respons_b);

create trigger set_updated_at before update on public.event_bukan_ganda
  for each row execute function private.set_updated_at();
create trigger catat_jejak after insert or update or delete on public.event_bukan_ganda
  for each row execute function private.catat_jejak();

-- Kedua isian harus dari event yang sama.
create function private.cek_bukan_ganda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(distinct event_slug) from public.event_responses
       where id in (new.respons_a, new.respons_b)) <> 1 then
    raise exception 'Mohon maaf, kedua jawaban berasal dari event yang berbeda.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.cek_bukan_ganda() from public, anon, authenticated;
create trigger cek_bukan_ganda before insert or update on public.event_bukan_ganda
  for each row execute function private.cek_bukan_ganda();

alter table public.event_bukan_ganda enable row level security;
revoke all on public.event_bukan_ganda from anon, authenticated;
grant select, insert, delete on public.event_bukan_ganda to authenticated;

create policy event_bukan_ganda_select on public.event_bukan_ganda
  for select to authenticated using (private.boleh('sistem.kelola', null));
create policy event_bukan_ganda_insert on public.event_bukan_ganda
  for insert to authenticated with check (private.boleh('sistem.kelola', null));
create policy event_bukan_ganda_delete on public.event_bukan_ganda
  for delete to authenticated using (private.boleh('sistem.kelola', null));
create policy wajib_aal2 on public.event_bukan_ganda as restrictive for all to authenticated
  using ((select private.aal_cukup())) with check ((select private.aal_cukup()));
