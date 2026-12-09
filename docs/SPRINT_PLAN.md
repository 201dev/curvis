# Sprint Plan - Curvis

Target pengumpulan penyisihan TECHCOMFEST 2027 adalah **18 Desember 2026 pukul 23.59 WIB** (final luring 27 Januari 2027 di Polines). Pengerjaan dibagi menjadi 2 sprint pengembangan ditambah 3 hari persiapan presentasi dan video demo.

## Ringkasan Jadwal

| Fase | Tanggal | Fokus |
| :--- | :--- | :--- |
| Sprint 1 | 1-7 Des 2026 | Fondasi repo, auth/guards, audit chain, dan alur preventif inti (F1-F4) |
| Sprint 2 | 8-15 Des 2026 | Papan transparansi publik, verifikasi audit/PDF, polish UI website jadi, deploy (F5-F6) |
| Presentasi & Video | 16-18 Des 2026 | Code freeze, uji lintas perangkat, rekam/edit video demo, finalisasi slide, submit |

---

## Sprint 1 (1-7 Desember 2026) - Core Preventive Loop

Target akhir Sprint 1: alur end-to-end berjalan di Convex nyata dari dapur SPPG (`SLHS VALID`) sampai 2 sekolah melaporkan anomali dan sekolah ke-3 menerima peringatan `PRECAUTIONARY_HOLD` secara real-time (<2 detik), dengan seluruh transisi tercatat di `auditLogs`.

### Backend (Convex)
- [x] Inisialisasi deployment Convex (`bunx convex dev`) dan generate `convex/_generated/*`
- [x] `convex/auth.ts`: login sesi dan demo role switcher terisolasi untuk sandbox
- [x] `convex/kitchens.ts` (F1): query daftar SPPG, update status SLHS biner, validasi `requireValidSlhs`
- [x] `convex/batches.ts` (F2): generator 4-digit nonce, `createBatch` dengan server timestamp `cookingFinishedAt`, validasi suhu >=60°C, upload URL foto menu & Bank Sampel 2x24 jam, jadwal `ctx.scheduler.runAt` untuk auto-hold 4 jam / 1 jam
- [x] `convex/prechecks.ts` & `convex/killswitch.ts` (F3-F4): validasi SPS-3 (`requireBatchRecipient`), Mode Cek Mandiri, perhitungan skor PCI, transisi `LOCAL_HOLD` -> `PRECAUTIONARY_HOLD` via kuorum `Q(N)` / clinical override, serta `autoExpireBatch`
- [x] Integration test untuk F1-F4 dan integritas `auditLogs` (`bun run test:convex`)

### Frontend Operasional & PWA
- [x] Layout utama, navigasi responsif (mobile 375px & desktop), serta komponen dasar (`StatusBadge`, `HaccpCountdownGauge`, dialog, tabs)
- [x] `KitchenPortalPage` (F1-F2): tampilan blokir SLHS non-valid, form buat batch + nonce + upload foto, kartu QR siap cetak
- [x] `SchoolScannerPage` & `BatchScanPage` (F3-F4): scanner QR kamera (`html5-qrcode`) + pilih batch manual, checklist 6 poin SajiCheck (default PASS), 5 chip komponen PCI, Mode Cek Mandiri, sanitasi foto EXIF (`src/lib/imagePrivacy.ts`)
- [x] Layar `PRECAUTIONARY_HOLD` full-screen dengan notifikasi audio/getar dan tombol konfirmasi amankan ompreng

### Command Center & Data Awal
- [x] Siapkan seed data simulasi Kota & Kab. Semarang (6 SPPG, 18 sekolah di Tembalang, Banyumanik, Pedurungan, Semarang Tengah, Gunungpati, Ungaran, serta aset visual contoh)
- [x] `CommandCenterPage` inti (F1 & F4): toggle status SLHS biner dan grafik topologi `1 SPPG -> N Sekolah` (*Blast-Radius Graph*)
- [x] `LandingPage` dengan ringkasan data dan navigasi cepat ke tiap peran

### Checklist Selesai Sprint 1 (7 Des)
- [x] Dapur non-`VALID` ditolak saat membuat batch di UI maupun server (`SLHS_NOT_VALID`)
- [x] Sekolah di luar daftar penerima ditolak mutasi (`FORBIDDEN_NOT_BATCH_RECIPIENT`)
- [ ] Uji 3 tab/perangkat: laporan ke-1 masuk `LOCAL_HOLD`, laporan ke-2 memicu `PRECAUTIONARY_HOLD` di perangkat ke-3 <2 detik tanpa refresh
- [x] `bun run lint`, `bun test`, `bun run test:convex`, dan `bun run build` lulus

---

## Sprint 2 (8-15 Desember 2026) - Transparansi, Audit, Polish & Deploy

Target akhir Sprint 2: semua fitur F1-F6 selesai dan stabil di URL produksi (Vercel + Convex Prod) dengan dataset seed Semarang yang tampil natural seperti website jadi, siap direkam untuk video demo.

### Backend (Convex)
- [x] `convex/transparency.ts` (F5): query publik tanpa login (tanpa akses `users`/`reporterIdentities`), laporan warga anonim tanpa PII, mutasi Hak Jawab SPPG, dan agregasi skor ketepatan waktu + rata-rata PCI
- [x] `convex/auditTrail.ts` (F6): verifikasi rantai SHA-256 dan agregasi data Incident Dossier

### Frontend Publik & Audit
- [x] `PublicTransparencyPage` (F5): peta SPPG Semarang, komparator foto menu acuan vs porsi sekolah + pagu Rp13.000/Rp15.000 + skor PCI + alergen, form laporan anonim, dan panel Hak Jawab SPPG
- [x] Panel verifier SHA-256 dan tampilan cetak/PDF Incident Dossier format Formulir 1 Permenkes (F6)
- [x] Penanganan state offline PWA (draf pre-check lokal + indikator offline)

> **Catatan Kebijakan UI:** UI *Judge Sandbox* / halaman `/evaluasi` dihapus sengaja agar aplikasi tampil 100% seperti website layanan publik jadi; demo dan penjurian berjalan natural langsung di atas data seed `convex/seed.ts`.

### Administrasi, Polish & Deploy
- [x] Daftar Gelombang II dan unggah `WebApplication-NamaTim.pdf` (Issue #3 selesai)
- [x] Finalisasi `README.md` monorepo, panduan alur demo natural per peran, perintah seed produksi, dan transparansi penggunaan AI Rulebook G.6 (Issue #45)
- [ ] Perapian UI di viewport 375px dan 1440px, kontras warna, tap target >=44px, loading/empty/error state *(smoke test awal 375px & error login bersih lulus di `https://curvis.vercel.app`; uji 1440px & build `dev` terbaru masih berjalan)*
- [ ] Audit Lighthouse (target Performance >=90), sinkronisasi deploy `dev` -> `main` ke Vercel + Convex Production, dan eksekusi `bunx convex run --prod seed:seedProduction`
- [ ] Code freeze pada **15 Desember 2026 malam** (setelah ini hanya perbaikan bug kritis)

---

## Presentasi, Video Demo & Submit (16-18 Desember 2026)

- **16 Des:** Uji coba multi-perangkat (laptop + 2 HP di URL HTTPS produksi), lalu rekam seluruh cuplikan layar live aplikasi mengikuti alur 3:35 di `docs/project/QA_DEFENSE.md`.
- **17 Des:** Editing video demo (tambahkan narasi, subtitel, dan segmen split-screen saat `PRECAUTIONARY_HOLD` aktif), rapikan README dan materi presentasi/Q&A.
- **18 Des:** Unggah video ke Google Drive (pastikan akses *Anyone with the link - Viewer*), cek ulang tautan web publik dan repo GitHub di mode incognito, lalu kirim melalui `https://techcomfest.ukmpcc.org` sebelum pukul 23.59 WIB.

---

## Opsi Pemangkasan Scope Jika Jadwal Mepet

Fitur inti yang tidak boleh dipotong: SLHS Gate (F1), Batch Passport + timer 4 jam (F2), SajiCheck 15 detik + PCI (F3), Preventive Hold real-time (F4), dan Audit Chain SHA-256 (F6). Jika waktu Sprint 2 terbatas, sederhanakan secara berurutan:

1. Ganti slider pembanding foto di F5 dengan tampilan *side-by-side* biasa.
2. Ganti peta Mapbox/Leaflet dengan tampilan daftar + filter kecamatan Semarang berbasis kartu koordinat.
3. Gunakan stylesheet `@media print` (`window.print()`) untuk ekspor PDF Dossier daripada memasang library PDF tambahan.
