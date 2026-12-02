# Curvis Documentation

Dokumentasi teknis dan perencanaan pengerjaan **Curvis** untuk Web Application Competition TECHCOMFEST 2027 (Sub-Tema 1: Smart Governance & Public Service - SDG 16).

- Target penyisihan: 18 Desember 2026 pukul 23.59 WIB
- Final luring: 27 Januari 2027 (Politeknik Negeri Semarang)
- Pembagian kerja: Sprint 1 (1-7 Des), Sprint 2 (8-15 Des), Presentasi & Video (16-18 Des)

## Daftar Dokumen

### Perencanaan & Status
- [`../PRD.md`](../PRD.md) - Product Requirements Document (spesifikasi F1-F7)
- [`SPRINT_PLAN.md`](SPRINT_PLAN.md) - Jadwal 2 Sprint, daftar tugas, dan persiapan submit
- [`project/IMPLEMENTATION_STATUS.md`](project/IMPLEMENTATION_STATUS.md) - Status implementasi aktual
- [`project/QA_DEFENSE.md`](project/QA_DEFENSE.md) - Ringkasan catatan Q&A teknis/regulasi dan checklist video demo

### Domain & Algoritma
- [`domain/DOMAIN.md`](domain/DOMAIN.md) - Terminologi domain, state machine, dan ringkasan skema Convex
- [`domain/ALGORITHMS.md`](domain/ALGORITHMS.md) - Spesifikasi rumus murni di `src/lib/` (HACCP, kuorum, PCI, SHA-256)

### Arsitektur, API & Keamanan
- [`api-contract.md`](api-contract.md) - Kesepakatan stack, struktur monorepo, aturan branch/PR, & payload realtime (Issue #2)
- [`architecture/ARCHITECTURE.md`](architecture/ARCHITECTURE.md) - Arsitektur React + Vite + PWA + Convex
- [`api/CONVEX_API.md`](api/CONVEX_API.md) - Kontrak query, mutation, dan error code Convex
- [`security/SECURITY_LEGAL.md`](security/SECURITY_LEGAL.md) - Referensi regulasi MBG, aspek hukum 2026, privasi UU PDP, dan kontrol akses

### Desain & Engineering
- [`design/DESIGN.md`](design/DESIGN.md) - Token warna, tipografi, dan aturan layout mobile/desktop
- [`engineering/DEVELOPMENT.md`](engineering/DEVELOPMENT.md) - Setup lokal, perintah pengujian, dan deployment Vercel

## Istilah Utama

| Istilah | Keterangan |
| :--- | :--- |
| **SPPG** | Satuan Pelayanan Pemenuhan Gizi - unit dapur produksi dan distribusi MBG |
| **Binary SLHS Gate** | Validasi server: SPPG dengan `slhsStatus !== 'VALID'` diblokir dari pembuatan batch baru |
| **Batch Passport** | Catatan satu kloter masak berisi `cookingFinishedAt` server, 4-digit nonce, suhu awal >=60°C, bukti Bank Sampel 2x24 jam, dan daftar sekolah penerima |
| **SPS-3 Dispatch Lock** | Pembatasan di tabel `batchDeliveries` agar hanya PIC sekolah penerima sah yang dapat mengirim pre-check |
| **PCI (Portion Compliance Index)** | Skor objektif 0-100% berbasis 5 komponen Isi Piringku BGN, keselarasan menu, dan kelengkapan label |
| **Graduated Hold** | Status berjenjang: `LOCAL_HOLD` (internal) -> `PRECAUTIONARY_HOLD` (siaran operasional) -> `OFFICIAL_RECALL_CLASS_I` (regulator) |
| **Hak Jawab** | Kanal klarifikasi resmi SPPG bertanda-waktu yang tampil berdampingan dengan laporan/anomali |
