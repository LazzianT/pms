# Desain: Tombol kembali dari workspace detail

- **Tujuan:** Setelah memilih workspace tertentu, pengguna dapat kembali ke daftar workspace dengan jelas.
- **Perilaku:** Tambahkan tombol `Kembali ke daftar workspace` pada header detail workspace. Tombol menavigasi ke `/workspace`; halaman overview menampilkan daftar nama workspace, tanpa workspace detail atau panel anggota terpilih.
- **Batasan:** Hanya UI workspace; pertahankan pemilihan workspace, routing yang ada, copy lain, responsivitas, akses keyboard, dan tanpa dependensi baru.
- **Pendekatan:** (A) Tombol di header dekat breadcrumb, direkomendasikan karena kontekstual dan hemat ruang; (B) tombol di sidebar, selalu terlihat tetapi menambah elemen permanen. Dipilih A sesuai arahan pengguna.
- **Validasi:** Tes kontrak route/tombol; uji browser pada detail workspace, klik kembali, pastikan URL `/workspace` dan daftar workspace tampil. Jalankan tes relevan.
