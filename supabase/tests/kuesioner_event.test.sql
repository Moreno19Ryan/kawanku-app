-- =====================================================================
-- Tes migrasi 20261204090000_kuesioner_event (+ hapus & gabung jawaban):
-- kuesioner event publik.
-- anon hanya bisa menambah jawaban ke event terbuka, tidak bisa membaca;
-- hanya pengembang yang bisa membaca jawaban & membuka/menutup event.
-- Satu transaksi, di-rollback.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create schema uji;
grant usage on schema uji to anon, authenticated;
create table uji.hasil (no serial primary key, nama text not null, lulus boolean not null, catatan text);
grant insert, select on uji.hasil to anon, authenticated;
grant usage on sequence uji.hasil_no_seq to anon, authenticated;

create function uji.cek(p_nama text, p_kondisi boolean) returns void language plpgsql as $$
begin
  insert into uji.hasil (nama, lulus) values (p_nama, coalesce(p_kondisi, false));
end $$;

-- Jalankan p_sql apa adanya (tanpa RETURNING: anon tidak punya hak baca,
-- jadi INSERT ... RETURNING pasti ditolak). Lulus bila hasilnya sesuai
-- p_harus_berhasil. Efeknya tetap (dibatalkan di akhir lewat rollback).
create function uji.coba(p_nama text, p_sql text, p_harus_berhasil boolean)
returns void language plpgsql as $$
declare v_pesan text;
begin
  begin
    execute p_sql;
    v_pesan := null;
  exception when others then
    v_pesan := sqlerrm;
  end;
  insert into uji.hasil (nama, lulus, catatan) values (
    p_nama, (v_pesan is null) = p_harus_berhasil, v_pesan);
end $$;

-- Lulus bila p_sql GAGAL atau tidak menyentuh baris apa pun.
create function uji.harus_ditolak(p_nama text, p_sql text)
returns void language plpgsql as $$
declare v_pesan text; v_baris int;
begin
  begin
    execute 'with t as (' || p_sql || ') select count(*) from t' into v_baris;
    raise exception 'BARIS:%', v_baris;
  exception when others then
    v_pesan := sqlerrm;
  end;
  insert into uji.hasil (nama, lulus, catatan) values (
    p_nama, v_pesan not like 'BARIS:%' or v_pesan = 'BARIS:0', v_pesan);
end $$;

-- Lulus bila p_sql menyentuh minimal satu baris.
create function uji.harus_berhasil(p_nama text, p_sql text)
returns void language plpgsql as $$
declare v_pesan text; v_baris int;
begin
  begin
    execute 'with t as (' || p_sql || ') select count(*) from t' into v_baris;
    raise exception 'BARIS:%', v_baris;
  exception when others then
    v_pesan := sqlerrm;
  end;
  insert into uji.hasil (nama, lulus, catatan) values (
    p_nama, v_pesan like 'BARIS:%' and v_pesan <> 'BARIS:0', v_pesan);
end $$;

create function uji.sebagai(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_uid, true);
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
grant execute on all functions in schema uji to anon, authenticated;

-- Admin desa (bukan pengembang) & pengembang.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a5');
insert into public.admin (user_id, nama) values
  ('00000000-0000-0000-0000-0000000000a1', 'Desa'), ('00000000-0000-0000-0000-0000000000a5', 'Dev');
insert into public.penugasan_peran (user_id, peran_id)
select '00000000-0000-0000-0000-0000000000a1', id from public.peran where kode = 'admin_desa';
insert into public.penugasan_peran (user_id, peran_id)
select '00000000-0000-0000-0000-0000000000a5', id from public.peran where kode = 'pengembang';

-- Event uji (tertutup) di samping event bawaan migrasi (terbuka).
insert into public.events (slug, title, is_open) values ('uji-tertutup', 'Event uji tertutup', false);

select uji.cek('Event bawaan migrasi ada dan terbuka',
  exists (select 1 from public.events where slug = 'kuesioner-usia-mandiri-2026-12' and is_open));

-- ---------------------------------------------------------------------
-- anon (responden tanpa login)
-- ---------------------------------------------------------------------
set local role anon;
select uji.cek('Anon: bisa membaca daftar event (judul & status buka)',
  (select count(*) >= 2 from public.events));
select uji.coba('Anon: bisa mengirim jawaban ke event terbuka',
  $q$ insert into public.event_responses (event_slug, answers, user_agent_hash)
      values ('kuesioner-usia-mandiri-2026-12', '{"nama":"Uji","versi":1}', repeat('a', 64)) $q$, true);
select uji.coba('Anon: ditolak mengirim ke event tertutup',
  $q$ insert into public.event_responses (event_slug, answers)
      values ('uji-tertutup', '{"nama":"Uji"}') $q$, false);
select uji.coba('Anon: ditolak mengirim ke event yang tidak ada',
  $q$ insert into public.event_responses (event_slug, answers)
      values ('tidak-ada', '{"nama":"Uji"}') $q$, false);
select uji.coba('Anon: ditolak bila jawaban bukan objek JSON',
  $q$ insert into public.event_responses (event_slug, answers)
      values ('kuesioner-usia-mandiri-2026-12', '[1,2,3]') $q$, false);
select uji.coba('Anon: ditolak bila jawaban terlalu besar',
  $q$ insert into public.event_responses (event_slug, answers)
      values ('kuesioner-usia-mandiri-2026-12',
              jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 2000) i))) $q$, false);
select uji.coba('Anon: ditolak menentukan id/created_at sendiri',
  $q$ insert into public.event_responses (id, event_slug, answers)
      values (gen_random_uuid(), 'kuesioner-usia-mandiri-2026-12', '{"nama":"Uji"}') $q$, false);
select uji.harus_ditolak('Anon: tidak bisa membaca jawaban',
  $q$ select 1 from public.event_responses $q$);
select uji.harus_ditolak('Anon: tidak bisa mengubah jawaban',
  $q$ update public.event_responses set answers = '{}' returning 1 $q$);
select uji.harus_ditolak('Anon: tidak bisa menghapus jawaban',
  $q$ delete from public.event_responses returning 1 $q$);
select uji.harus_ditolak('Anon: tidak bisa membuka/menutup event',
  $q$ update public.events set is_open = false returning 1 $q$);
select uji.harus_ditolak('Anon: tidak bisa membuat event',
  $q$ insert into public.events (slug, title, is_open) values ('liar', 'Liar', true) returning 1 $q$);
reset role;

select uji.cek('Jawaban anon tersimpan (dilihat sebagai pemilik database)',
  (select count(*) = 1 from public.event_responses where event_slug = 'kuesioner-usia-mandiri-2026-12'));

-- ---------------------------------------------------------------------
-- Admin login yang bukan pengembang
-- ---------------------------------------------------------------------
set local role authenticated;
select uji.sebagai('00000000-0000-0000-0000-0000000000a1');
select uji.cek('Admin desa: tidak melihat jawaban',
  not exists (select 1 from public.event_responses));
select uji.harus_ditolak('Admin desa: tidak bisa membuka/menutup event',
  $q$ update public.events set is_open = false returning 1 $q$);
select uji.coba('Admin login: tidak bisa mengirim jawaban sebagai authenticated',
  $q$ insert into public.event_responses (event_slug, answers)
      values ('kuesioner-usia-mandiri-2026-12', '{"nama":"Uji"}') $q$, false);

-- ---------------------------------------------------------------------
-- Pengembang
-- ---------------------------------------------------------------------
select uji.sebagai('00000000-0000-0000-0000-0000000000a5');
select uji.cek('Pengembang: melihat jawaban',
  (select count(*) = 1 from public.event_responses));
select uji.harus_berhasil('Pengembang: bisa menutup event',
  $q$ update public.events set is_open = false where slug = 'kuesioner-usia-mandiri-2026-12' returning 1 $q$);
-- harus_berhasil membatalkan efeknya (lewat exception); tutup sungguhan
-- sebagai pengembang untuk skenario anon di bawah.
update public.events set is_open = false where slug = 'kuesioner-usia-mandiri-2026-12';
select uji.cek('Pengembang: event benar-benar tertutup',
  (select not is_open from public.events where slug = 'kuesioner-usia-mandiri-2026-12'));
select uji.harus_ditolak('Pengembang: tidak bisa mengubah slug event',
  $q$ update public.events set slug = 'ganti' where slug = 'uji-tertutup' returning 1 $q$);
reset role;
-- Admin desa juga tidak bisa menghapus.
set local role authenticated;
select uji.sebagai('00000000-0000-0000-0000-0000000000a1');
select uji.harus_ditolak('Admin desa: tidak bisa menghapus jawaban',
  $q$ delete from public.event_responses returning 1 $q$);
select uji.sebagai('00000000-0000-0000-0000-0000000000a5');
select uji.harus_berhasil('Pengembang: bisa menghapus jawaban',
  $q$ delete from public.event_responses returning 1 $q$);
reset role;
-- Hapus sungguhan satu jawaban tambahan, lalu cek jejaknya.
insert into public.event_responses (id, event_slug, answers)
values ('00000000-0000-0000-0000-00000000e001', 'uji-tertutup', '{"nama":"Trial"}');
set local role authenticated;
select uji.sebagai('00000000-0000-0000-0000-0000000000a5');
delete from public.event_responses where id = '00000000-0000-0000-0000-00000000e001';
reset role;
select uji.cek('Jawaban yang dihapus pengembang benar-benar hilang',
  not exists (select 1 from public.event_responses where id = '00000000-0000-0000-0000-00000000e001'));
select uji.cek('Hapus jawaban tercatat di jejak aktivitas',
  exists (select 1 from public.jejak_aktivitas
          where tabel = 'event_responses' and aksi = 'delete'
            and baris_id = '00000000-0000-0000-0000-00000000e001'));
select uji.cek('Jawaban lain tetap ada',
  (select count(*) = 1 from public.event_responses));

-- Gabungkan isian ganda (migrasi 20261207090000_gabung_respons_event).
insert into public.event_responses (id, event_slug, answers) values
  ('00000000-0000-0000-0000-00000000e101', 'uji-tertutup', '{"nama":"Maxal","usia":"21–24"}'),
  ('00000000-0000-0000-0000-00000000e102', 'uji-tertutup', '{"nama":"Muhammad Maxal","usia":"21–24"}'),
  ('00000000-0000-0000-0000-00000000e103', 'kuesioner-usia-mandiri-2026-12', '{"nama":"Lain event"}');
set local role anon;
select uji.coba('Anon: tidak bisa menggabungkan jawaban',
  $q$ select public.gabung_respons_event('00000000-0000-0000-0000-00000000e101',
      '00000000-0000-0000-0000-00000000e102', '{"nama":"X"}') $q$, false);
reset role;
set local role authenticated;
select uji.sebagai('00000000-0000-0000-0000-0000000000a1');
select uji.coba('Admin desa: tidak bisa menggabungkan jawaban',
  $q$ select public.gabung_respons_event('00000000-0000-0000-0000-00000000e101',
      '00000000-0000-0000-0000-00000000e102', '{"nama":"X"}') $q$, false);
select uji.harus_ditolak('Admin desa: tidak bisa mengubah jawaban langsung',
  $q$ update public.event_responses set answers = '{"nama":"X"}' returning 1 $q$);
select uji.sebagai('00000000-0000-0000-0000-0000000000a5');
select uji.coba('Pengembang: menggabungkan jawaban dari event berbeda ditolak',
  $q$ select public.gabung_respons_event('00000000-0000-0000-0000-00000000e101',
      '00000000-0000-0000-0000-00000000e103', '{"nama":"X"}') $q$, false);
select uji.coba('Pengembang: menggabungkan jawaban dengan dirinya sendiri ditolak',
  $q$ select public.gabung_respons_event('00000000-0000-0000-0000-00000000e101',
      '00000000-0000-0000-0000-00000000e101', '{"nama":"X"}') $q$, false);
select uji.coba('Pengembang: bisa menggabungkan dua jawaban',
  $q$ select public.gabung_respons_event('00000000-0000-0000-0000-00000000e102',
      '00000000-0000-0000-0000-00000000e101', '{"nama":"Muhammad Maxal","usia":"21–24","kegiatan":"Kuliah"}') $q$, true);
reset role;
select uji.cek('Gabung: jawaban yang disimpan berisi hasil gabungan',
  (select answers->>'nama' = 'Muhammad Maxal' and answers->>'kegiatan' = 'Kuliah' from public.event_responses
   where id = '00000000-0000-0000-0000-00000000e102'));
select uji.cek('Gabung: jawaban asli isian terbaru tersimpan di answers_asli',
  (select answers_asli->>'nama' = 'Muhammad Maxal' and not answers_asli ? 'kegiatan' from public.event_responses
   where id = '00000000-0000-0000-0000-00000000e102'));
select uji.cek('Gabung: isian lama TIDAK dihapus, utuh, dan ditandai arsip',
  (select answers->>'nama' = 'Maxal' and digabung_ke = '00000000-0000-0000-0000-00000000e102' from public.event_responses
   where id = '00000000-0000-0000-0000-00000000e101'));
set local role authenticated;
select uji.sebagai('00000000-0000-0000-0000-0000000000a5');
select uji.coba('Pengembang: isian yang sudah diarsipkan tidak bisa digabung lagi',
  $q$ select public.gabung_respons_event('00000000-0000-0000-0000-00000000e102',
      '00000000-0000-0000-0000-00000000e101', '{"nama":"X"}') $q$, false);
reset role;
select uji.cek('Gabung: ubah tercatat di jejak aktivitas',
  exists (select 1 from public.jejak_aktivitas
          where tabel = 'event_responses' and aksi = 'update'
            and baris_id = '00000000-0000-0000-0000-00000000e102'));
delete from public.event_responses where id in ('00000000-0000-0000-0000-00000000e102', '00000000-0000-0000-0000-00000000e103');
select uji.cek('Gabung: menghapus isian gabungan ikut menghapus arsipnya',
  not exists (select 1 from public.event_responses where id = '00000000-0000-0000-0000-00000000e101'));

-- Tanda bukan orang yang sama (migrasi 20261214150000_bukan_ganda).
insert into public.event_responses (id, event_slug, answers) values
  ('00000000-0000-0000-0000-00000000e201', 'kuesioner-usia-mandiri-2026-12', '{"nama":"Maxal"}'),
  ('00000000-0000-0000-0000-00000000e202', 'kuesioner-usia-mandiri-2026-12', '{"nama":"Muhammad Maxal"}');
set local role authenticated;
select uji.sebagai('00000000-0000-0000-0000-0000000000a1');
select uji.coba('Admin desa: tidak bisa menandai bukan orang yang sama',
  $q$ insert into public.event_bukan_ganda (respons_a, respons_b)
      values ('00000000-0000-0000-0000-00000000e201', '00000000-0000-0000-0000-00000000e202') $q$, false);
select uji.sebagai('00000000-0000-0000-0000-0000000000a5');
select uji.coba('Pengembang: bisa menandai bukan orang yang sama',
  $q$ insert into public.event_bukan_ganda (respons_a, respons_b)
      values ('00000000-0000-0000-0000-00000000e201', '00000000-0000-0000-0000-00000000e202') $q$, true);
select uji.coba('Pengembang: pasangan yang sama tidak bisa ditandai dua kali',
  $q$ insert into public.event_bukan_ganda (respons_a, respons_b)
      values ('00000000-0000-0000-0000-00000000e201', '00000000-0000-0000-0000-00000000e202') $q$, false);
select uji.coba('Pengembang: pasangan harus urut (a < b)',
  $q$ insert into public.event_bukan_ganda (respons_a, respons_b)
      values ('00000000-0000-0000-0000-00000000e202', '00000000-0000-0000-0000-00000000e201') $q$, false);
reset role;
set local role anon;
select uji.coba('Anon: tidak bisa membaca tanda bukan orang yang sama',
  $q$ select 1 from public.event_bukan_ganda $q$, false);
reset role;
delete from public.event_responses where id = '00000000-0000-0000-0000-00000000e201';
select uji.cek('Bukan ganda: tanda ikut terhapus bila isiannya dihapus',
  not exists (select 1 from public.event_bukan_ganda where respons_b = '00000000-0000-0000-0000-00000000e202'));
delete from public.event_responses where id = '00000000-0000-0000-0000-00000000e202';

-- Perapian nama (migrasi 20261207100000_rapikan_nama_kuesioner).
select uji.cek('Rapikan nama: kapital tiap kata, sisanya kecil',
  private.rapikan_nama_orang('  muhammad   RIZKY al-fatih ') = 'Muhammad Rizky Al-Fatih');
select uji.cek('Rapikan nama: singkatan & apostrof',
  private.rapikan_nama_orang('M. rizky nur''AINI') = 'M. Rizky Nur''aini');

-- Setelah ditutup, anon langsung ditolak.
set local role anon;
select uji.coba('Anon: ditolak setelah event ditutup pengembang',
  $q$ insert into public.event_responses (event_slug, answers)
      values ('kuesioner-usia-mandiri-2026-12', '{"nama":"Uji"}') $q$, false);
reset role;

-- Kode kiriman (migrasi 20261214090000_kirim_id_event_responses): kiriman
-- ulang dengan kode yang sama ditolak, tanpa kode tetap boleh.
update public.events set is_open = true where slug = 'kuesioner-usia-mandiri-2026-12';
set local role anon;
select uji.coba('Anon: bisa mengirim dengan kode kiriman',
  $q$ insert into public.event_responses (event_slug, answers, kirim_id)
      values ('kuesioner-usia-mandiri-2026-12', '{"nama":"Uji"}', '00000000-0000-0000-0000-0000000000c1') $q$, true);
select uji.coba('Anon: kiriman ulang dengan kode yang sama ditolak',
  $q$ insert into public.event_responses (event_slug, answers, kirim_id)
      values ('kuesioner-usia-mandiri-2026-12', '{"nama":"Uji"}', '00000000-0000-0000-0000-0000000000c1') $q$, false);
select uji.coba('Anon: kiriman tanpa kode tetap boleh berulang',
  $q$ insert into public.event_responses (event_slug, answers)
      values ('kuesioner-usia-mandiri-2026-12', '{"nama":"Uji"}') $q$, true);
reset role;
select uji.cek('Kode kiriman: hanya satu baris berkode tersimpan',
  (select count(*) = 1 from public.event_responses where kirim_id = '00000000-0000-0000-0000-0000000000c1'));

-- Batas jumlah kiriman per event.
update public.events set is_open = true, max_responses = 1 where slug = 'kuesioner-usia-mandiri-2026-12';
set local role anon;
select uji.cek('Batas kiriman: event dianggap tidak terbuka saat penuh',
  not public.event_terbuka('kuesioner-usia-mandiri-2026-12'));
select uji.coba('Batas kiriman: anon ditolak saat penuh',
  $q$ insert into public.event_responses (event_slug, answers)
      values ('kuesioner-usia-mandiri-2026-12', '{"nama":"Uji"}') $q$, false);
reset role;

select ok(lulus, nama || coalesce(' — ' || catatan, '')) from uji.hasil order by no;
select cmp_ok((select count(*)::int from uji.hasil), '>=', 40, 'Jumlah skenario kuesioner event');
select * from finish();
rollback;
