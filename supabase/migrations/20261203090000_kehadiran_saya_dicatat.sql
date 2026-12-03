-- =====================================================================
-- Riwayat kehadiran generus menampilkan jam tercatat (A1c lanjutan).
-- kehadiran_saya() ditambah kolom dicatat_at & jalur dari public.absensi:
-- jam tercatat di server (bukan jam perangkat), sama dengan rekap admin.
-- Kolom kembalian berubah, jadi fungsi dibuat ulang (drop + create);
-- isi & aturan aksesnya sama dengan 20261022040000_beranda_generus.
-- =====================================================================

drop function if exists public.kehadiran_saya(integer);

create function public.kehadiran_saya(p_batas integer default 120)
returns table (
  sesi_id uuid,
  nama text,
  mulai timestamptz,
  status text,
  alasan_izin public.alasan_izin,
  dicatat_at timestamptz,
  jalur public.jalur_absensi
)
language sql
stable
security definer
set search_path = ''
as $$
  with saya as (
    select j.* from public.jamaah j where j.id = private.jamaah_saya()
  )
  select s.id, s.nama, s.mulai,
         coalesce(a.status::text,
                  case when s.ditutup or coalesce(s.selesai, s.mulai + interval '3 hours') < now()
                       then 'alpa' else 'berjalan' end),
         a.alasan_izin,
         a.dicatat_at,
         a.jalur
  from saya j
  join public.sesi_absensi s
    on (s.kelompok_id is null or s.kelompok_id = j.kelompok_id)
   and (not s.hanya_generus
        or private.termasuk_generus(j.tanggal_lahir, j.tahun_lahir, j.status_pernikahan, j.status_sekolah))
   and s.mulai <= now()
   and s.mulai >= j.created_at - interval '1 day'
  left join public.absensi a on a.sesi_id = s.id and a.jamaah_id = j.id
  order by s.mulai desc
  limit least(greatest(coalesce(p_batas, 120), 1), 500);
$$;

revoke all on function public.kehadiran_saya(integer) from public, anon;
grant execute on function public.kehadiran_saya(integer) to authenticated;
