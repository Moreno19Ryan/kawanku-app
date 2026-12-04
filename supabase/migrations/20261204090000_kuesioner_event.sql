-- =====================================================================
-- Kuesioner event publik (Reno, 4 Des 2026)
--
-- Tindak lanjut FGD Penerobosan Muda-Mudi: kuesioner Usia Mandiri diisi
-- peserta dari berbagai desa di Bekasi Timur, TANPA login, di halaman
-- publik /kuesioner/usia-mandiri. Sengaja terpisah dari sistem internal:
-- tidak menyentuh jamaah, absensi, atau auth.
--
-- Tabel generik supaya bisa dipakai event berikutnya:
--   events          : daftar event (slug, judul, buka/tutup)
--   event_responses : jawaban (jsonb), satu baris per kiriman
--
-- Akses:
--   anon       : boleh membaca daftar event (judul & status buka saja) dan
--                INSERT jawaban, hanya selama eventnya terbuka. Tidak bisa
--                membaca, mengubah, atau menghapus jawaban.
--   pengembang : (sistem.kelola) satu-satunya yang bisa membaca jawaban dan
--                membuka/menutup event.
-- Insert dikirim aplikasi dari server (route handler) dengan client anon
-- tanpa sesi; secret key tidak dipakai. Database tetap menjaga bentuk
-- dasar jawaban, jadi kiriman langsung lewat API pun tidak bisa merusak.
-- =====================================================================

create table public.events (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  title      text not null check (length(btrim(title)) between 1 and 200),
  is_open    boolean not null default false,
  -- Batas kasar jumlah kiriman per event, supaya tidak bisa dibanjiri.
  max_responses integer not null default 5000 check (max_responses between 1 and 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.events is
  'Event publik (kuesioner tanpa login). is_open = false menolak kiriman baru.';
create trigger set_updated_at before update on public.events
  for each row execute function private.set_updated_at();

create table public.event_responses (
  id              uuid primary key default gen_random_uuid(),
  event_slug      text not null references public.events (slug) on update cascade on delete restrict,
  answers         jsonb not null,
  user_agent_hash text check (user_agent_hash ~ '^[0-9a-f]{64}$'),
  created_at      timestamptz not null default now(),
  constraint event_responses_answers_objek check (jsonb_typeof(answers) = 'object'),
  constraint event_responses_answers_ukuran check (pg_column_size(answers) <= 16384)
);
comment on table public.event_responses is
  'Jawaban event publik. Hanya pengembang yang bisa membaca.';
create index event_responses_slug_waktu_idx on public.event_responses (event_slug, created_at desc);

-- Event terbuka dan belum melewati batas kiriman. Security definer supaya
-- kebijakan insert anon bisa memeriksanya tanpa hak baca jawaban. Sengaja
-- di schema public (anon tidak punya akses ke schema private, dan tidak
-- perlu dibuka): yang dibocorkan hanya status buka event, yang memang
-- sudah publik lewat tabel events.
create function public.event_terbuka(p_slug text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.slug = p_slug
      and e.is_open
      and (select count(*) from public.event_responses r where r.event_slug = e.slug) < e.max_responses
  );
$$;
revoke all on function public.event_terbuka(text) from public;
grant execute on function public.event_terbuka(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Hak tabel
-- ---------------------------------------------------------------------
revoke all on public.events from anon, authenticated;
grant select (slug, title, is_open) on public.events to anon, authenticated;
grant select on public.events to authenticated;
grant update (is_open) on public.events to authenticated;

revoke all on public.event_responses from anon, authenticated;
grant insert (event_slug, answers, user_agent_hash) on public.event_responses to anon;
grant select on public.event_responses to authenticated;

alter table public.events enable row level security;
alter table public.event_responses enable row level security;

-- Daftar event: info publik (judul & status buka), untuk tombol & halaman.
create policy events_select on public.events
  for select to anon, authenticated
  using (true);
create policy events_update on public.events
  for update to authenticated
  using (private.boleh('sistem.kelola', null))
  with check (private.boleh('sistem.kelola', null));

-- Jawaban: anon hanya menambah, hanya ke event yang terbuka.
create policy event_responses_insert on public.event_responses
  for insert to anon
  with check (public.event_terbuka(event_slug));
create policy event_responses_select on public.event_responses
  for select to authenticated
  using (private.boleh('sistem.kelola', null));

-- Verifikasi dua langkah (CLAUDE.md): tabel public baru wajib ikut.
create policy wajib_aal2 on public.events as restrictive for all to authenticated
  using ((select private.aal_cukup())) with check ((select private.aal_cukup()));
create policy wajib_aal2 on public.event_responses as restrictive for all to authenticated
  using ((select private.aal_cukup())) with check ((select private.aal_cukup()));

-- ---------------------------------------------------------------------
-- Event pertama: Kuesioner Usia Mandiri (sharing session 6 Des 2026).
-- ---------------------------------------------------------------------
insert into public.events (slug, title, is_open)
values ('kuesioner-usia-mandiri-2026-12', 'Kuesioner Usia Mandiri', true);
