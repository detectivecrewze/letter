# Demo Letter untuk storefront

Empat ID showcase khusus berada di `demo-projects.js`: `fya-demo-classic`, `fya-demo-airmail`, `fya-demo-ribbon`, dan `fya-demo-vintage`. Setiap project memakai `templateType` yang sesuai. Keempat entry HTML memuat data showcase sebelum renderer mulai; renderer menggunakan data tersebut hanya bila ID cocok persis. ID customer lainnya tetap dimuat dari Worker seperti sebelumnya.

Tidak ada perubahan KV, surat customer, playlist, pricing Studio, atau isi project `letter-test`. Gift demo tidak memerlukan token Studio atau penulisan data produksi. Ini mengatasi masalah project demo bersama yang datanya memilih Vintage sehingga Ribbon dialihkan ke template yang salah.

Storefront pada worktree `codex/letter-delivery-addon` menunjuk URL demo baru. Aldo sudah mengizinkan push dan deployment produksi. Frontend Letter dirilis sebelum storefront memakai pemetaan tersebut, melalui integrasi GitHub–Vercel pada repo `detectivecrewze/letter`.

QA lokal memeriksa popup empat template, Ribbon desktop/mobile setelah animasi selesai, buka/tutup berulang, URL customer pada empat renderer, dan redirect lama Ribbon ke template tersimpan. Data customer saat QA memakai fixture; tidak membaca atau mengubah surat customer nyata. Tidak ada klaim pengujian iPhone/Safari fisik.

Screenshot dan laporan ada di `Valentine-Platform/tmp/letter-delivery/storefront/docs/letter-delivery/`.
