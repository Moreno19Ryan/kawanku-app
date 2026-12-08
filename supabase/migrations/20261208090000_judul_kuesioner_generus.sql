-- Kuesioner Usia Mandiri diperluas menjadi Kuesioner Generus (usia pelajar
-- hingga usia mandiri, 8 Des 2026). Slug tetap, supaya jawaban lama tetap
-- satu event dengan jawaban baru; hanya judul tampilan yang berubah
-- (tombol di halaman masuk, judul laporan, panel pengembang).
update public.events
set title = 'Kuesioner Generus'
where slug = 'kuesioner-usia-mandiri-2026-12';
