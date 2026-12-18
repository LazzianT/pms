# Rancangan: Dropdown anggota proyek mengambang

- **Tujuan:** Saat memilih anggota, hasil pencarian tidak mengubah tinggi form/card; dropdown tampil di lapisan teratas dan bergerak halus.
- **Cakupan:** Picker tambah anggota di modal buat proyek dan kelola anggota. Pencarian, pilihan, penyimpanan, rute, dan hak akses tetap seperti sekarang.
- **Bukan cakupan:** Portal, dependensi baru, perubahan endpoint, serta desain ulang modal.
- **Pendekatan:** (1) Dropdown `position: absolute` di dalam picker, direkomendasikan karena markup sudah memiliki container relatif dan ini perubahan terkecil; (2) render lewat portal, lebih tahan clipping tetapi menambah kode dan pengelolaan posisi. Pilihan: pendekatan 1; atur stacking agar dropdown melewati isi modal tanpa mengubah alur dokumen.
- **Motion/direction:** Ikuti gaya modal PMS yang ada; ENERGY 1 / RHYTHM 1 / MOTION 2. Animasi opacity dan gerak vertikal singkat hanya untuk menandai hasil muncul, tanpa mengalihkan fokus.
- **Ketahanan:** Hasil tetap bisa dipilih dengan keyboard, tidak menutupi input, dapat discroll saat panjang, menghormati `prefers-reduced-motion`, dan tidak menyebabkan overflow horizontal di layar kecil.
- **Verifikasi:** Tes picker yang ada, seluruh `npm test`, `npm run build`; visual browser tidak tersedia saat ini.
