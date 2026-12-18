# Desain: Pencarian dan Anggota Proyek

- **Tujuan:** Memilih anggota proyek melalui pencarian nama HRIS, menampilkan nama dan NIP, serta mencegah anggota yang sudah terdaftar ditambahkan lagi.
- **Pendekatan:** (1) Cegah duplikasi pilihan di modal saja; tidak mengetahui anggota proyek tersimpan. (2) Tambah pencarian HRIS dan relasi anggota proyek persisten; dipilih karena memenuhi kebutuhan deduplikasi sesungguhnya.
- **Cakupan:** Modal Tambah proyek mencari karyawan HRIS setelah input minimal 2 karakter dan menyimpan pilihan sebagai anggota proyek saat pembuatan. Untuk penambahan berikutnya, sediakan aksi kelola anggota proyek yang mencari karyawan selain yang sudah terdaftar. Tambahkan tabel relasi proyek-anggota. Tetap tambahkan anggota terpilih ke workspace sesuai perilaku sekarang.
- **Batasan:** Tanpa dependency baru. Parameter SQL harus terikat; hanya owner workspace dapat mencari/menambah anggota. Pertahankan route dan behavior lama di luar perubahan ini. Batasi hasil pencarian agar pencarian luas tidak membebani HRIS.
- **UI:** Input ketik dengan dropdown hasil bernama, pilihan menampilkan nama + NIP, dapat dipilih/dihapus, dan tidak dapat dipilih dua kali. Saat membuat proyek, kirim array NIP terpilih; saat mengelola proyek tersimpan, endpoint mengecualikan anggota yang sudah tercatat. Validasi server tetap otoritatif.
- **Kegagalan yang dihindari:** Duplikasi dalam pilihan, duplikasi concurrent, hasil pencarian berisi anggota proyek, pencarian tanpa autentikasi/izin, dan SQL injection melalui teks pencarian.
- **Verifikasi:** Tes route (auth, owner, pencarian, exclusion, batas hasil), store/migrasi, pemilihan UI dan submit; jalankan `npm test` dan `npm run build`.
