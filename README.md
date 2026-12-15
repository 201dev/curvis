# Curvis

**Platform Pengawasan Rantai Keamanan Pangan Preventif (*Golden-Hour Hold & Inspect*) & Transparansi Porsi-Anggaran untuk Program Makan Bergizi Gratis (MBG).**

Dibangun dalam satu monorepo untuk **Web Application Competition TECHCOMFEST 2027** (UKM PCC Politeknik Negeri Semarang) — **Sub-Tema 1: Smart Governance & Public Service** (*Web Innovation for Efficient and Transparent Public Services*) serta mendukung pencapaian **SDG 16** (*Peace, Justice, and Strong Institutions*, Target **16.6** dan **16.7**).

- **Live Deployment:** https://curvis.vercel.app
- **Repositori Monorepo:** https://github.com/201dev/curvis

---

## Ringkasan & Relevansi Sub-Tema 1 (SDG 16)

Curvis bukan portal pengaduan pasca-insiden dan bukan sistem tandingan ERP BGN (`mitra.bgn.go.id` / `SIPGN`). Curvis hadir sebagai **gerbang pengawasan pra-konsumsi tertutup (*closed-loop preventive governance*)** yang mengawal makanan dari dapur Satuan Pelayanan Pemenuhan Gizi (SPPG) hingga meja sekolah sebelum disantap siswa:

- **SDG 16.6 (Institusi Publik yang Efektif, Akuntabel & Transparan):** Mengunci kepatuhan sertifikat SLHS secara biner di server, menstandarkan batas waktu konsumsi berdasarkan jam selesai masak server-locked, menjejak perubahan status dalam *audit trail* berantai SHA-256 (`@noble/hashes`), serta membuka skor objektif kesesuaian porsi terhadap pagu resmi BGN (`Rp13.000` Porsi Kecil / `Rp15.000` Porsi Besar).
- **SDG 16.7 (Pengambilan Keputusan Partisipatif & Responsif):** Memberdayakan PIC Sekolah / Guru UKS dengan inspeksi cepat 15 detik (*SajiCheck*), menjaga hak partisipasi warga lewat pelaporan anonim tanpa PII, sekaligus menyeimbangkan perlindungan hukum pelaku dapur melalui kuorum anti-sabotase, status publik netral, dan kanal **Hak Jawab Terbuka SPPG**.

### Landasan Regulasi Nasional yang Diterapkan di Kode

| Aspek | Regulasi / Putusan Acuan | Implementasi di Curvis |
| :--- | :--- | :--- |
| **Batas Waktu 4 Jam & Suhu ≥60°C** | SE Kepala BGN No. 16/2026 & Permenkes No. 2/2023 | `cookingFinishedAt` diisi server (`Date.now()`), suhu keluar dapur ≥60°C, timer `ctx.scheduler` 4 jam (`AMBIENT`), 1 jam (`>32°C`), atau 6 jam (wadah termal aktif) |
| **SLHS & Bank Sampel 2×24 Jam** | Perbadan BGN No. 4/2026 & SE Kemenkes HK.02.02/C.I/4202/2025 | Server guard `requireValidSlhs` memblokir dapur non-`VALID`; wajib unggah foto bukti Bank Sampel saat segel batch |
| **Penundaan & Penarikan Berjenjang** | PerBPOM No. 22/2025 & Permenkes No. 2/2013 | `LOCAL_HOLD` (1 sekolah, internal) → `PRECAUTIONARY_HOLD` (kuorum `Q(N)` / *Clinical Override* ≥2 siswa bergejala + *dual sign-off*) → `OFFICIAL_RECALL_CLASS_I` / `RESOLVED_CLEARED` + ekspor Formulir 1 |
| **Privasi Data Anak & Perlindungan Hukum** | UU PDP (UU No. 27/2022), Putusan MK No. 105/2024, & KUHP Baru Pasal 433(3)–434 | *Zero-Child-PII* (hanya jumlah agregat `affectedCount`), *Zero-Individual-Naming* (kode entitas `SPPG-SMG-01` saja), isolasi tabel `reporterIdentities`, & sanitasi 100% EXIF foto di browser (`<canvas>`) |

---

## Fitur Utama (`F1`–`F6`)

1. **`F1` — Registri SPPG & *Binary SLHS Compliance Gate*:**
   Menampilkan status SLHS (`VALID`, `SUSPENDED`, `EXPIRED`, `UNVERIFIED`), masa berlaku sertifikat, dan 5 indikator Inspeksi Kesehatan Lingkungan (IKL). Mutasi penerbitan batch dikunci oleh `requireValidSlhs` sehingga dapur non-`VALID` ditolak langsung di server (`SLHS_NOT_VALID`).
2. **`F2` — *Batch Passport Generator* & *HACCP Golden-Hour Timer*:**
   Operator SPPG meminta *Dynamic 4-Digit Session Nonce* (berlaku 3 menit), menginput menu acuan, pagu resmi BGN (`SMALL_13K` / `LARGE_15K`), alergen, suhu awal ≥60°C, foto menu acuan, dan foto Bank Sampel 2×24 jam. Server mengunci `cookingFinishedAt`, menjadwalkan `ctx.scheduler.runAt` untuk auto-hold saat batas aman habis, dan menerbitkan QR token unik per sekolah penerima (`/scan/:qrToken`).
3. **`F3` — *15-Second SajiCheck* (Mobile PWA), *PCI 0–100%* & *Mode Cek Mandiri*:**
   - **Kunci Penerima SPS-3:** Guard `requireBatchRecipient` memastikan hanya PIC sekolah penerima batch terkait yang dapat mengirim pemeriksaan.
   - ***SajiCheck* 6 Poin (*Exception-First*, Default PASS):** Memeriksa batas waktu, keutuhan wadah ompreng, warna, aroma, tekstur/kematangan, dan uji cicip guru (*Ken-shoku*).
   - ***Portion Compliance Index* (PCI 0–100%):** Skor objektif berbasis 5 komponen *Isi Piringku* BGN (Lauk Hewani 25, Makanan Pokok 15, Sayur 15, Lauk Nabati 10, Buah Segar 10), keselarasan menu *Janji vs. Saji* (15), serta kelengkapan label SE 16/2026 + alergen (10).
   - **Mode Cek Mandiri:** Tetap memungkinkan sekolah mengaudit paket makanan dengan foto label fisik apabila dapur belum memakai Curvis.
   - **Sanitasi EXIF & Draf Luring:** Seluruh foto dikompresi ulang via HTML5 `<canvas>` ke `image/webp` (<300 KB) untuk menghapus 100% metadata GPS/perangkat sebelum diunggah, dengan dukungan draf luring PWA.
4. **`F4` — *Graduated Cross-School Preventive Hold* & *Blast-Radius Graph*:**
   Laporan anomali pertama dari 1 sekolah menahan secara internal (`LOCAL_HOLD`) sambil mengirim inspeksi prioritas internal ke sekolah serumpun. Jika kuorum $Q(N) = \min(N, \max(2, \lceil 0.25N \rceil))$ tercapai, atau terjadi *Clinical Override* (≥2 siswa bergejala + *dual sign-off* `KEPALA_SEKOLAH`/`PUSKESMAS`), atau batas timer habis (`AUTO_HOLD_EXPIRED`), seluruh sekolah penerima menerima layar peringatan merah **`HOLD & INSPECT`** secara real-time (<2 detik) via WebSocket Convex lengkap dengan konfirmasi ompreng diamankan (`confirmOmprengSecured`) dan visualisasi topologi *Blast-Radius Graph*.
5. **`F5` — Papan Transparansi Publik (*Janji vs. Saji*), Peta Semarang & *Hak Jawab*:**
   Halaman terbuka tanpa login (`/transparansi`) menampilkan peta interaktif sebaran SPPG Kota & Kabupaten Semarang, komparator foto menu acuan vs foto porsi sekolah + pagu + PCI + lencana alergen, pelaporan warga anonim tanpa PII (`publicReports` tanpa kolom nama/email/HP/IP), serta kanal **Hak Jawab Terbuka SPPG** yang tampil sejajar.
6. **`F6` — *Tamper-Evident SHA-256 Audit Trail* & *Incident Dossier PDF*:**
   Setiap mutasi pengubah status menulis entri `auditLogs` append-only berantai SHA-256 (`prevHash -> sha256Hash`) **dalam transaksi Convex yang sama**. Pengawas dapat menjalankan verifikasi integritas rantai (sisi server maupun browser) serta mencetak/mengunduh **Incident Dossier PDF** berformat **Formulir 1 Permenkes No. 2/2013**.

> **Kebijakan Demo Natural (Tanpa `/evaluasi` atau `F7 Judge Sandbox UI`):**  
> Untuk menjaga antarmuka web tetap 100% autentik seperti layanan publik produksi siap pakai, aplikasi tidak menampilkan halaman `/evaluasi`, banner mode uji, tombol isi cepat demo, ataupun UI *Judge Sandbox* (`F7`). Seluruh demonstrasi dan penjurian berjalan natural langsung di atas dataset simulasi Kota & Kabupaten Semarang (`convex/seed.ts`, `isSandbox: false`) melalui halaman masuk reguler `/masuk`. *(Utilitas partisi `convex/sandbox.ts` tetap tersedia khusus di sisi backend/CLI.)*

---

## Rute Utama Aplikasi

| Rute | Akses / Peran | Fungsi Utama |
| :--- | :--- | :--- |
| `/` | Publik (Tanpa Login) | Ringkasan pengawasan wilayah Semarang, pagu & jendela aman HACCP, serta navigasi peran |
| `/transparansi` | Publik (Tanpa Login) | Peta sebaran SPPG Semarang, kartu *Janji vs. Saji* + PCI, laporan warga *Zero-PII*, & Hak Jawab |
| `/masuk` | Semua Peran Terverifikasi | Portal masuk multi-tab: **Operator SPPG**, **PIC Sekolah**, dan **Pengawas** |
| `/dapur` | `sppg_operator` | Status SLHS Biner, form *Batch Passport* + Nonce + Bank Sampel, kartu QR cetak, & Hak Jawab |
| `/sekolah` & `/scan/:qrToken` | `school_pic` | Scanner QR kamera/manual, daftar kiriman SPS-3, *SajiCheck* 15 detik + PCI, *Mode Cek Mandiri*, & layar `HOLD & INSPECT` |
| `/pengawas` | `regulator_auditor` | Kontrol status SLHS & IKL, *Blast-Radius Graph*, eskalasi recall/klarifikasi, verifier SHA-256, & Dossier PDF |

---

## Panduan Alur Demo Natural per Peran

> **Keterangan Dataset Simulasi:** Seluruh akun, kode entitas SPPG (`SPPG-SMG-01` s.d. `SPPG-KSMG-06`), sekolah (NPSN awalan `90xxxxxx`), dan batch pada lingkungan demo merupakan **data simulasi terkurasi wilayah Kota & Kabupaten Semarang** (`convex/lib/seedData.ts`, 6 dapur SPPG & 18 sekolah).

### Kredensial Masuk (`/masuk`)

#### 1. Pengawas / Regulator (`regulator_auditor` — Tab **Pengawas**)

| Entitas | Email | Kata Sandi | Keterangan |
| :--- | :--- | :--- | :--- |
| `REG-SMG-01` | `auditor@curvis.sim` | `curvis-auditor-demo-2026` | Akses `/pengawas` (SLHS, Blast-Radius, Audit SHA-256, Dossier PDF) |

#### 2. Operator Dapur SPPG (`sppg_operator` — Tab **Operator SPPG**)

| Kode SPPG | Nama Dapur | Status SLHS | Email | Kata Sandi | Skenario Demo |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `SPPG-SMG-01` | SPPG Tembalang 01 | `VALID` | `sppg01@curvis.sim` | `curvis-sppg01-demo` | Batch aktif `B-SMG-01-ACTIVE` (3 sekolah siap uji kuorum) & buat batch baru |
| `SPPG-SMG-02` | SPPG Banyumanik 02 | `VALID` | `sppg02@curvis.sim` | `curvis-sppg02-demo` | Contoh batch `SMALL_13K` (Rp13.000) patuh standar BGN |
| `SPPG-SMG-03` | SPPG Pedurungan 03 | `VALID` | `sppg03@curvis.sim` | `curvis-sppg03-demo` | Contoh deviasi PCI pada salah satu sekolah + Hak Jawab |
| `SPPG-SMG-04` | SPPG Semarang Tengah 04 | `VALID` | `sppg04@curvis.sim` | `curvis-sppg04-demo` | Riwayat penundaan yang telah selesai (`RESOLVED_CLEARED`) |
| `SPPG-SMG-05` | SPPG Gunungpati 05 | `SUSPENDED` | `sppg05@curvis.sim` | `curvis-sppg05-demo` | Uji blokir *Binary SLHS Gate* di `/dapur` & server guard |
| `SPPG-KSMG-06` | SPPG Ungaran 06 | `EXPIRED` | `sppg06@curvis.sim` | `curvis-sppg06-demo` | Uji blokir sertifikat SLHS kedaluwarsa di `/dapur` |

#### 3. PIC Sekolah / Guru UKS (`school_pic` — Tab **PIC Sekolah**)

Masuk dengan memilih satuan pendidikan pada dropdown sekolah lalu memasukkan 6 digit PIN (contoh utama untuk 3 sekolah penerima batch aktif `B-SMG-01-ACTIVE` dari `SPPG-SMG-01`):

| NPSN | Sekolah Simulasi | Kecamatan | PIN | Dapur Pengirim |
| :--- | :--- | :--- | :---: | :--- |
| `90330101` | TK Negeri Pembina Tembalang | Kec. Tembalang | `202601` | `SPPG-SMG-01` |
| `90330102` | SDN Bulusan 01 Tembalang | Kec. Tembalang | `202602` | `SPPG-SMG-01` |
| `90330103` | SMPN 27 Tembalang | Kec. Tembalang | `202603` | `SPPG-SMG-01` |

*(15 sekolah simulasi lainnya pada `SPPG-SMG-02` hingga `SPPG-KSMG-06` juga dapat dipilih pada dropdown di `/masuk?tab=school` menggunakan NPSN `90330201`–`90330603` dan PIN berurutan `202604`–`202618`.)*

### Langkah Alur Demo End-to-End

1. **Papan Transparansi Publik (`/transparansi` — Tanpa Login):**
   Tinjau peta 6 SPPG Semarang, status SLHS, skor ketepatan waktu, rata-rata PCI, kartu perbandingan *Janji vs. Saji*, serta uji kirim observasi warga anonim (*Zero-PII*).
2. **Gerbang SLHS Biner & Segel Batch (`/masuk` → `/dapur`):**
   - Masuk dengan `sppg05@curvis.sim` (`SUSPENDED`) atau `sppg06@curvis.sim` (`EXPIRED`) untuk memastikan form pembuatan batch terkunci oleh *Binary SLHS Gate*.
   - Keluar lalu masuk dengan `sppg01@curvis.sim` (`VALID`), minta *4-digit session nonce*, isi suhu ≥60°C, unggah foto menu acuan + foto Bank Sampel 2×24 jam, lalu terbitkan *Batch Passport* beserta QR per sekolah.
3. **Inspeksi 15 Detik & Simulasi Hold Real-Time 3 Sekolah (`/masuk?tab=school` → `/sekolah`):**
   - Buka 3 tab/perangkat terpisah untuk 3 sekolah penerima `B-SMG-01-ACTIVE` (`90330101`, `90330102`, `90330103`).
   - Sekolah 1 mengirim *SajiCheck* dengan keputusan `ANOMALY` → batch masuk `LOCAL_HOLD` (internal, belum memicu alarm massal di papan publik).
   - Sekolah 2 mengirim `ANOMALY` → kuorum $Q(3)=2$ tercapai dan memicu `PRECAUTIONARY_HOLD` secara atomik; Sekolah 3 langsung menampilkan layar penuh **`HOLD & INSPECT`** (<2 detik tanpa refresh) beserta tombol **Konfirmasi Ompreng Diamankan**.
   - Sekolah di luar daftar penerima ditolak di server oleh kunci SPS-3 (`requireBatchRecipient`), sedangkan tab **Mode Cek Mandiri** tetap memungkinkan pemeriksaan berbasis foto label fisik.
4. **Command Center, Verifier SHA-256 & Incident Dossier (`/masuk?tab=regulator` → `/pengawas`):**
   Masuk sebagai `auditor@curvis.sim`, pantau topologi *Blast-Radius Graph*, eskalasi ke `OFFICIAL_RECALL_CLASS_I` atau pulihkan dengan berita acara (`RESOLVED_CLEARED`), jalankan verifikasi rantai SHA-256 di panel audit, lalu buka & cetak **Incident Dossier PDF (Formulir 1 Permenkes No. 2/2013)**.
5. **Hak Jawab Terbuka SPPG (`/dapur` → `/transparansi`):**
   Masuk sebagai `sppg01@curvis.sim` (atau `sppg03@curvis.sim`), kirim tanggapan resmi pada tombol **Hak Jawab**, dan lihat klarifikasi tersebut tampil sejajar di papan publik `/transparansi` serta tercatat di `auditLogs`.

---

## Arsitektur Sistem & Struktur Monorepo

### Ringkasan Stack Teknologi

- **Runtime & Package Manager:** Bun
- **Frontend:** React 19, Vite 6, TypeScript (`~5.8`), Tailwind CSS v4, Radix UI, React Router v7, React Hook Form + Zod, `lucide-react`, `sonner`, `qrcode`, `html5-qrcode`
- **PWA:** Web App Manifest (`public/manifest.webmanifest`) + Service Worker (`public/sw.js`) + penyangga draf luring
- **Backend:** Convex (database reaktif real-time, transaksi ACID lintas tabel, `ctx.scheduler`, File Storage)
- **Kriptografi & Pengujian:** `@noble/hashes` (SHA-256), `oxlint`, `bun test`, `vitest` + `convex-test` (`edge-runtime`)
- **Deployment:** Vercel + Convex atomic deploy (`vercel.json`)

### Pemisahan Pure Logic (`src/lib/`) vs Backend Convex (`convex/`)

- **`src/lib/*.ts` (Pure Domain Logic — Zero Convex Imports):**
  Seluruh aturan keputusan inti (`haccp.ts`, `quorum.ts`, `pci.ts`, `hashChain.ts`, `slhs.ts`, `qrToken.ts`, `transparency.ts`, `auditFormat.ts`, `imagePrivacy.ts`) ditulis sebagai fungsi TypeScript murni tanpa import `convex/*`, sehingga deterministik, mudah diaudit baris demi baris, dan langsung dapat diuji melalui `bun test`.
- **`convex/*.ts` (Guards & Transaksi Server):**
  Handler backend (`auth.ts`, `kitchens.ts`, `batches.ts`, `prechecks.ts`, `killswitch.ts`, `transparency.ts`, `auditTrail.ts`, `media.ts`, `seed.ts`) selalu menegakkan guard otorisasi sisi server di awal handler (`requireAuth`, `requireRole`, `requireKitchenOwnership`, `requireSchoolOwnership`, `requireValidSlhs`, `requireBatchRecipient`), memanggil fungsi murni dari `src/lib/`, dan menulis log SHA-256 ke tabel append-only `auditLogs` via `recordAuditEvent` dalam **transaksi mutasi yang sama**.

```text
curvis/
├── convex/                        # Backend Convex: schema, guard server, audit SHA-256, seed & test integrasi
│   ├── _generated/                # Codegen resmi Convex
│   ├── lib/                       # audit.ts, guards.ts, tokens.ts, seedData.ts
│   ├── schema.ts                  # Definisi skema 13 tabel & indeks
│   ├── auth.ts                    # Login PBKDF2-SHA256, session, & daftar sekolah login
│   ├── kitchens.ts                # Registri SPPG, IKL, & Binary SLHS Gate (F1)
│   ├── batches.ts                 # Nonce, Batch Passport, & scheduler HACCP (F2)
│   ├── prechecks.ts               # SajiCheck, PCI, Mode Cek Mandiri, & SPS-3 (F3)
│   ├── killswitch.ts              # Graduated Hold, auto-expire, & eskalasi regulator (F4)
│   ├── transparency.ts            # Board publik Zero-PII, laporan warga, & Hak Jawab (F5)
│   ├── auditTrail.ts              # Verifier rantai SHA-256 & aggregator Incident Dossier (F6)
│   ├── media.ts                   # Generate upload URL & validasi metadata foto
│   ├── seed.ts                    # Seed idempoten dataset simulasi Semarang
│   ├── sandbox.ts                 # Utilitas reset partisi isSandbox (opsional CLI/backend)
│   └── *.test.ts                  # Integration test Convex (vitest + convex-test)
├── src/
│   ├── app/                       # Auth context, session provider, & Convex React provider
│   ├── components/                # Komponen UI & modul fitur (BlastRadiusGraph, SemarangCivicMap, AuditTrailPanel, dll.)
│   ├── lib/                       # Pure domain logic TANPA import Convex (haccp, quorum, pci, hashChain, imagePrivacy)
│   ├── pages/                     # Halaman per rute (/transparansi, /masuk, /dapur, /sekolah, /scan/:qrToken, /pengawas)
│   └── App.tsx                    # Router utama & LandingShell
├── public/                        # manifest.webmanifest, sw.js, ikon PWA, & aset visual demo
├── tests/                         # Unit test domain logic & keamanan dev server
├── docs/                          # Dokumentasi arsitektur, domain, kontrak API, hukum 2026, & rencana sprint
├── PRD.md                         # Product Requirements Document (v1.2)
└── vercel.json                    # Konfigurasi atomic deploy Vercel + security headers
```

Lihat penjelasan diagram alur dan desain backend secara rinci di [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md).

---

## Menjalankan di Lokal & Quality Gates

### Prasyarat
- **Bun** (direkomendasikan) atau Node.js v22+
- Akun **Convex** untuk backend lokal (`bunx convex dev`)

### Langkah Setup Lokal

```bash
git clone https://github.com/201dev/curvis.git
cd curvis
bun install
cp .env.example .env.local
```

Jalankan backend Convex dan isi data awal simulasi Semarang, lalu nyalakan server frontend:

```bash
# Terminal 1 — Jalankan Convex dev & codegen (otomatis mengisi VITE_CONVEX_URL di .env.local)
bunx convex dev

# (Sekali saat setup awal / reset data simulasi utama) Tanam dataset seed Semarang:
bunx convex run seed:seedProduction

# Terminal 2 — Jalankan Vite dev server (http://localhost:5173)
bun run dev
```

### Variabel Lingkungan (`.env.local` & Deployment)

| Variabel | Sifat | Keterangan |
| :--- | :--- | :--- |
| `VITE_CONVEX_URL` | Wajib untuk koneksi live | URL deployment Convex (terisi otomatis oleh `bunx convex dev`; tanpa nilai ini aplikasi tetap boot bersih dalam mode luring) |
| `VITE_MAPTILER_KEY` | Opsional | API key MapTiler untuk peta publik; tanpa key, peta ilustrasi tetap tersedia |
| `CONVEX_DEPLOY_KEY` | Deployment Vercel | Production deploy key Convex untuk build atomik `vercel.json` |

### Perintah Quality Gates

```bash
bun run lint         # Analisis statis kode dengan oxlint
bun run test         # Unit test aturan domain & keamanan (via script package.json)
bun test             # Menjalankan seluruh suite unit test di direktori tests/
bun run test:convex  # Integration test handler Convex (vitest --environment edge-runtime)
bun run build        # Typecheck (tsc -b) dan production build ke dist/
```

### Deployment Produksi & Seeding (`Vercel + Convex Prod`)

Konfigurasi atomic deploy di [`vercel.json`](vercel.json) menjalankan `bunx convex deploy --cmd-url-env-var-name VITE_CONVEX_URL --cmd 'bun run build'` (memerlukan `CONVEX_DEPLOY_KEY` pada environment Vercel).

Setelah fungsi Convex ter-deploy ke lingkungan produksi, jalankan perintah berikut **satu kali** (idempoten) untuk mengisi dataset simulasi Semarang (`isSandbox: false`) pada Convex Production:

```bash
bunx convex run --prod seed:seedProduction
```

> Tanpa menjalankan `bunx convex run --prod seed:seedProduction` pada deployment Convex Production yang baru, halaman publik `/transparansi` dan dropdown `/masuk` akan menampilkan 0 entitas SPPG/sekolah.

---

## Transparansi Penggunaan AI (Rulebook G.6)

> Bagian ini disediakan secara terbuka pada dokumentasi repositori sebagai pemenuhan **Rulebook G.6 TECHCOMFEST 2027** dan **tidak ditampilkan sebagai klaim atau label AI di antarmuka web aplikasi**.

1. **Peran AI Coding Assistant dalam Pengembangan:**
   Selama pengembangan, tim memanfaatkan AI coding assistant untuk membantu *scaffolding* boilerplate komponen antarmuka, penyusunan utilitas pemformatan/validasi form, perumusan skenario awal unit/integration test, serta penyuntingan dokumentasi teknis.
2. **Kendali Penuh, Verifikasi & Kepemilikan Kode oleh Tim:**
   Seluruh desain arsitektur sistem, pemetaan regulasi pangan nasional (SE Kepala BGN No. 16/2026, Permenkes No. 2/2023 & No. 2/2013, PerBPOM No. 22/2025, UU PDP, Putusan MK No. 105/2024, KUHP Baru), skema database `convex/schema.ts`, peninjauan baris demi baris, serta verifikasi guard otorisasi sisi server (`requireAuth`, `requireRole`, `requireValidSlhs`, `requireBatchRecipient`) dikerjakan dan diverifikasi langsung oleh anggota tim.
3. **100% Logika Inti Deterministik Tanpa API LLM/AI:**
   Aplikasi Curvis berjalan sepenuhnya secara **deterministik** tanpa memanggil API LLM atau model AI eksternal saat runtime. Seluruh perhitungan krusial—evaluasi jendela waktu-suhu HACCP (`src/lib/haccp.ts`), rumus kuorum anti-sabotase $Q(N)$ & *Clinical Override* (`src/lib/quorum.ts`), skor objektif PCI 0–100% (`src/lib/pci.ts`), dan rantai integritas SHA-256 (`src/lib/hashChain.ts`)—berjalan pada aturan kode yang pasti dan teruji otomatis.
4. **Kontrol Keamanan Data & Kepatuhan UU PDP:**
   Tim memverifikasi langsung pemisahan tabel internal `reporterIdentities`, aturan *Zero-Child-PII* (tanpa nama/NISN/wajah anak), *Zero-Individual-Naming*, serta sanitasi 100% metadata EXIF foto di browser (`src/lib/imagePrivacy.ts`) melalui rangkaian test otomatis.
5. **Kesiapan Verifikasi Kode Sumber di Babak Final:**
   Tim menguasai seluruh alur kerja, keputusan teknis, serta struktur kode monorepo dan siap melakukan verifikasi kode sumber secara langsung (*live source code review*) bersama dewan juri pada babak final.

---

## Dokumentasi Terkait

- [`PRD.md`](PRD.md) — Product Requirements Document (`v1.2`)
- [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md) — Arsitektur React + Vite + PWA + Convex
- [`docs/domain/DOMAIN.md`](docs/domain/DOMAIN.md) — Terminologi domain, *state machine*, dan skema Convex
- [`docs/domain/ALGORITHMS.md`](docs/domain/ALGORITHMS.md) — Rumus murni HACCP, Kuorum $Q(N)$, PCI, dan rantai SHA-256
- [`docs/api/CONVEX_API.md`](docs/api/CONVEX_API.md) — Kontrak query, mutation, dan error code Convex
- [`docs/security/SECURITY_LEGAL.md`](docs/security/SECURITY_LEGAL.md) — Perisai hukum 2026 & kepatuhan UU PDP
- [`docs/engineering/DEVELOPMENT.md`](docs/engineering/DEVELOPMENT.md) — Panduan pengembangan lokal & deployment Vercel
- [`docs/SPRINT_PLAN.md`](docs/SPRINT_PLAN.md) — Peta pengerjaan 2 Sprint & persiapan presentasi/video
- [`docs/project/IMPLEMENTATION_STATUS.md`](docs/project/IMPLEMENTATION_STATUS.md) — Status implementasi aktual
- [`docs/project/QA_DEFENSE.md`](docs/project/QA_DEFENSE.md) — Ringkasan Q&A teknis/regulasi & checklist video demo
- [`docs/README.md`](docs/README.md) — Indeks dokumentasi lengkap

---

*Seluruh data dapur SPPG, sekolah, dan batch pada lingkungan demo merupakan data simulasi terkurasi wilayah Kota dan Kabupaten Semarang.*
