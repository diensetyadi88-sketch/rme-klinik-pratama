# RME Klinik Pratama — Tahap 3 (koneksi Supabase awal)

## Sudah disiapkan
- Supabase URL dinormalisasi ke root project (tanpa `/rest/v1/`).
- Publishable key dimasukkan ke konfigurasi browser.
- Login email/password memakai Supabase Auth.
- Pemeriksaan keanggotaan klinik dan role.
- Tambah dan baca daftar pasien online.
- PWA shell/cache dasar.

## Penting
Ini bukan RME siap produksi. Modul cloud yang terhubung saat ini hanya login dan data pasien. Fitur offline transaksi + antrean sinkronisasi belum ada; cache hanya menyimpan shell aplikasi. Jangan input data pasien nyata dulu.

Sebelum uji:
1. Pastikan `clinic_id` pada `app.js` sama dengan ID klinik hasil SQL bootstrap.
2. Pastikan user dapat login di Supabase Auth.
3. Pastikan RLS aktif dan kebijakan benar. Coba dengan akun non-admin untuk menguji larangan akses.
4. Deploy melalui HTTPS (misalnya hosting statis). Jangan memakai `file://`.
5. Publishable key memang untuk client, tetapi semua akses data wajib dilindungi RLS. Jangan pernah menambahkan secret/service_role key ke browser.

Aplikasi memakai `@supabase/supabase-js` v2 dari CDN dan `signInWithPassword` sesuai dokumentasi Supabase.
