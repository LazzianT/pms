# Desain: Kontrol Custom Modal Proyek

- **Tujuan:** Dropdown Prioritas dan kalender tanggal mulai/selesai di modal Tambah proyek mengikuti gaya PMS, tetap mudah diakses.
- **Cakupan:** `client/WorkspacePage.jsx`, `client/styles.css`, tes client. Pertahankan nama field, format nilai, validasi, submit, dan perilaku modal.
- **Bukan cakupan:** dependency baru, perubahan API/data, atau custom dropdown anggota.
- **Pendekatan:** (1) date-picker library, kalender lengkap tetapi menambah dependency; (2) kontrol native distyling, sederhana tetapi UI kalender/opsi tetap native; (3) custom select Prioritas dan kalender minimal dengan React/CSS bawaan, tanpa dependency dan mendekati gaya yang diminta. Dipilih (3) atas arahan pengguna: tanpa dependency.
- **Implementasi:** Prioritas jadi button/listbox accessible dengan value tetap `low|medium|high`. Tanggal memakai kalender custom kecil dengan navigasi bulan, pemilihan tanggal, serta input `type=date` tersembunyi/terhubung untuk nilai dan validasi native. Pertahankan field `planStartDate` dan `planEndDate`, dukung keyboard, klik luar/Escape, dan layout mobile.
- **Alasan visual:** Kontrol custom memakai border tipis, biru pastel, sudut lembut agar konsisten dengan modal; kalender ber-grid untuk memudahkan pemindaian tanggal.
- **Verifikasi:** Tes perilaku value dan aksesibilitas, `npm test`, `npm run build`; inspeksi browser bila sesi tersedia.
