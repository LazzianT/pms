# Desain: Dropdown prioritas proyek

- **Tujuan:** Samakan tampilan pemilihan prioritas proyek dengan modal tambah proyek.
- **Perilaku:** Ganti dropdown prioritas native dengan kontrol custom yang mempertahankan label `Prioritas`, nilai dan opsi saat ini (Rendah, Sedang, Tinggi), serta nilai default Sedang. Pilihan dikirim lewat field form `priority` seperti sebelumnya.
- **Aksesibilitas:** Bisa dibuka dan dipilih dengan keyboard, mengumumkan label dan nilai terpilih, menutup dengan Escape, serta mempertahankan indikator fokus.
- **Batasan:** Ubah hanya kontrol prioritas di modal tambah proyek. Tanpa dependensi baru; tanggal tetap native.
- **Pendekatan:** Native select dengan CSS paling sederhana, tetapi opsi dropdown tetap bergantung browser; custom dropdown memberi tampilan konsisten dan kontrol penuh, dengan tanggung jawab aksesibilitas lebih besar. Dipilih custom sesuai arahan pengguna.
- **Validasi:** Tes opsi, default/nilai form, dan aksesibilitas; uji buka/pilih/tutup dengan mouse dan keyboard di browser; jalankan tes terkait.
