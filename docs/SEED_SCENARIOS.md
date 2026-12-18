# Data contoh Curvis

Foto pada `public/demo/foto-*.webp` merupakan gambar sintetis untuk contoh menu, bukan dokumentasi pengiriman nyata. Gunakan hanya pada dataset demonstrasi.

Seed utama sudah menyediakan dapur valid, ditangguhkan, dan kedaluwarsa, pengiriman aktif, pemeriksaan lolos, deviasi porsi, penundaan yang selesai, laporan warga, serta hak jawab.

Untuk menambah contoh alert pada partisi sandbox, jalankan pada deployment pengembangan yang dituju:

```bash
bunx convex run seed:seedAll
bunx convex run seed:upgradeDemoPhotos
bunx convex run sandbox:seedAlertScenarios
```

Perintah kedua dapat dijalankan berulang tanpa menggandakan batch. Ia menambah contoh penahanan lokal, penundaan lintas sekolah, batas waktu habis, dan penarikan resmi untuk tiga sekolah Tembalang. Alert aktif dapat muncul berurutan setelah masing-masing dikonfirmasi. `sandbox:resetSandbox` menghapus data sandbox dan mengembalikan seed awal, sehingga perintah penambahan perlu dijalankan kembali.

`seed:seedProduction` tidak memperbarui dataset yang sudah ada. Jangan menjalankan `seed:refreshDemoDataset` pada data yang ingin dipertahankan karena operasi tersebut menghapus dan membuat ulang partisi utama.

`seed:upgradeDemoPhotos` hanya mengganti referensi ilustrasi bawaan seed yang lama dan mencatat perubahannya dalam rantai audit. Foto yang diunggah pengguna tidak disentuh. Antarmuka masuk standar memakai dataset utama, sedangkan empat alert tambahan berada di sandbox yang terisolasi.
