-- =====================================================================
-- Rapikan penulisan nama di jawaban kuesioner event (Reno, 7 Des 2026)
--
-- Huruf awal setiap kata kapital, sisanya kecil, termasuk sesudah tanda
-- hubung; spasi berulang dirapikan ("muhammad  RIZKY al-fatih" →
-- "Muhammad Rizky Al-Fatih"). Sama dengan rapikanNamaOrang()
-- (src/lib/teks/nama.ts) yang kini dipakai form & validasi server, jadi
-- isian baru langsung rapi. Hanya baris yang berubah yang ditulis; setiap
-- perubahan tercatat di Jejak aktivitas (trigger catat_jejak).
-- =====================================================================

create or replace function private.rapikan_nama_orang(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select string_agg(
           (select string_agg(upper(left(b, 1)) || lower(substr(b, 2)), '-' order by ub)
              from regexp_split_to_table(k, '-') with ordinality as t2(b, ub)),
           ' ' order by uk)
    from regexp_split_to_table(btrim(regexp_replace(p, '\s+', ' ', 'g')), ' ') with ordinality as t1(k, uk)
$$;
revoke all on function private.rapikan_nama_orang(text) from public, anon, authenticated;

update public.event_responses
   set answers = jsonb_set(answers, '{nama}', to_jsonb(private.rapikan_nama_orang(answers ->> 'nama')))
 where jsonb_typeof(answers -> 'nama') = 'string'
   and btrim(answers ->> 'nama') <> ''
   and private.rapikan_nama_orang(answers ->> 'nama') is distinct from answers ->> 'nama';
