# Catatan Q&A & Checklist Video Demo - Curvis

Catatan ringkas untuk persiapan rekaman video demo (16-18 Des) dan sesi tanya jawab babak final (27 Jan 2027).

## Pertanyaan Teknis & Regulasi yang Perlu Disiapkan

| Topik Pertanyaan | Poin Jawaban & Bukti di Aplikasi |
| :--- | :--- |
| **Perbedaan dengan `SIPGN Distribusi` & `Reviu MBG` milik BGN** | `SIPGN Distribusi` mencatat waktu berangkat-tiba dan `Reviu MBG` bersifat rating pasca-saji internal BGN. Curvis bekerja di tahap pra-konsumsi (batas 4 jam dari selesai masak + penundaan distribusi lintas sekolah) dan menyediakan papan transparansi publik tanpa login. |
| **Jika dapur memalsukan jam matang atau menolak memakai Curvis** | 1) `cookingFinishedAt` diisi server (`Date.now()`), bukan input bebas, disertai 4-digit nonce dan suhu awal >=60°C (Permenkes 2/2023 & FDA 3-501.19). 2) Jika dapur menolak bergabung, sekolah tetap bisa memakai Mode Cek Mandiri (dapur tercatat "Belum Terverifikasi Digital"). 3) Dapur yang patuh terbantu oleh log serah terima dan Bank Sampel 2x24 jam sebagai bukti objektif. |
| **Pencegahan sabotase laporan palsu & aspek UU ITE / KUHP** | 1) SPS-3 Dispatch Lock (`requireBatchRecipient`) menolak laporan dari luar sekolah penerima batch hari itu. 2) Status berjenjang sesuai PerBPOM 22/2025: 1 sekolah masuk `LOCAL_HOLD` internal; `PRECAUTIONARY_HOLD` butuh kuorum `Q(N)` sekolah independen atau clinical override (>=2 siswa bergejala + dual sign-off). 3) Sesuai Putusan MK 105/2024 & KUHP Pasal 433(3), Curvis tidak menampilkan nama individu (hanya kode entitas `SPPG-SMG-01`), memakai istilah prosedural netral, dan menyediakan kolom Hak Jawab SPPG. |
| **Objektivitas penilaian porsi oleh Guru UKS** | Guru tidak memperkirakan harga pasar secara subjektif. Guru hanya memilih status 5 komponen Isi Piringku BGN, keselarasan menu, dan kelengkapan label SE 16/2026 dalam ~15 detik untuk menghasilkan skor PCI (0-100%) di `src/lib/pci.ts`. |
| **Perlindungan data siswa (UU PDP)** | Zero-Child-PII (tidak menyimpan nama, NISN, atau foto wajah siswa; hanya angka agregat `affectedCount`), `reporterIdentities` tidak pernah diekspos ke query publik, dan `<canvas>` menghapus metadata EXIF foto di browser sebelum unggah. |
| **Alasan tidak memakai LLM atau Blockchain di MVP** | Aturan batas 4 jam, kuorum penarikan, skor PCI, dan rantai SHA-256 (`@noble/hashes`) dibuat deterministik agar mudah diaudit, bebas risiko halusinasi/kuota API saat penjurian, dan bisa langsung diuji lewat `bun test`. |

## Checklist Video Demo (Durasi Target ~3:35)

- [ ] Sebelum rekaman/demo, segarkan dataset seed Semarang lewat CLI: `bun run demo:refresh` (memulihkan `B-SMG-01-ACTIVE` dan timer 4 jam baru tanpa menyentuh partisi sandbox).
- [ ] Seluruh rekaman berasal dari aplikasi live di URL produksi (bukan mockup).
- [ ] **0:00-0:40:** Ringkasan masalah MBG (data surveilans Kemenkes, batas 4 jam SE BGN 16/2026, pagu Rp13.000/Rp15.000).
- [ ] **0:40-1:25:** Demo F1-F2 (dapur `SLHS SUSPENDED` terblokir -> dapur `VALID` segel batch dengan nonce, suhu >=60°C, Bank Sampel -> QR & timer berjalan).
- [ ] **1:25-2:30:** Split-screen 3 layar (Sekolah A, Sekolah B, Sekolah C + Command Center) menunjukkan `LOCAL_HOLD` -> `PRECAUTIONARY_HOLD` muncul <2 detik tanpa refresh.
- [ ] **2:30-3:15:** Papan Publik Semarang tanpa login (Janji vs Saji, PCI, laporan Zero-PII, Hak Jawab), Verifier SHA-256, dan ekspor Dossier PDF.
- [ ] **3:15-3:35:** Ringkasan dampak SDG 16 dan penutup alur end-to-end di data seed Semarang.
- [ ] Verifikasi tautan Google Drive bisa dibuka di tab incognito (*Anyone with the link - Viewer*).
