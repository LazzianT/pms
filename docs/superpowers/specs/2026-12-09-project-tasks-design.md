# Rancangan: Task Proyek

## Tujuan
Klik proyek membuka halaman detail untuk melihat dan mengelola task proyek, termasuk tanggal rencana dan status aktual, dengan izin berbeda untuk owner dan anggota.

## Cakupan
- Semua anggota workspace dapat melihat detail proyek dan task-nya.
- Hanya owner workspace yang dapat membuat, mengedit, atau menghapus task. Edit mencakup judul/deskripsi dan tanggal rencana mulai/selesai.
- Anggota workspace dapat mengubah status task menjadi selesai atau belum selesai serta memilih tanggal selesai aktual.
- Setiap perubahan status dan tanggal aktual dicatat sebagai riwayat. Membuka kembali task tidak menghapus catatan terdahulu.
- Halaman proyek menampilkan daftar task dan riwayat terkait.

## Bukan cakupan
- Penugasan task ke orang tertentu, komentar, lampiran, notifikasi, subtasks, atau dashboard progress agregat.
- Mengubah atau menghapus proyek dari halaman detail, kecuali navigasi kembali ke daftar proyek.

## Pendekatan
1. **Halaman detail proyek dengan tabel task dan tabel riwayat terpisah (dipilih).** Relasi dan izin mudah ditegakkan di SQL; riwayat dapat dibaca tanpa menimpa catatan lama.
2. Menaruh riwayat dalam JSON pada tabel task. Lebih sedikit tabel, tetapi query, audit, dan pembaruan atomik lebih rumit.

## Perilaku dan aturan data
- Rute detail menggunakan workspace ID dan project ID; server memvalidasi keanggotaan workspace serta kepemilikan sebelum operasi.
- Task mempunyai nama/deskripsi, tanggal mulai dan selesai rencana, serta status saat ini.
- Pembaruan status atau tanggal selesai aktual mencatat snapshot status baru dan tanggal aktual (nullable saat dibuka kembali), aktor, dan waktu perubahan ke tabel riwayat dalam transaksi yang sama.
- Perubahan yang mengirim nilai sama tanpa perubahan status/tanggal aktual tidak membuat baris riwayat.
- Perubahan status `done` wajib memiliki tanggal selesai aktual; status belum selesai boleh mengirim tanggal aktual kosong. Riwayat lama tetap immutable.
- Validasi tanggal rencana: format kalender valid dan tanggal selesai tidak mendahului tanggal mulai. Tanggal aktual pilihan pengguna tidak harus sama dengan hari ini.
- Tabel/kolom baru harus mengikuti objek SQL Server yang benar-benar dipakai di lingkungan aktif; jangan mengubah atau membuat ulang tabel proyek yang sudah ada.

## UI
- Tambah rute detail proyek; nama proyek pada daftar menjadi tautan/tombol yang bisa diakses keyboard.
- Daftar task menunjukkan status, rentang tanggal rencana, tanggal selesai aktual jika ada, dan kontrol sesuai peran.
- Owner mendapat form tambah/edit/hapus task; anggota mendapat kontrol status dan tanggal aktual saja.
- Tampilkan loading, empty, validation, dan error state; layout responsif dan reduced-motion mengikuti gaya workspace.

## Verifikasi
- Tes API untuk autentikasi, akses anggota, owner-only CRUD task, validasi rentang tanggal, serta riwayat saat selesai dan dibuka kembali.
- Tes SQL store untuk transaksi task dan audit, serta UI untuk rute/detail dan kontrol berbasis peran.
- Jalankan suite dan build. Uji click-through desktop/mobile bila browser tersedia.

## Keputusan yang sudah ditetapkan
Halaman detail proyek; riwayat terpisah; owner mengelola metadata/tanggal rencana task; anggota workspace mengelola status dan tanggal aktual; tanggal aktual dipilih pengguna; reopening mempertahankan riwayat.