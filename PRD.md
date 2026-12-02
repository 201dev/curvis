# Product Requirements Document (PRD): Curvis

**Platform Pengawasan Rantai Keamanan Pangan Preventif (*Golden-Hour Hold & Inspect*) & Transparansi Porsi-Anggaran Program Makan Bergizi Gratis (MBG)**

---

## 1. Informasi Dokumen & Ringkasan Eksekutif

### Metadata Dokumen

| Atribut | Detail |
| :--- | :--- |
| **Nama Produk** | **Curvis** |
| **Versi Dokumen** | `1.2 - MVP Techcomfest 2027 (Production-Ready UI)` |
| **Kompetisi Target** | Web Application Competition TECHCOMFEST 2027 (UKM PCC Politeknik Negeri Semarang) |
| **Tema Utama & Lomba** | *"CHAMPIONS OF THE DEEP: Pioneer of Ultimate Tech Core"* / *"Dive into the Ultimate Tech Core of Digital Innovation"* |
| **Sub-Tema & SDG** | **Sub-Tema 1 - Smart Governance & Public Service** (*Web Innovation for Efficient and Transparent Public Services*) · **SDG 16** (*Peace, Justice, and Strong Institutions* - Target 16.6 & 16.7) |
| **Tech Stack** | **Bun + React 19 + Vite 6 + TypeScript + Tailwind CSS v4 + PWA + Convex** (1 Monorepo GitHub) |
| **Status Dokumen** | Final MVP |

### Ringkasan Eksekutif (*Executive Summary*)

**Curvis** adalah aplikasi web PWA *multi-actor* yang dirancang untuk memutus mata rantai keracunan pangan serta memperkuat akuntabilitas kualitas porsi pada pelaksanaan program **Makan Bergizi Gratis (MBG)**. Alih-alih menjadi portal pengaduan pasca-kejadian yang baru bekerja setelah siswa jatuh sakit, **Curvis** membangun mekanisme **tata kelola preventif tertutup (*closed-loop preventive governance*)** yang:

1. Mengunci kepatuhan dapur **Satuan Pelayanan Pemenuhan Gizi (SPPG)** lewat gerbang **SLHS Biner** dan *timestamp* selesai masak terkunci server (*zero manual time input* + *dynamic session nonce* + bukti **Bank Sampel 2×24 jam**);
2. Melacak jendela aman waktu-suhu (**SE Kepala BGN No. 16/2026** & **Permenkes No. 2/2023**: maks 4 jam suhu ruang, 2 jam anjuran ketat, 1 jam pada suhu >32°C) sekaligus tetap bekerja lewat **Mode Cek Mandiri Sekolah (*Unilateral Gate*)** bila dapur belum tergabung;
3. Mengeksekusi **Penundaan Distribusi Serentak Lintas Sekolah (*Cross-School Preventive Hold & Inspect*)** secara berjenjang (selaras **PerBPOM No. 22/2025** & **Permenkes No. 2/2013**) dalam <2 detik saat kuorum sekolah atau *clinical override* tercapai; dan
4. Membuka papan transparansi publik *zero-login* (*Janji vs. Saji* + **Portion Compliance Index / PCI 0-100%** + pagu resmi BGN Rp13.000/Rp15.000) yang adil dengan **Hak Jawab SPPG**, **Zero-Individual-Naming**, dan **Zero-Child-PII**.

### Proposisi Nilai Inti (*Core Value Proposition*)

1. **Gerbang Kepatuhan Biner & Anti-Manipulasi Jam Masak:** Mencegah penerbitan *Batch QR* bila SLHS tidak `VALID`, mengunci `cookingFinishedAt = Date.now()` di server Convex lewat *live capture* + *4-digit session nonce* + bukti suhu awal ≥60°C & Bank Sampel 2×24 jam, serta melindungi dapur jujur lewat bukti serah terima bilateral (*custody shield*).
2. **Mode Cek Mandiri Sekolah (*Anti-Boikot*):** Jika dapur SPPG menolak bergabung, PIC Sekolah tetap dapat mengaudit label fisik SE BGN 16/2026 pada ompreng sehingga ketidakkooperatifan tercatat terbuka sebagai *"Belum Terverifikasi Digital"*.
3. **Rem Darurat Berjenjang Anti-Sabotase (*Graduated Preventive Hold*):** Dilindungi kunci penerima *batch* (**SPS-3 Dispatch Lock**), mencegah kepanikan publik prematur lewat tahap `LOCAL_HOLD` (1 sekolah, internal) → `PRECAUTIONARY_HOLD` (kuorum $Q(N)$ sekolah independen / auto-hold 4 jam / *clinical override* ≥2 siswa bergejala + *dual sign-off*) → `OFFICIAL_RECALL_CLASS_I` (otoritas Dinkes/BPOM/BGN).
4. **Inspeksi 15 Detik 100% Objektif (*SajiCheck* + PCI 0-100%):** Menggantikan tebak-tebakan Rupiah subjektif dengan 6 cek organoleptik biner *exception-first* (BPOM + Jepang *Ken-shoku*) dan skor **PCI 0-100%** berbasis 5 komponen wajib BGN (*Isi Piringku*).

---

## 2. Landasan Data Empiris, Regulasi 2025-2026 & Pembeda vs Sistem Eksisting

| Dimensi Masalah | Data Empiris & Regulasi Terverifikasi (2025-2026) | Celah Sistemik yang Diserang Curvis |
| :--- | :--- | :--- |
| **Skala Insiden Keamanan Pangan MBG** | Surveilans **Kemenkes (per Sep 2026)** mencatat **50.059 korban keracunan MBG** (~560 insiden di 36 provinsi & >245 kab/kota; JPPI mencatat 43.838->61.000 jiwa). Evaluasi BPOM/BGN menemukan **80-90%** terkait pelanggaran SOP pengolahan/waktu simpan & kontaminasi *E. coli*, *Salmonella*, *S. aureus*, *B. cereus*. | Penanganan masih reaktif pasca-KLB; belum ada gerbang cegah-makan & *batch hold* lintas sekolah sebelum bel makan siang. |
| **Aturan 4 Jam, Label Ompreng & Suhu** | **SE Kepala BGN No. 16 Tahun 2026**, **Permenkes No. 2 Tahun 2023**, & **FDA Food Code 3-501.19 (TPHC)**: *Danger Zone* **5°C-60°C**; makanan matang panas keluar dapur **≥60°C**; batas aman suhu ruang maks **4 jam** (anjuran ketat BPOM **2 jam**, atau **1 jam** jika >32°C); wajib label waktu di ompreng & dilarang dibawa pulang (*take-home*). | Label kertas mudah dipalsukan untuk menyembunyikan masak dini hari; tidak ada hitung mundur otomatis yang mengunci distribusi saat >4 jam. |
| **SLHS Biner, Bank Sampel & Insentif** | **Perbadan BGN No. 4/2026** & **SE Kemenkes HK.02.02/C.I/4202/2025** mewajibkan **SLHS** & **Bank Sampel 2×24 jam** (0-4°C). **SE Kepala BGN No. 24/2026** membekukan insentif SPPG yang lalai lapor harian. | Sekolah/orang tua tak bisa memverifikasi SLHS aktif & kepatuhan Bank Sampel harian; dapur jujur juga rawan kena *suspend* bila keracunan terjadi akibat keterlambatan di sekolah. |
| **Pagu Resmi BGN & Risiko Korupsi** | **Porsi Kecil** (PAUD/TK/SD 1-3): **Rp13.000** (**Rp8.000** bahan baku + maks **Rp3.000** ops + **Rp2.000** fasilitas). **Porsi Besar** (SD 4+/SMP/SMA/Bumil): **Rp15.000** (**Rp10.000** bahan baku + Rp3.000 + Rp2.000). CRA **KPK & TII** menyoroti risiko konflik kepentingan & *sunat porsi*; **IPK RI 2025 turun ke 34/100** (peringkat 109); laporan **Ombudsman RI** melonjak ke **23.596 (2025)**. | Tidak ada skor objektif *Janji vs. Saji* berbasis bukti foto ompreng yang terbuka untuk publik. |
| **Perisai Hukum 2026 & UU PDP** | **KUHP Baru (UU 1/2023, berlaku 2 Jan 2026) Pasal 433(3) & 434**, **Putusan MK No. 105/PUU-XXII/2024** (delik pencemaran nama baik hanya untuk *orang perseorangan*, bukan instansi/badan usaha), **Putusan MK No. 115/2024** (kerusuhan fisik), **Permenkes No. 2/2013 Pasal 3-4** (wajib lapor dugaan keracunan 1×24 jam), **PerBPOM No. 22/2025** (kelas penarikan I/II/III), dan **UU PDP (UU 27/2022) Pasal 4(2) huruf a & e + Pasal 25** (data kesehatan & data anak = data spesifik). | Portal aduan biasa rawan fitnah/sabotase atau melanggar privasi anak (EXIF/wajah/NISN). Curvis menanamkan kepatuhan hukum & privasi di level skema DB dan UI. |

### Pembeda Tajam vs Aplikasi BGN yang Sudah Ada (*Gap Analysis*)

| Sistem Eksisting | Apa yang Dilakukan | Celah Kritis yang Ditutup **Curvis** |
| :--- | :--- | :--- |
| **`mitra.bgn.go.id` & `SIPGN Distribusi`** | Registrasi mitra, RAB, pencairan VA, & log jam berangkat-tiba kiriman. | Tidak mengunci bukti jam *selesai masak* & suhu awal ≥60°C (label kertas bisa dipalsukan), serta tertutup dari publik. |
| **Aplikasi `Reviu MBG`** *(Mei-Juni 2026)* | Rating pasca-saji 1-5 bintang oleh PIC sekolah untuk KPI internal BGN. | Bersifat **pasca-konsumsi** (bukan gerbang *HOLD & INSPECT* pra-makan lintas sekolah) dan tidak terbuka untuk orang tua. |
| **Portal Aduan Umum (`SP4N-LAPOR!`)** | Menampung pengaduan warga secara umum setelah kejadian berlangsung. | Terlambat secara struktural, silo antar-sekolah, dan tidak terhubung ke *batch* produksi harian atau Bank Sampel 2×24 jam. |

---

## 3. Pemetaan Rubrik Penilaian Techcomfest 2027

| Kriteria (Bobot) | Strategi Eksekusi Curvis |
| :--- | :--- |
| **Fungsionalitas & Kinerja Web (30%)** | Convex *real-time* + `ctx.scheduler` 4 jam + PWA ringan (Lighthouse ≥90, kompresi gambar <300 KB) + alur demo natural end-to-end langsung di atas dataset seed Kota & Kab. Semarang tanpa UI mode uji buatan. |
| **Kesesuaian Tema & Solusi (25%)** | Menjawab langsung SDG 16.6 & 16.7: transparansi porsi-anggaran (PCI + Pagu BGN), kepatuhan SLHS biner, & pengawasan partisipatif berbasis bukti SHA-256. |
| **Desain UI/UX & *Best Visual Aesthetics* (25%)** | 100% *bespoke* tanpa template (Tailwind v4 + Radix UI): *High-Trust Civic Editorial* + *Mission-Critical Command* (`Plus Jakarta Sans` + `JetBrains Mono tabular-nums`), responsif 375px & desktop. |
| **Demo Video (20%)** | Disiapkan khusus pada **16-18 Des**: *split-screen live* 2 sekolah lapor anomali → layar merah `HOLD & INSPECT` menyala <2 detik di sekolah ke-3 & *Blast-Radius Graph*. |
| **Aturan Teknis G.1-G.7** | 100% karya & kode baru, **1 Monorepo GitHub**, bebas promosi merek, deterministik (nol halusinasi AI), patuh UU PDP & KUHP Baru 2026. |

---

## 4. Target Pengguna (*User Personas*) & Matriks RBAC

1. **`sppg_operator` (Operator / Ahli Gizi SPPG):** Mengelola *Batch Passport* (<1 menit), unggah foto live + Nonce + Bank Sampel 2×24 jam, dan mengirim **Hak Jawab Terbuka**.
2. **`school_pic` (PIC Sekolah / Guru UKS):** Terikat pada **NPSN** dan jadwal kiriman **SPS-3 (`batchDeliveries`)**. Melakukan *SajiCheck* 15 detik + PCI, menjalankan *Mode Cek Mandiri*, dan menerima/mengonfirmasi `HOLD & INSPECT`.
3. **`public_citizen` (Orang Tua & Publik - *Zero-Login*):** Memantau peta SPPG, kartu harian *Janji vs. Saji* + PCI + Alergen, dan mengirim **tiket koroborasi 2-tap anonim (*Zero-PII*)** yang masuk ke antrean verifikasi UKS (tidak memicu recall sepihak).
4. **`regulator_auditor` (Pengawas BGN / Dinkes / BPOM / Ombudsman):** Mengubah status SLHS biner, memantau *Blast-Radius Graph*, menaikkan status ke `OFFICIAL_RECALL_CLASS_I` atau menerbitkan `RESOLVED_CLEARED`, memverifikasi rantai SHA-256, dan mengunduh **Incident Dossier PDF (Formulir 1 Permenkes 2/2013)**.

---

## 5. Arsitektur Alur *Closed-Loop* Preventif & *State Machine*

### 5.1 Alur Interaksi Multi-Aktor

```mermaid
flowchart LR
    A["Dapur SPPG"] --> B{"Cek Gerbang SLHS Biner"}
    B -- "Non-VALID" --> C["BLOKIR SERVER 403"]
    B -- "VALID" --> D["Segel Batch: Nonce + Server cookedAt + Suhu >=60C + Bank Sampel 2x24j"]
    D --> E["Terbit QR + Convex Scheduler Auto-Hold 4 Jam"]
    E --> F["Distribusi ke N Sekolah (SPS-3 Lock)"]
    U["SPPG Non-Curvis"] -. "Mode Cek Mandiri" .-> G
    F --> G{"SajiCheck 15 Detik + PCI 0-100%"}
    G -- "Aman <=4 Jam" --> J["CLEARED_SERVED -> Papan Publik Janji vs Saji"]
    G -- "1 Sekolah Anomali" --> L["LOCAL_HOLD (Internal + Silent Inspect ke Sekolah Lain)"]
    G -- "Kuorum Q(N) ATAU Clinical Override (>=2 Siswa + Dual Sign-Off)" --> I["PRECAUTIONARY_HOLD (HOLD & INSPECT Serentak <2 dtk)"]
    E -- "Timer >4 Jam / >1 Jam (>32C)" --> H["AUTO_HOLD_EXPIRED (Kunci Distribusi)"]
    I --> K["Audit SHA-256 + Hak Jawab SPPG + Eskalasi Dinkes/BPOM/BGN"]
    H --> K
```

### 5.2 Siklus Status Batch (`foodBatches.status`)

```mermaid
stateDiagram-v2
    [*] --> SEALED_SAFE: SLHS VALID + Nonce + Bank Sampel + Server cookedAt
    SEALED_SAFE --> WARNING_WINDOW: >2 jam ambient (atau >45m pada >32C)
    SEALED_SAFE --> LOCAL_HOLD: 1 sekolah lapor anomali (Internal Only)
    WARNING_WINDOW --> LOCAL_HOLD: 1 sekolah lapor anomali (Internal Only)
    LOCAL_HOLD --> PRECAUTIONARY_HOLD: Kuorum Q(N) sekolah ATAU Clinical Override
    SEALED_SAFE --> PRECAUTIONARY_HOLD: Clinical Override (>=2 siswa + Dual Sign-Off)
    WARNING_WINDOW --> PRECAUTIONARY_HOLD: Kuorum Q(N) ATAU Clinical Override
    SEALED_SAFE --> AUTO_HOLD_EXPIRED: Convex Scheduler >4j (atau >1j pada >32C)
    WARNING_WINDOW --> AUTO_HOLD_EXPIRED: Convex Scheduler >4j
    SEALED_SAFE --> CLEARED_SERVED: Semua sekolah lolos SajiCheck sebelum batas waktu
    WARNING_WINDOW --> CLEARED_SERVED: Semua sekolah lolos SajiCheck sebelum batas waktu
    PRECAUTIONARY_HOLD --> OFFICIAL_RECALL_CLASS_I: Verifikasi Regulator (PerBPOM 22/2025)
    PRECAUTIONARY_HOLD --> RESOLVED_CLEARED: Klarifikasi & Lab Aman (+ Hak Jawab)
    AUTO_HOLD_EXPIRED --> RESOLVED_CLEARED: Berita Acara Tindak Lanjut & Hak Jawab
```

---

## 6. Spesifikasi Fitur Fungsional (F1-F6)

### F1 - Registri SPPG & *Binary SLHS Compliance Gate* `(Sprint 1 - P0)`
- Status SLHS biner efektif (`VALID` vs `EXPIRED`/`SUSPENDED`/`UNVERIFIED`), nomor sertifikat, masa berlaku, koordinat Semarang, & checklist IKL ringkas. **Zero nama individu** (hanya kode entitas `SPPG-SMG-01` sesuai Putusan MK 105/2024).
- Server guard `requireValidSlhs()` memblokir penerbitan batch baru dengan `ConvexError("SLHS_NOT_VALID")` bila status ≠ `VALID` atau kedaluwarsa.
- Setiap perubahan status SLHS menulis `SLHS_UPDATED` ke `auditLogs` dalam transaksi yang sama.

### F2 - *Batch Passport Generator* (Server-Locked Time, Nonce, HACCP & Bank Sampel 2×24 Jam) `(Sprint 1 - P0)`
- Pagu resmi BGN: **Porsi Kecil** (`Rp13.000`: bahan Rp8.000 + ops maks Rp3.000 + fasilitas Rp2.000) atau **Porsi Besar** (`Rp15.000`: bahan Rp10.000 + ops maks Rp3.000 + fasilitas Rp2.000).
- **Penguncian Waktu Masak di Server:** `cookingFinishedAt` diisi otomatis oleh server (`Date.now()`), bukan input manual operator. Operator menerima **Dynamic 4-Digit Session Nonce** (berlaku 3 menit), menginput suhu keluar dapur (`dispatchTempC`, wajib **≥60°C** untuk pangan panas sesuai Permenkes 2/2023 & FDA 3-501.19), mengunggah **foto menu acuan** + **foto Bank Sampel 2×24 jam (<5°C)**, serta memilih daftar alergen standar dan sekolah penerima.
- Metode penyimpanan menentukan batas aman: `AMBIENT` (4 jam; kuning di 2 jam), `AMBIENT_HOT_32C` (1 jam; kuning di 40 menit), `THERMAL_HOT_HOLD` (6 jam dengan wajib cek suhu tiba).
- Menjadwalkan `ctx.scheduler.runAt(expiresAt, internal.killswitch.autoExpireBatch)` secara otomatis, menerbitkan QR unik per sekolah (`/scan/:qrToken`), dan mencatat `BATCH_SEALED` ke `auditLogs` berantai SHA-256.

### F3 - *15-Second SajiCheck* (Mobile PWA), *PCI 0-100%* & *Mode Cek Mandiri* `(Sprint 1 - P0)`
- **SPS-3 Dispatch Lock:** Mutasi memverifikasi `school_pic` adalah penerima sah `batchId` pada hari tersebut (`FORBIDDEN_NOT_BATCH_RECIPIENT`).
- **Mode Cek Mandiri Sekolah (*Unilateral Gate*):** Jika dapur belum memakai Curvis, sekolah tetap dapat mencatat pemeriksaan dengan memotret label fisik SE BGN 16/2026 (atau menandai *"Tanpa Label Waktu"*).
- **Instrumen 1 - *SajiCheck* 15 Detik (*Exception-First*, Default PASS - BPOM + Jepang *Ken-shoku*):**
  1. Batas Waktu ≤4 Jam *(otomatis dari server / label fisik)*
  2. Integritas & Kebersihan Wadah *Ompreng* (bebas bocor/benda asing/serangga)
  3. Warna / Penampilan Normal
  4. Bau / Aroma Segar (bebas asam/basi/tengik)
  5. Tekstur & Kematangan (bebas lendir/busa/mentah)
  6. Uji Cicip Guru (*Ken-shoku* - hanya jika #1-#5 lulus)
- **Instrumen 2 - *Portion Compliance Index* (PCI 0-100%):**
  - **Lauk Hewani (25)** · **Makanan Pokok (15)** · **Sayur (15)** · **Lauk Nabati (10)** · **Buah Segar / Non-UPF (10)** · **Keselarasan Menu *Janji vs. Saji* (15)** · **Kuota & Label SE 16/2026 + Alergen (10)** = **100 poin**. Substitusi protein/buah dengan makanan ultra-proses (UPF) bernilai `0` pada komponen terkait.
- **Privasi Media (UU PDP):** Sebelum diunggah ke Convex File Storage, foto ompreng di-re-encode melalui `<canvas>.toBlob('image/webp', 0.82)` untuk menghapus metadata EXIF (GPS/perangkat) dan dibatasi <300 KB disertai peringatan *"Fokus Ompreng - Tanpa Wajah Siswa"*.

### F4 - *Graduated Cross-School Preventive Hold Engine* (`Kill-Switch`) `(Sprint 1 Backend + Sprint 2 Command UI - P0)`
- **Tahap 1 - `LOCAL_HOLD`:** 1 sekolah lapor anomali organoleptik → sekolah tsb menahan lokal & mengamankan 1 ompreng Bank Sampel; sekolah serumpun menerima *silent priority-inspect prompt* (*internal only*, 0 kepanikan publik).
- **Tahap 2 - `PRECAUTIONARY_HOLD` (`PENUNDAAN DISTRIBUSI SEMENTARA - HOLD & INSPECT`):**
  - Dipicu otomatis secara atomik jika: (a) **Kuorum Multi-Sekolah** $Q(N) = \min(N, \max(2, \lceil 0.25 N \rceil))$ sekolah independen pada `batchId` yang sama melaporkan anomali; **ATAU** (b) **Clinical Override (Permenkes 2/2013)**: ≥2 siswa bergejala dengan *dual sign-off* (`GURU_UKS` + `KEPALA_SEKOLAH`/`PUSKESMAS`); **ATAU** (c) **Time Auto-Hold** lewat `ctx.scheduler` saat batas waktu HACCP habis.
  - Siaran WebSocket Convex (<2 detik) memicu layar merah penuh **`HOLD & INSPECT`** (+ suara chime Web Audio API & getar) pada seluruh sekolah serumpun + tombol **"Konfirmasi Ompreng Diamankan"**. Di papan publik, status tampil netral: *"Penundaan Sementara - Dalam Verifikasi Sampel"*.
- **Tahap 3 - `OFFICIAL_RECALL_CLASS_I` / `RESOLVED_CLEARED`:** Eskalasi resmi PerBPOM 22/2025 atau berita acara klarifikasi (dengan **Hak Jawab** sejajar) oleh `regulator_auditor`.
- **Visual *Blast-Radius Graph* (Sprint 2):** Topologi real-time `1 Dapur SPPG → N Sekolah` yang menyala serentak saat *Hold* aktif.

### F5 - *Public Transparency Board ("Janji vs. Saji"), Civic Map & Hak Jawab* `(Sprint 2 - P0)`
- *Zero-Login* (model Korea *NEIS* + Brasil *e-PNAE*): Peta sebaran SPPG wilayah **Kota & Kab. Semarang**, status SLHS, ketepatan waktu 4 jam, rata-rata **PCI (0-100%)**, komparator foto *Menu Acuan Dapur (Pagu Rp8k/Rp10k) vs Foto Porsi Riil Sekolah*, serta lencana alergen. *(Penanda data simulasi cukup ditempatkan secara halus pada footer global agar antarmuka tetap tampil seperti layanan publik jadi.)*
- **Tiket Koroborasi Warga Anonim (*Zero-PII*):** 2-tap tag objektif (`Porsi tidak sesuai foto`, `Aroma/kondisi tidak segar`, `Ada keluhan pasca-makan`) tanpa kolom nama/email/HP/IP; diteruskan ke antrean verifikasi sekolah (tidak memicu *Kill-Switch* sepihak) dengan status pelacakan tertutup (`DILAPORKAN → DIVERIFIKASI → DITINDAKLANJUTI`).
- **Hak Jawab Terbuka SPPG:** Slot klarifikasi resmi bertanda-waktu yang tampil sejajar dengan setiap temuan/anomali.

### F6 - *Tamper-Evident SHA-256 Audit Trail & Incident Dossier PDF* `(Sprint 1 Engine + Sprint 2 UI/Export - P0/P1)`
- Setiap mutasi pengubah status menulis entri `auditLogs` **dalam transaksi mutasi Convex yang sama** dengan `sha256Hash = SHA256(prevHash + eventType + entityId + canonicalPayload + timestamp)` via `@noble/hashes`.
- Verifier rantai integritas + ekspor cetak/PDF **Incident Dossier** (mengikuti struktur **Formulir 1 Permenkes No. 2/2013** + log PCI + status Bank Sampel 2×24 jam + Hak Jawab + checksum SHA-256).

### Catatan Penghapusan UI Mode Uji / Evaluasi (*Natural Seed-Demo Policy*)
- Fitur UI *Judge Sandbox* / halaman `/evaluasi` / tombol isi cepat demo **sengaja tidak ditampilkan pada aplikasi web** agar tampilan Curvis 100% autentik seperti layanan publik produksi siap pakai.
- Pengujian dan demonstrasi penjurian dijalankan secara natural langsung menggunakan dataset seed resmi Kota & Kabupaten Semarang (`convex/seed.ts`) dan mekanisme login reguler per peran (`/masuk`).

---

## 7. Keputusan Arsitektur & Jadwal 2 Sprint

### 7.1 Keputusan Arsitektur
1. **Audit Trail:** Menggunakan **Off-Chain SHA-256 Hash-Chain** (`@noble/hashes`) pada tabel `auditLogs` append-only di Convex (blockchain ditangguhkan untuk MVP).
2. **Tech Stack:** **Bun + React 19 + Vite 6 + TypeScript + Tailwind CSS v4 + Radix UI + PWA + Convex** dalam 1 Monorepo GitHub + *atomic deploy* Vercel (`vercel.json`).
3. **Dataset Demo:** Simulasi terkurasi wilayah **Kota & Kabupaten Semarang** (Tembalang, Banyumanik, Pedurungan, Semarang Tengah, Gunungpati, Ungaran) yang ditanam lewat `convex/seed.ts` dengan nama entitas natural dan 1 baris catatan simulasi halus di footer global.
4. **Pendekatan Logika Inti:** Seluruh aturan HACCP, kuorum, PCI, dan verifikasi hash berjalan deterministik tanpa ketergantungan API LLM eksternal dan tanpa teks/branding AI di UI.
5. **Standar UI Produksi (*Production-Ready Copy*):** Tidak ada label mode uji/sandbox, kode fitur internal (`F1`–`F6`, `S1-E*`, `Sprint`), jargon teknis (`HTTP 403`, `PBKDF2`, `Convex terhubung`), maupun prefix kode error mentah (`[INVALID_CREDENTIALS]`) pada tampilan pengguna.

### 7.2 Peta Jalan 2 Sprint + Presentasi (1-18 Desember 2026)

| Fase | Tanggal | Fokus Deliverable |
| :--- | :---: | :--- |
| **Sprint 1 - Core Preventive Loop & Backend Engine** | **1 - 7 Des 2026** | Setup Monorepo (`docs/`, `AGENTS.md`, Convex schema, PWA, `src/lib/` pure logic + `bun test`), Auth/RBAC + SPS-3 Guard, **F6** Audit Chain engine, **F1** Binary SLHS Gate, **F2** Batch Passport + Nonce + `ctx.scheduler` 4j, **F3** Mobile PWA *SajiCheck* 15 detik + PCI + Mode Mandiri + EXIF strip, dan **F4** Graduated Hold Engine (`LOCAL_HOLD` → `PRECAUTIONARY_HOLD`). |
| **Sprint 2 - Transparency, Command UI, Polish & Deploy** | **8 - 15 Des 2026** | **F4** *Blast-Radius Graph* & Command Center, **F5** Papan Transparansi *Janji vs. Saji* + Peta Semarang + Tiket Warga *Zero-PII* + Hak Jawab, **F6** SHA-256 Verifier & Ekspor PDF Formulir 1, Visual Polish (*Best Visual Aesthetics*, *production-ready copy*), & Deploy Production (Vercel + Convex Prod) dengan dataset seed Semarang siap pakai. |
| **Presentasi, Video Editing & Submission** | **16 - 18 Des 2026** | Code freeze (hanya *bugfix* kritis), QA multi-perangkat (Laptop + 2 HP HTTPS), rekam & edit **Video Demo 3:35 (bobot 20%)**, finalisasi materi presentasi & README, verifikasi publik link (Web, GitHub Monorepo, Drive *viewer*), & submit sebelum **18 Des 2026 23.59 WIB**. |

---

*Lihat rincian teknis, skema Convex, kontrak API, perisai hukum 2026, dan checklist pengerjaan harian di folder [`docs/`](docs/README.md).*
