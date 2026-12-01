# Product Requirements Document (PRD): Curvis

**Platform Pengawasan Rantai Keamanan Pangan Preventif (*Golden-Hour Kill-Switch*) & Transparansi Porsi-Anggaran Program Makan Bergizi Gratis (MBG)**

---

## 1. Informasi Dokumen & Ringkasan Eksekutif

### Metadata Dokumen

| Atribut | Detail |
| :--- | :--- |
| **Nama Produk** | **Curvis** |
| **Versi Dokumen** | `1.0 — Draft MVP Techcomfest 2027` |
| **Kompetisi Target** | Web Application Competition TECHCOMFEST 2027 (UKM PCC Politeknik Negeri Semarang) |
| **Tema Utama & Lomba** | *"CHAMPIONS OF THE DEEP: Pioneer of Ultimate Tech Core"* / *"Dive into the Ultimate Tech Core of Digital Innovation"* |
| **Sub-Tema & SDG** | **Sub-Tema 1 — Smart Governance & Public Service** (*Web Innovation for Efficient and Transparent Public Services*) · **SDG 16** (*Peace, Justice, and Strong Institutions*) |
| **Batas Pengumpulan Penyisihan** | **18 Desember 2026 pukul 23.59 WIB** *(19 hari sejak 29 November 2026)* |
| **Jadwal Final Luring** | **27 Januari 2027** di Politeknik Negeri Semarang (10 Tim Terbaik) |
| **Status Dokumen** | Nama produk dikunci (**Curvis**); tim sedang memfinalisasi *Tech Stack* & keputusan arsitektur terbuka |

### Ringkasan Eksekutif (*Executive Summary*)

**Curvis** adalah aplikasi web *multi-actor* yang dirancang untuk memutus mata rantai keracunan massal serta menyehatkan akuntabilitas pengadaan dan kualitas porsi pada pelaksanaan program **Makan Bergizi Gratis (MBG)**. Alih-alih menjadi portal pengaduan pasca-kejadian yang baru bekerja setelah siswa jatuh sakit, **Curvis** membangun mekanisme **tata kelola preventif tertutup (*closed-loop preventive governance*)** yang mengunci kepatuhan dapur **Satuan Pelayanan Pemenuhan Gizi (SPPG)** sebelum produksi, melacak jendela aman waktu–suhu (*HACCP Golden-Hour Countdown*) selama distribusi, mengeksekusi **penghentian distribusi serentak lintas sekolah (*Cross-School Preventive Kill-Switch*)** dalam hitungan detik bila terdeteksi anomali pangan, dan membuka perbandingan visual antara **pagu anggaran bahan baku resmi vs foto porsi riil di sekolah** secara transparan bagi publik dengan perlindungan hak jawab yang adil.

### Pernyataan Masalah (*Problem Statement*)

Pelaksanaan program MBG dengan alokasi anggaran negara ratusan triliun rupiah dihadapkan pada krisis ganda di tingkat operasional tapak: **(1) krisis keamanan pangan** akibat jeda masak-ke-konsumsi yang kerap melampaui batas aman mikrobiologis, minimnya kontrol suhu dan Bank Sampel, serta ketiadaan mekanisme penarikan cepat lintas sekolah sebelum makanan dikonsumsi; dan **(2) ruang gelap transparansi pengadaan serta kualitas porsi** di mana masyarakat, sekolah, dan pengawas tidak memiliki bukti terstruktur apakah dapur SPPG benar-benar mengantongi **Sertifikat Laik Higiene Sanitasi (SLHS)** yang valid dan menyalurkan porsi sesuai pagu bahan baku resmi. Sistem pelaporan konvensional bersifat **reaktif (*post-incident*)**, terputus antar-aktor, dan tidak memicu tindakan penghentian dini.

### Proposisi Nilai Inti (*Core Value Proposition*)

1. **Gerbang Kepatuhan Biner (*Binary SLHS Compliance Gate*):** Mencegah penerbitan *Batch QR* secara sistem apabila status SLHS dapur SPPG tidak valid/dibekukan.
2. **Kontrol Rantai Waktu–Suhu Deterministik (*HACCP Golden-Hour Countdown*):** Memantau usia matang pangan secara *real-time* dari kompor dapur SPPG hingga meja kelas sesuai ambang aman Kemenkes/BPOM (maksimal 4 jam suhu ruang; 2 jam anjuran ketat; 1 jam pada suhu lingkungan >32°C).
3. **Rem Darurat Lintas Sekolah (*Cross-School Preventive Kill-Switch*):** Satu dapur SPPG umumnya memasok banyak sekolah sekaligus; saat **≥2 sekolah** pada *batch* yang sama melaporkan anomali atau **1 sekolah** melaporkan kondisi kritis berbukti foto, sistem seketika menyiarkan sinyal **STOP DISTRIBUSI** ke seluruh sekolah lain yang menerima *batch* serupa *sebelum* makanan dikonsumsi siswa.
4. **Transparansi Porsi vs Anggaran Berkeadilan:** Memadukan papan pembanding visual *Pagu Bahan Baku Resmi vs Foto Porsi Riil Sekolah*, rekam jejak audit terverifikasi hash SHA-256, serta kanal **Hak Jawab SPPG** agar terhindar dari tuduhan sepihak.

---

## 2. Latar Belakang Masalah & Landasan Data Empiris (2025–2026)

Seluruh rancangan fitur pada **Curvis** berpijak pada temuan surveilans kesehatan, kajian risiko korupsi, serta regulasi resmi tata kelola MBG dan pelayanan publik Indonesia periode 2025–2026.

| Dimensi Masalah | Data Empiris & Regulasi Terverifikasi (2025–2026) | Celah Sistemik yang Diserang Curvis |
| :--- | :--- | :--- |
| **Skala Insiden Keamanan Pangan MBG** | Laporan surveilans dan pemantau independen per **September 2026** mencatat akumulasi **>50.000 kasus keracunan** terkait MBG di ratusan kabupaten/kota. Badan Gizi Nasional (BGN) menjatuhkan sanksi hingga penutupan ribuan unit dapur SPPG bermasalah. | Penanganan masih reaktif setelah Kejadian Luar Biasa (KLB) terjadi; belum ada sistem *early warning* dan *batch recall* lintas sekolah sebelum jam makan siang. |
| **Pelanggaran Jendela Waktu & Suhu (*HACCP Danger Zone*)** | Pedoman **BPOM** & **Kemenkes** menetapkan *Danger Zone* pertumbuhan bakteri patogen (*Salmonella*, *E. coli*, *Staphylococcus aureus*, *Bacillus cereus*) pada **5°C–60°C** (berlipat ganda tiap 10–20 menit). Batas aman suhu ruang (*holding time*) maksimal **4 jam** (Kemenkes/Permenkes Higiene Sanitasi Pangan), anjuran ketat BPOM **2 jam** (atau **1 jam** bila suhu lingkungan >32°C) tanpa *hot-holding* **>60°C** atau pendingin **<5°C**. Pada banyak kasus MBG, makanan dimasak dini hari dan baru dimakan siang hari (**6–11 jam**). | Ketiadaan pelacakan waktu selesai masak terikat *Batch QR* dan penguncian otomatis bila makanan melewati batas waktu aman 4 jam. |
| **Kewajiban Mutlak SLHS & Bank Sampel** | Kebijakan BGN bersama SE Kemenkes menegaskan **SLHS** dari Dinkes Kab/Kota (pasca Inspeksi Kesehatan Lingkungan/IKL: kebersihan dapur, pemisahan bahan mentah–matang, kontrol suhu, air bersih, sertifikasi penjamah pangan) sebagai **syarat mutlak biner (0 atau 1)**. Jasa boga juga wajib menyimpan **Bank Sampel** makanan matang di lemari pendingin **2×24 jam** untuk investigasi KLB. | Sekolah dan orang tua tidak bisa memverifikasi apakah dapur pemasok benar-benar ber-SLHS aktif dan telah menyisihkan Bank Sampel 2×24 jam pada hari pengiriman tersebut. |
| **Struktur Pagu Harga Porsi Resmi BGN (2025–2026)** | **Porsi Kecil** (Balita/PAUD/TK/SD Kelas 1–3): **Rp13.000/porsi** (**Rp8.000** bahan baku + maks **Rp3.000** operasional dapur + **Rp2.000** insentif fasilitas SPPG). **Porsi Besar** (SD Kelas 4+/SMP/SMA/Ibu Hamil & Menyusui): **Rp15.000/porsi** (**Rp10.000** bahan baku + maks **Rp3.000** operasional + **Rp2.000** insentif fasilitas). | Publik dan sekolah tidak punya alat pembanding langsung antara klaim menu + pagu bahan baku (Rp8.000 / Rp10.000) melawan wujud porsi riil di ompreng. |
| **Risiko Korupsi Pengadaan & Penunjukan Mitra** | *Corruption Risk Assessment* (CRA) **KPK** & **Transparency International Indonesia (TII)** menyoroti kerentanan konflik kepentingan penunjukan mitra/yayasan SPPG serta lemahnya transparansi Pengadaan Barang dan Jasa (PBJ). Skor **IPK Indonesia** turun dari 37 (2024) menjadi **34/100 (peringkat 109/180)** pada 2025. | Tidak ada jejak audit digital permanen yang menghubungkan dapur SPPG, kualitas porsi aktual, ketepatan distribusi, dan riwayat anomali secara terbuka. |
| **Maladministrasi Layanan Publik & Perlindungan Data** | Laporan masyarakat ke **Ombudsman RI** melonjak dari 10.846 (2024) menjadi **23.596 laporan (2025)**, disertai terbitnya **Peraturan Ombudsman No. 61 Tahun 2025** tentang Penilaian Maladministrasi serta kewajiban standar pelayanan **UU No. 25 Tahun 2009** dan pelindungan data pribadi **UU No. 27 Tahun 2022 (UU PDP)**. | Portal aduan konvensional lambat merespons (*penundaan berlarut*), rentan mengintimidasi pelapor di tingkat lokal, atau memicu pencemaran nama baik tanpa klarifikasi terstruktur. |

### Mengapa Portal Pengaduan Eksisting Gagal (*Gap Analysis*)

1. **Terlambat Secara Struktural:** Formulir aduan umum baru diisi warga berjam-jam atau berhari-hari setelah makanan habis dimakan, padahal kontaminasi pangan dapat dibendung di jendela **15 detik serah terima di sekolah**.
2. **Silo Antar-Sekolah:** Sekolah A yang mencium bau asam pada lauk sering kali hanya menyingkirkan ompreng secara diam-diam tanpa menyadari bahwa Sekolah B, C, dan D yang dipasok dari kuali dan *batch* yang sama sedang bersiap membagikannya kepada ribuan siswa lain.
3. **Nol Verifikasi Kontekstual & Rentan Fitnah:** Aduan teks anonim tanpa bukti *batch*, foto porsi terikat *timestamp*, dan hak jawab SPPG mudah berubah menjadi kabar bohong atau tidak layak ditindaklanjuti secara hukum oleh pengawas.

---

## 3. Pemetaan Strategis terhadap Rubrik Penilaian Techcomfest 2027

Rancangan produk dan ruang lingkup MVP disusun agar memaksimalkan skor di setiap komponen penilaian babak penyisihan dan final luring berdasarkan `Rulebook WEB APP Techcomfest 2027.pdf`.

| Kriteria Penilaian (Bobot) | Indikator Rulebook | Strategi Pemenuhan dalam Curvis |
| :--- | :--- | :--- |
| **1. Fungsionalitas & Kinerja Web (30%)** | Dapat diakses lancar di hosting publik; fitur utama bebas *bug* fatal; kecepatan muat dan responsivitas web tinggi. | Arsitektur web ringkas dengan alur inti deterministik (QR scanner native browser, timer HACCP *real-time*, pub/sub *Kill-Switch*, dan *Judge Sandbox* terisolasi agar setiap fitur dapat langsung diuji juri dalam <60 detik). |
| **2. Kesesuaian Tema & Solusi (25%)** | Relevansi jelas dengan Sub-Tema 1 (SDG 16), kejelasan masalah, dan dampak nyata. | Menyerang titik temu langsung antara transparansi anggaran negara (pagu Rp13.000/Rp15.000 & risiko PBJ versi CRA KPK/TII), kepatuhan regulasi (SLHS biner & UU 25/2009), dan pencegahan KLB (>50.000 kasus keracunan MBG). |
| **3. Desain UI/UX & Estetika Visual (25%) + Nominasi *Best Visual Aesthetics*** | Kemudahan navigasi, kenyamanan antarmuka, konsistensi tata letak, skema warna, tipografi, dan estetika visual. **Dilarang template / website builder.** | Sistem desain *bespoke* 100% kustom memadukan *High-Trust Civic Editorial* (peta transparansi & komparator porsi) dan *Mission-Critical Operational UI* (layar merah *Kill-Switch* & graf *Blast-Radius*). |
| **4. Kelengkapan & Kualitas Demo Video (20%)** | Penjelasan alur kerja runtut, informatif, dan konsep mudah dipahami. | Alur demo *split-screen* dramatis yang memperlihatkan aksi nyata: 2 sekolah memindai QR & menandai anomali → *Blast-Radius Graph* dan sirene visual menyala serentak di layar sekolah ke-3 dan *Command Center* dalam <2 detik. |
| **Kepatuhan Aturan Teknis (Poin G.1–G.7)** | Orisinal, bebas template/promosi, patuh hukum RI, AI aman & dapat dijelaskan, wajib **Monorepo GitHub**. | Seluruh kode berada dalam satu **monorepo GitHub** terdokumentasi; pelaporan memakai *legal framing* netral (*Indikasi Anomali / Deviasi Porsi*, bukan tuduhan pidana) + ruang Hak Jawab; pelapor warga berprinsip *Zero-PII*. |

---

## 4. Target Pengguna (*User Personas*) & Matriks Peran (RBAC)

### Profil 4 Aktor Utama

1. **Operator / Ahli Gizi Dapur SPPG**
   - *Konteks & Kebutuhan:* Mengelola produksi harian ratusan hingga ribuan porsi untuk beberapa sekolah sekaligus di bawah tekanan tenggat distribusi. Membutuhkan alur pencatatan *Batch Passport* yang cepat (<1 menit per *batch*), kepastian status SLHS, serta ruang **Hak Jawab** untuk meluruskan temuan atau kendala di lapangan.
   - *Akses:* Terautentikasi (*role* `sppg_operator`).
2. **PIC Sekolah / Guru UKS**
   - *Konteks & Kebutuhan:* Menerima pengiriman ompreng di pagi/siang hari menggunakan ponsel pribadi di area selasar sekolah. Tidak punya waktu mengisi formulir birokratis; butuh pemindaian QR kilat, *checklist* sensorik maksimal 15 detik sebelum bel makan berbunyi, dan peringatan langsung bila *batch* dari dapur pemasok ditarik.
   - *Akses:* Terautentikasi ringan berbasis akun/PIN sekolah terikat (`school_pic`).
3. **Orang Tua Siswa & Publik (*Public Watchdog*)**
   - *Konteks & Kebutuhan:* Ingin memastikan anak menerima makanan yang higienis dan sesuai pagu gizi tanpa perlu membuat akun atau takut diintimidasi akibat melaporkan kejanggalan.
   - *Akses:* Terbuka tanpa login (`public_citizen`), pelaporan anonim **Zero-PII** (tidak menyimpan nama, NIK, atau nomor telepon pelapor).
4. **Regulator / Pengawas (BGN, Dinkes Kab/Kota, BPOM, Ombudsman)**
   - *Konteks & Kebutuhan:* Memantau kepatuhan SLHS biner seluruh dapur di wilayahnya, melihat graf dampak penarikan (*Blast-Radius Recall*), mengaudit akuntabilitas porsi vs pagu, dan mengunduh bukti kronologi terstruktur untuk tindak lanjut IKL atau investigasi KLB.
   - *Akses:* Terautentikasi penuh (`regulator_auditor`) pada modul *Command Center*.

### Matriks Hak Akses (*Role-Based Access Control*)

| Kapabilitas / Aksi Sistem | Operator SPPG | PIC Sekolah / UKS | Publik / Orang Tua | Regulator / Pengawas |
| :--- | :---: | :---: | :---: | :---: |
| Melihat Peta Transparansi SPPG, Status SLHS & Komparator Porsi | Baca | Baca | Baca | Baca |
| Mengelola & Mengubah Status Biner SLHS Dapur SPPG | Baca | Baca | Baca | **Ubah (`VALID`/`SUSPENDED`/`EXPIRED`)** |
| Membuat *Batch Passport* & Generate QR *(terkunci jika SLHS ≠ `VALID`)* | **Buat / Kelola** | Baca | Baca Ringkas | Baca Penuh |
| Mengunggah Bukti Wajib Bank Sampel 2×24 Jam | **Buat** | — | Indikator Tampil | Audit |
| Memindai QR & Melakukan *15-Second Sensory Pre-Check* Sekolah | Baca | **Buat / Kirim** | Foto Porsi Tampil | Baca |
| Menerima Siaran Darurat *Cross-School Kill-Switch* | **Terima** | **Terima & Konfirmasi** | Status Terbuka | **Pantau & Eskalasi** |
| Memicu *Kill-Switch* Manual / Eskalasi Investigasi KLB | — | Pemicu via Konsensus / Kritis | — | **Pemicu Langsung / Eskalasi** |
| Mengirim Laporan Indikasi Warga Anonim (*Zero-PII*) | — | — | **Buat (Anonim)** | Tinjau |
| Memberikan Klarifikasi Resmi (*Hak Jawab Terbuka*) | **Buat** | — | Baca | Baca & Verifikasi |
| Mengunduh *Hash-Verified Incident Dossier* (PDF) & Audit Log | Baca | Baca Ringkas | — | **Unduh Penuh** |

---

## 5. Arsitektur Alur *Closed-Loop* Preventif & *State Machine*

### 5.1 Alur Interaksi Multi-Aktor (*Closed-Loop Preventive Flow*)

```mermaid
flowchart LR
    A["Dapur SPPG"] --> B{"Cek Gerbang SLHS Biner"}
    B -- "SLHS Non-Aktif / Suspended" --> C["BLOKIR: Tidak Dapat Terbit Batch QR"]
    B -- "SLHS VALID" --> D["Buat Batch Passport (Pagu, Foto Menu, Jam Masak, Bank Sampel 2x24j)"]
    D --> E["Mulai HACCP Golden-Hour Timer + Terbit QR"]
    E --> F["Pengiriman ke Sekolah A, B, C"]
    F --> G{"Evaluasi Timer & Pre-Check 15 Detik"}
    G -- "Melewati 4 Jam Tanpa Hot-Holding" --> H["AUTO-HOLD EXPIRED: Tahan Distribusi"]
    G -- ">= 2 Sekolah Anomali ATAU 1 Sekolah Kritis" --> I["KILL-SWITCH: Recall Serentak Semua Sekolah Batch Sama"]
    G -- "Aman dalam Jendela Waktu & Komponen Lengkap" --> J["CLEARED: Boleh Dibagikan ke Siswa"]
    I --> K["Log Hash SHA-256 + Command Center Pengawas + Hak Jawab SPPG"]
    H --> K
    J --> L["Publikasi ke Papan Transparansi (Klaim Menu vs Foto Porsi Sekolah)"]
    L --> M["Pantauan Orang Tua, Laporan Anonim Zero-PII & Ekspor Dossier PDF"]
```

### 5.2 Siklus Status Batch Makanan (`food_batches` State Machine)

```mermaid
stateDiagram-v2
    [*] --> DRAFT: SPPG mulai input batch (SLHS VALID)
    DRAFT --> SEALED_SAFE: Kunci jam masak + foto menu + Bank Sampel 2x24j (0-2 jam)
    SEALED_SAFE --> WARNING_WINDOW: Suhu ruang melewati 2 jam (atau 1 jam jika >32C)
    SEALED_SAFE --> CLEARED_SERVED: Semua sekolah selesai Pre-Check aman
    WARNING_WINDOW --> CLEARED_SERVED: Pre-Check sekolah aman sebelum batas 4 jam
    SEALED_SAFE --> AUTO_HOLD_EXPIRED: Waktu >4 jam tanpa hot-holding >60C
    WARNING_WINDOW --> AUTO_HOLD_EXPIRED: Waktu >4 jam sebelum konfirmasi distribusi
    SEALED_SAFE --> RECALLED_KILLSWITCH: >=2 sekolah Anomali ATAU 1 sekolah Kritis
    WARNING_WINDOW --> RECALLED_KILLSWITCH: >=2 sekolah Anomali ATAU 1 sekolah Kritis
    AUTO_HOLD_EXPIRED --> ESCALATED_AUDIT: Diteruskan ke Dinkes/BGN + Hak Jawab SPPG
    RECALLED_KILLSWITCH --> ESCALATED_AUDIT: Ekspor Incident Dossier SHA-256 ke Regulator
    CLEARED_SERVED --> [*]
    ESCALATED_AUDIT --> [*]
```

---

## 6. Spesifikasi Fitur Fungsional

Seluruh fitur dikelompokkan berdasarkan tingkat prioritas untuk menjamin MVP bebas *bug* sebelum tenggat **18 Desember 2026**: **P0** (wajib tuntas & *live* untuk penyisihan), **P1** (penguat utama kualitas produk & video demo), dan **P2** (pengembangan lanjutan pasca-penyisihan menuju final luring).

### F1 — Registri SPPG & *Binary SLHS Compliance Gate* `(Prioritas: P0)`

- **User Story:** Sebagai pengawas Dinkes/BGN, saya ingin memastikan hanya dapur SPPG berstatus SLHS valid yang dapat menerbitkan *Batch Passport* harian, agar dapur tak bersertifikat tidak mendistribusikan makanan secara diam-diam.
- **Aturan Bisnis (*Business Rules*):**
  1. Setiap dapur SPPG memiliki status SLHS biner efektif (`VALID` vs non-valid: `EXPIRED`, `SUSPENDED`, `UNVERIFIED`), nomor sertifikat SLHS, tanggal terbit & kedaluwarsa, koordinat lokasi dapur, serta daftar item inspeksi IKL ringkas (kebersihan area, pemisahan bahan mentah–matang, kontrol suhu, air bersih, sertifikasi penjamah pangan).
  2. Jika `slhs_status !== 'VALID'` atau tanggal kedaluwarsa `< today`, tombol **"Terbitkan Batch QR"** dikunci total (*hard lock*) baik di antarmuka maupun di validasi *backend* (`HTTP 403 Forbidden`).
  3. Setiap perubahan status SLHS oleh regulator langsung tercatat di `audit_logs` berantai hash dan diperbarui secara publik di profil peta SPPG.
- **Kriteria Penerimaan (*Acceptance Criteria*):**
  - Mengubah status SPPG menjadi `SUSPENDED` seketika memblokir pembuatan batch baru untuk dapur tersebut tanpa perlu memuat ulang aplikasi dan memunculkan lencana status non-valid pada profil publik.

### F2 — *Batch Passport Generator* (QR + HACCP Countdown + Bank Sampel 2×24 Jam) `(Prioritas: P0)`

- **User Story:** Sebagai operator/ahli gizi SPPG, saya ingin mencatat satu kali data produksi *batch* harian dan otomatis menghasilkan QR untuk ditempel pada wadah kiriman ke setiap sekolah.
- **Aturan Bisnis (*Business Rules*):**
  1. Memilih jenjang porsi sesuai struktur resmi BGN:
     - **Porsi Kecil** (PAUD/TK/Balita/SD Kelas 1–3): Pagu total **Rp13.000** (Pagu bahan baku acuan **Rp8.000**, operasional maks **Rp3.000**, insentif fasilitas **Rp2.000**).
     - **Porsi Besar** (SD Kelas 4+/SMP/SMA/Ibu Hamil & Menyusui): Pagu total **Rp15.000** (Pagu bahan baku acuan **Rp10.000**, operasional maks **Rp3.000**, insentif fasilitas **Rp2.000**).
  2. Wajib mengisi: nama menu & daftar komponen gizi (karbohidrat, protein hewani/nabati, sayur, buah/susu), **foto menu acuan**, **waktu selesai masak** (*cooking_finished_at*), **daftar sekolah tujuan** beserta jumlah porsi, dan **metode penyimpanan suhu**:
     - `AMBIENT` *(Suhu ruang standar)*: Ambang aman Kemenkes **4 jam** (lencana *Warning* mulai **2 jam** sesuai anjuran ketat BPOM).
     - `AMBIENT_HOT_32C` *(Suhu lingkungan >32°C / tanpa pendingin)*: Ambang peringatan/kritis **1 jam** sesuai panduan ketat BPOM.
     - `THERMAL_HOT_HOLD` *(Wadah termal aktif / Bain Marie terjaga >60°C)*: Memperpanjang jendela distribusi sambil tetap mewajibkan verifikasi suhu saat serah terima di sekolah.
  3. **Gerbang Bank Sampel 2×24 Jam:** Operator wajib mencentang kesesuaian penyisihan sampel makanan matang di lemari pendingin (`<5°C` selama 48 jam) dan mengunggah **foto Bank Sampel berlabel batch** sebelum QR diaktifkan.
  4. Setiap *delivery* ke masing-masing sekolah mendapat kode QR unik (`/scan/:delivery_token`) dan sidik jari SHA-256 awal.
- **Kriteria Penerimaan (*Acceptance Criteria*):**
  - Form gagal disubmit jika foto menu acuan, jam selesai masak, atau bukti Bank Sampel 2×24 jam belum terisi.
  - Setelah terbit, sistem menghasilkan kartu QR siap cetak/unduh dan langsung menjalankan *live HACCP countdown timer*.

### F3 — *15-Second School Pre-Check Scanner* (Mobile-First) `(Prioritas: P0)`

- **User Story:** Sebagai PIC Sekolah / Guru UKS, saya ingin memindai QR di wadah kiriman dan menyelesaikan pemeriksaan cepat dalam ≤15 detik sebelum ompreng dibagikan ke siswa.
- **Aturan Bisnis (*Business Rules*):**
  1. Pemindaian QR bekerja langsung via kamera browser (WebRTC / `getUserMedia`) dengan opsi *fallback* ketik/pilih kode batch manual bila kamera tidak tersedia.
  2. Setelah QR dipindai, layar langsung menampilkan: (a) Status *SLHS* dapur, (b) **HACCP Golden-Hour Timer** berhitung real-time (Hijau `0–2j`, Kuning `2–4j`, Merah `>4j / Expired`), (c) Foto menu acuan + pagu bahan baku resmi dari dapur.
  3. Form pemeriksaan 3 ketukan cepat (*touch-friendly*):
     - **Kondisi Suhu & Segel Wadah:** `Layak (Hangat/Tersegel)` / `Dingin/Segel Rusak`.
     - **Uji Sensorik (Aroma, Warna, Tekstur):** `Normal` / `Mencurigakan (Aroma Berubah)` / `Kritis (Bau Asam/Basi/Berlendir/Benda Asing)`.
     - **Kelengkapan Komponen Porsi:** Centang 5 komponen gizi sesuai menu acuan.
  4. **Unggah Foto Porsi Riil:** PIC mengambil/mengunggah foto 1 ompreng sampel yang diterima sekolah. Sistem membaca metadata EXIF (waktu & lokasi GPS jika tersedia pada file asli) untuk penanda keaslian, disertai peringatan UI eksplisit agar **hanya memotret ompreng tanpa wajah siswa**.
  5. Keputusan akhir sekolah: **`TERIMA & BAGIKAN`** atau **`TAHAN / LAPOR ANOMALI`** (`MINOR` atau `CRITICAL`).
- **Kriteria Penerimaan (*Acceptance Criteria*):**
  - Alur lengkap mulai dari halaman terbuka hingga kirim hasil *pre-check* dapat diselesaikan dalam ≤4 interaksi tap pada viewport ponsel (375px) dalam ≤15 detik (di luar waktu pengambilan foto).

### F4 — *Cross-School Preventive Kill-Switch Engine* `(Prioritas: P0)`

- **User Story:** Sebagai PIC Sekolah penerima kiriman maupun pengawas wilayah, saya ingin sistem menghentikan distribusi di semua sekolah mitra secara otomatis begitu bahaya terdeteksi di satu atau dua titik, sebelum siswa telanjur makan.
- **Aturan Bisnis (*Business Rules*):**
  1. **Aturan 1 — *Time Auto-Hold*:** Ketika selisih waktu sekarang terhadap `cooking_finished_at` melampaui ambang aman metode penyimpanan (`>4 jam` untuk `AMBIENT`, `>1 jam` untuk `AMBIENT_HOT_32C`) dan *delivery* belum berstatus `CLEARED_SERVED`, sistem otomatis mengubah status ke `AUTO_HOLD_EXPIRED` dan mengunci tombol `TERIMA & BAGIKAN`.
  2. **Aturan 2 — *Multi-School Consensus & Single-Critical Kill-Switch*:**
     - **Pemicu Konsensus:** Jika **≥2 sekolah berbeda** pada `batch_id` yang sama melaporkan status `ANOMALI` (baik `MINOR` maupun `CRITICAL`), ATAU
     - **Pemicu Kritis Tunggal:** Jika **1 sekolah** melaporkan `ANOMALI_CRITICAL` (bau busuk/berlendir/benda asing) yang **disertai unggahan foto bukti**,
     - Maka mesin menaikkan status induk *batch* menjadi `RECALLED_KILLSWITCH` dan membuat entri `recall_events`.
  3. **Propagasi Siaran *Real-Time* (<2 detik):** Seluruh sekolah lain yang terhubung ke `batch_id` tersebut (bahkan yang belum memindai QR), operator SPPG terkait, dan *Command Center* regulator langsung menerima *push alert* (WebSocket/SSE): layar berubah ke **Red-Alert Kill-Switch Overlay** dengan instruksi tegas *"STOP DISTRIBUSI — BATCH DITARIK PREVENTIF"*, menampilkan alasan pemicu, dan tombol **"Konfirmasi Wadah Telah Diamankan"** agar sekolah mengunci distribusi.
  4. **Visual *Blast-Radius Graph*:** Grafik interaktif memperlihatkan topologi `1 Dapur SPPG → N Sekolah` beserta status *node* per sekolah secara *real-time* (Hijau: aman dibagikan, Kuning: dalam pengiriman, Abu-abu/Biru: belum dicek, Merah berdenyut: pemicu anomali / terblokir *Kill-Switch*).
- **Kriteria Penerimaan (*Acceptance Criteria*):**
  - Dalam pengujian dua jendela browser aktif (Sekolah A, Sekolah B, Sekolah C, dan Command Center), saat Sekolah A & B mengirim anomali (atau 1 sekolah mengirim `CRITICAL` dengan foto), layar Sekolah C berubah ke mode peringatan darurat `RECALLED_KILLSWITCH` dalam **<2 detik** tanpa *refresh* manual.

### F5 — *Public Portion-vs-Budget Transparency Board & Civic Map* `(Prioritas: P0)`

- **User Story:** Sebagai orang tua siswa atau warga, saya ingin melihat apakah dapur penyedia di kecamatan saya ber-SLHS aktif, apakah makanannya tepat waktu, dan apakah wujud porsi di ompreng sepadan dengan anggaran bahan baku Rp8.000/Rp10.000 tanpa harus mendaftar akun.
- **Aturan Bisnis (*Business Rules*):**
  1. **Peta Interaktif SPPG:** Menampilkan sebaran dapur SPPG & sekolah binaan (*seed dataset* realistis wilayah **Kota & Kabupaten Semarang** sebagai konteks tuan rumah Politeknik Negeri Semarang) dengan filter status SLHS, skor ketepatan waktu HACCP, dan riwayat *recall*.
  2. **Komparator Visual Porsi vs Pagu Anggaran:** Memajang foto **Menu Acuan Dapur SPPG** + rincian resmi pagu (`Bahan Baku Rp8.000 / Rp10.000 + Operasional Maks Rp3.000 + Insentif Rp2.000`) **berdampingan langsung** dengan **Foto Porsi Riil dari Sekolah** (*side-by-side / split-slider*) dan hasil checklist 5 komponen gizi.
  3. **Skor Kinerja Terbuka (*Scorecard*):** Menghitung rasio pengiriman tepat waktu (<2 jam vs <4 jam), kepatuhan Bank Sampel, dan persentase kecocokan komponen porsi.
  4. **Pelaporan Warga Anonim (*Zero-PII*):** Orang tua dapat mengirim indikasi deviasi porsi atau keluhan ringan dengan memilih nama sekolah + unggah foto/catatan tanpa mengisi nama, email, atau nomor HP (server juga tidak mencatat IP/identitas pribadi pada tabel publik).
  5. **Hak Jawab Terbuka SPPG:** Setiap laporan publik atau anomali menyediakan kolom **Klarifikasi Resmi SPPG** bertanda-waktu agar dapur dapat mengunggah penjelasan (mis. kendala lalu lintas, penggantian menu setara gizi) secara berimbang.
- **Kriteria Penerimaan (*Acceptance Criteria*):**
  - Pengunjung tanpa login dapat memfilter peta, membuka minimal 1 profil dapur SPPG lengkap dengan perbandingan visual foto acuan vs foto porsi sekolah, melihat pagu Rp13.000/Rp15.000, serta mengirim laporan anonim tanpa PII.

### F6 — *Tamper-Evident Audit Trail (SHA-256) & Incident Dossier Exporter* `(Prioritas: P1)`

- **User Story:** Sebagai pengawas Dinkes/BPOM/Ombudsman atau juri teknis, saya ingin memverifikasi bahwa kronologi waktu masak, hasil *pre-check* sekolah, dan pemicu *Kill-Switch* tidak dapat dimanipulasi mundur (*backdated*), serta mengunduh laporan resmi dalam 1 klik.
- **Aturan Bisnis (*Business Rules*):**
  1. Setiap peristiwa kritis (`SLHS_UPDATED`, `BATCH_SEALED`, `PRECHECK_SUBMITTED`, `KILLSWITCH_TRIGGERED`, `AUTO_HOLD_EXPIRED`, `SPPG_CLARIFIED`) disimpan dalam `audit_logs` dengan menghitung `sha256_hash = SHA256(prev_hash + event_type + entity_id + canonical_payload + timestamp)` menggunakan **Web Crypto API / Node Crypto**.
  2. Tersedia **Verifier Integritas Rantai Log** yang memeriksa apakah seluruh rantai hash valid (*Verified Chain*) atau ada baris yang dimodifikasi.
  3. Pengawas dapat mengekspor **Incident & Audit Dossier (PDF)** 1–2 halaman berisi profil SPPG, status SLHS, garis waktu HACCP, foto bukti porsi, daftar sekolah terdampak, status pengamanan Bank Sampel 2×24 jam, klarifikasi SPPG, dan hash verifikasi akhir.
- **Kriteria Penerimaan (*Acceptance Criteria*):**
  - Verifier menunjukkan indikator hijau (*Chain Integrity Valid*) untuk seluruh *event* uji coba, dan tombol ekspor menghasilkan dokumen PDF yang rapi, lengkap dengan foto dan *hash checksum*.

### F7 — *Interactive Judge Sandbox / Live Simulation Control* `(Prioritas: P0 — Khusus Pengujian Juri)`

- **User Story:** Sebagai dewan juri Techcomfest 2027 yang hanya punya waktu beberapa menit untuk menguji tautan web publik, saya ingin menyimulasikan seluruh skenario kritis (*timer* kedaluwarsa, *Kill-Switch* multi-sekolah, dan penguncian SLHS) secara instan tanpa harus menunggu 4 jam atau menyiapkan banyak akun.
- **Aturan Bisnis (*Business Rules*):**
  1. Dapat diakses melalui *toggle/drawer* khusus bertajuk **"Mode Simulasi Demo (Sandbox)"** yang ditandai jelas dengan *banner* pembeda dari data operasional biasa dan berjalan pada ruang data simulasi terisolasi (*resettable* kapan saja dengan 1 klik **"Reset Data Demo"**).
  2. Menyediakan 3 tombol skenario cepat:
     - **Simulasi 1 — *Fast-Forward HACCP Timer*:** Melompatkan usia batch ke `+2j 15m` (zona kuning BPOM) lalu `+4j 10m` (zona merah `AUTO_HOLD_EXPIRED`) untuk melihat penguncian otomatis.
     - **Simulasi 2 — *Trigger Cross-School Kill-Switch*:** Membuka tampilan multi-sekolah dan memicu 2 sekolah melaporkan anomali (atau 1 anomali kritis) sehingga juri langsung menyaksikan *Blast-Radius Graph* dan banner *STOP DISTRIBUSI* menyala *real-time*.
     - **Simulasi 3 — *Toggle Binary SLHS Suspension*:** Menangguhkan SLHS sebuah dapur SPPG dan mengarahkan ke form pembuatan batch untuk membuktikan gerbang blokir berfungsi penuh.
- **Kriteria Penerimaan (*Acceptance Criteria*):**
  - Juri dapat menjalankan ke-3 simulasi dan me-reset kondisi awal dalam total waktu <60 detik tanpa menemukan *error* atau *broken state*.

---

## 7. Model Data Konseptual

### 7.1 Diagram Relasi Entitas (*Entity-Relationship Diagram*)

```mermaid
erDiagram
    SPPG_KITCHENS ||--o{ FOOD_BATCHES : produces
    SPPG_KITCHENS ||--o{ SPPG_CLARIFICATIONS : submits
    FOOD_BATCHES ||--o{ BATCH_DELIVERIES : distributes_to
    SCHOOLS ||--o{ BATCH_DELIVERIES : receives
    BATCH_DELIVERIES ||--o| SCHOOL_PRECHECKS : verified_by
    FOOD_BATCHES ||--o{ RECALL_EVENTS : triggers
    BATCH_DELIVERIES ||--o{ PUBLIC_REPORTS : flagged_in
    FOOD_BATCHES ||--o{ AUDIT_LOGS : logged_in

    SPPG_KITCHENS {
        uuid id PK
        string kitchen_code
        string name
        string district
        float lat
        float lng
        string slhs_status
        string slhs_number
        date slhs_expires_at
        jsonb ikl_checklist
    }

    SCHOOLS {
        uuid id PK
        string npsn
        string name
        string education_tier
        string district
        float lat
        float lng
        string pic_pin_hash
    }

    FOOD_BATCHES {
        uuid id PK
        uuid sppg_id FK
        string batch_code
        string portion_tier
        integer budget_total_idr
        integer raw_food_budget_idr
        string menu_name
        jsonb nutrition_components
        string reference_photo_url
        string holding_method
        integer max_safe_minutes
        timestamp cooking_finished_at
        boolean sample_bank_stored
        string sample_bank_photo_url
        string status
        string initial_sha256
    }

    BATCH_DELIVERIES {
        uuid id PK
        uuid batch_id FK
        uuid school_id FK
        string qr_token UK
        integer portion_count
        string delivery_status
        timestamp dispatched_at
        timestamp secured_ack_at
    }

    SCHOOL_PRECHECKS {
        uuid id PK
        uuid delivery_id FK
        string temperature_container_ok
        string sensory_status
        jsonb components_checked
        string actual_photo_url
        jsonb photo_exif_meta
        string decision
        string notes
        timestamp checked_at
    }

    RECALL_EVENTS {
        uuid id PK
        uuid batch_id FK
        string trigger_type
        string trigger_reason
        integer affected_schools_count
        timestamp triggered_at
        timestamp resolved_at
    }

    PUBLIC_REPORTS {
        uuid id PK
        uuid delivery_id FK
        uuid sppg_id FK
        string category
        string description
        string photo_url
        string status
        timestamp created_at
    }

    SPPG_CLARIFICATIONS {
        uuid id PK
        uuid sppg_id FK
        uuid target_event_id
        string response_text
        string supporting_photo_url
        timestamp created_at
    }

    AUDIT_LOGS {
        uuid id PK
        string entity_type
        uuid entity_id
        string event_type
        jsonb payload
        string prev_hash
        string sha256_hash
        timestamp created_at
    }
```

### 7.2 Catatan Desain Skema Kunci
- **Isolasi Simulasi (`is_sandbox`):** Tabel operasional utama (`sppg_kitchens`, `food_batches`, `batch_deliveries`, `school_prechecks`, `recall_events`, `audit_logs`) menyertakan kolom boolean `is_sandbox` (default `false`) agar fitur **F7 Judge Sandbox** tidak pernah mencemari data produksi/terkurasi dan dapat di-reset bersih dalam satu transaksi.
- **Kepatuhan *Zero-PII* pada `public_reports`:** Tidak menyimpan kolom `reporter_name`, `email`, `phone`, `nik`, ataupun `ip_address`.

---

## 8. Spesifikasi Desain UI/UX (*Anti-Template & Strategi Best Visual Aesthetics*)

Mengingat **Desain UI/UX & Estetika Visual** berbobot **25%** sekaligus menentukan nominasi ***Best Visual Aesthetics*** — serta Rulebook secara keras melarang penggunaan *template* — antarmuka **Curvis** dibangun dari nol dengan sistem desain *bespoke*.

### 8.1 Arah Visual (*Design Direction*)
- **Perpaduan Dua Karakter:**
  1. ***High-Trust Civic Editorial*** pada halaman publik, peta transparansi, dan komparator porsi (latar hangat *paper off-white* `#FAF9F6` / `#F4F5F7`, kartu bertepi halus `1px` dengan kontras tajam, nuansa jurnalisme data sipil yang bersih dan berwibawa).
  2. ***Mission-Critical Operational Command*** pada antarmuka *Command Center* Pengawas, *HACCP Countdown*, dan layar *Kill-Switch* (hirarki angka yang sangat tegas, *live pulse indicator*, dan graf *Blast-Radius* dinamis).
- **Anti-Pattern yang Dihindari:** Tidak memakai gaya *template dashboard admin* generik, kartu gradien neon gelap tanpa alasan fungsional, atau formulir panjang bertumpuk.

### 8.2 Sistem Warna Semantik (*Semantic Color Tokens*)

| Token & Peran | Kode Acuan | Makna Operasional |
| :--- | :--- | :--- |
| **Safe Emerald** | `#0E7C5B` / latar `#ECFDF5` | SLHS `VALID`, *batch* dalam jendela aman `<2 jam`, rantai hash terverifikasi, porsi lengkap. |
| **Caution Amber** | `#D97706` / latar `#FFFBEB` | *Warning Window* (`2–4 jam` suhu ruang atau `<1 jam` suhu tinggi), deviasi komponen minor, perlu klarifikasi SPPG. |
| **Critical Crimson** | `#C81E1E` / latar `#FEF2F2` | **`RECALLED_KILLSWITCH`**, `AUTO_HOLD_EXPIRED`, `SLHS SUSPENDED`, anomali sensorik kritis — mendominasi layar saat darurat. |
| **Civic Deep Navy** | `#0F2942` | Warna jangkar tata kelola publik & navigasi utama (menjaga keterikatan halus dengan nuansa laut dalam tema utama Techcomfest). |
| **Editorial Paper & Ink** | `#F8FAFC` & `#111827` | Permukaan baca bersih berstandar aksesibilitas kontras tinggi (WCAG AA ≥4,5:1). |

### 8.3 Tipografi & Keterbacaan Data
- **Heading & UI Body:** *Plus Jakarta Sans* atau *Inter* (bersih, ramah bahasa Indonesia, keterbacaan prima di layar ponsel murah maupun proyektor final).
- **Angka Waktu, Pagu Rupiah, & Hash:** Wajib `JetBrains Mono` / `IBM Plex Mono` dengan **`font-variant-numeric: tabular-nums`** agar angka detik pada *HACCP Countdown* tidak bergeser saat berdetak dan selisih Rp8.000/Rp10.000 mudah dibandingkan seketika.

### 8.4 Pola Interaksi Unggulan & Responsivitas
- **Ponsel Guru/UKS (`360px–430px`):** *One-handed layout*; area tap keputusan minimal `48×48px`; *HACCP Countdown* terkunci (*sticky*) di bagian atas layar; pemindai QR terbuka dalam 1 ketukan tanpa menavigasi menu bertingkat.
- **Desktop Pengawas & Publik (`≥1024px`):** Tata letak *split-screen* sinkron antara **Peta Geospasial SPPG + Panel Inspeksi Komparator Porsi** serta **Canvas Graf *Blast-Radius Recall***.
- **Rencana Validasi UX Sebelum Final (27 Jan 2027):** Melakukan uji skenario tugas (*task completion*) dan pengukuran **SUS (*System Usability Scale*, target skor ≥80)** kepada minimal 5–8 responden (mahasiswa/guru/orang tua) untuk dijadikan bukti validasi empiris pada slide presentasi final di Polines.

---

## 9. Persyaratan Non-Fungsional (Performa, Keamanan Data, & Etika Hukum)

### 9.1 Performa & Keandalan Hosting (Mendukung Bobot 30%)
- **Kecepatan Muat:** Target skor **Lighthouse Performance ≥90** di *mobile* dan *desktop*; *First Contentful Paint (FCP)* **<1,5 detik**; ukuran gambar bukti porsi otomatis dikompresi di sisi browser (`Canvas` / WebP maks ~300 KB) sebelum diunggah agar cepat di koneksi seluler sekolah.
- **Latensi *Kill-Switch*:** Propagasi status `RECALLED_KILLSWITCH` dari server ke klien sekolah yang sedang terhubung **<2 detik** (via WebSocket / Supabase Realtime / Server-Sent Events) dengan *fallback polling* otomatis setiap 10 detik.
- **Ketahanan Sinyal Lemah di Sekolah:** Jika koneksi terputus sesaat saat guru mengisi *Pre-Check*, draf dan foto disimpan sementara di `IndexedDB` / `localStorage` dan disinkronkan ulang otomatis saat koneksi kembali.

### 9.2 Privasi, Keamanan Data, & Penggunaan AI (UU PDP No. 27/2022 & Rulebook G.6)
- **Zero-PII Warga:** Pengaduan publik sama sekali tidak mengumpulkan data pribadi penduduk.
- **Perlindungan Privasi Anak:** Antarmuka unggah foto di sekolah menampilkan panduan visual *"Fokus ke Ompreng — Hindari Wajah Siswa"* dan opsi alat buram (*blur brush*) cepat di browser sebelum foto terkirim jika ada wajah/identitas anak yang tidak sengaja masuk bingkai.
- **Keamanan API & RBAC:** Validasi otorisasi (khususnya penguncian `SLHS` dan penerbitan `Batch QR`) **wajib ditegakkan di sisi server**, bukan hanya disembunyikan di UI. Seluruh input pengguna disanitasi terhadap XSS/SQL injection dan tautan gambar tervalidasi tipe & ukurannya.
- **Akuntabilitas AI (Rulebook G.6):** Jika tim memutuskan menambah asisten AI opsional (mis. pembacaan cepat kelengkapan komponen porsi dari foto), keluaran AI **hanya bersifat rekomendasi (*advisory*)** yang wajib dikonfirmasi secara sadar oleh manusia (PIC Sekolah), serta dicatat transparan di dokumentasi repositori.

### 9.3 Kepatuhan Hukum & *Legal Framing* (Rulebook G.5)
- Aplikasi **dilarang** menampilkan klaim promosi merek komersial mana pun.
- **Anti-Pencemaran Nama Baik:** Sistem **tidak pernah** menuduh atau melabeli dapur SPPG sebagai *"Koruptor"*, *"Penipu"*, atau *"Makanan Beracun"* secara sepihak. Label sistem bersifat objektif dan prosedural:
  - *"Indikasi Anomali Sensorik — Distribusi Ditahan Sementara (Menunggu Pemeriksaan Sampel)"*
  - *"Deviasi Komponen / Porsi Terhadap Menu Acuan — Terbuka untuk Klarifikasi SPPG"*
  - Didukung fitur wajib **Hak Jawab Terbuka SPPG**.

### 9.4 Struktur Repositori (Rulebook G.7)
- Seluruh kode sumber (*frontend*, *backend*/API, skema database, skrip *seed*) wajib berada dalam **satu Monorepo GitHub** publik yang bersih dengan `README.md` berisi arsitektur sistem, panduan menjalankan lokal, serta catatan transparan penggunaan AI.

---

## 10. Metrik Keberhasilan & Skenario Video Demo (Bobot 20%)

### 10.1 Indikator Keberhasilan Produk (KPI)

| Metrik | Target Uji MVP (18 Des 2026) | Cara Pengukuran |
| :--- | :---: | :--- |
| **Waktu Penyelesaian *School Pre-Check*** | **≤15 detik** *(di luar ambil foto)* | Pengujian tugas terukur pada viewport ponsel |
| **Latensi Propagasi *Cross-School Kill-Switch*** | **<2 detik** antar klien aktif | Uji *split-screen* browser sebelum *deployment* |
| **Keberhasilan Penguncian *Binary SLHS Gate*** | **100%** terblokir saat non-valid | Uji integrasi API & *Judge Sandbox* |
| **Kegagalan Fatal (*Crash / 500 Error*) saat Demo** | **0 error** pada seluruh alur utama | *End-to-end smoke test* pada URL hosting publik |
| **Skor Usabilitas (SUS) Pra-Final** | **≥80** *(untuk target 27 Jan 2027)* | Kuesioner SUS pasca-penyisihan pada ≥5 responden |

### 10.2 Kerangka Storyboard Video Demo (Durasi Optimal: 3 Menit 30 Detik)

1. **0:00 – 0:40 | *Hook* Krisis Nyata (Data & Urgensi):**
   - Visual cepat fakta >50.000 kasus keracunan MBG (Sep 2026), jeda masak 6–11 jam melanggar batas aman 4 jam BPOM/Kemenkes, dan pagu bahan baku Rp8.000/Rp10.000 yang sulit diawasi orang tua. Tegaskan pergeseran paradigma: *dari lapor setelah sakit → tahan sebelum dimakan.*
2. **0:40 – 1:25 | Alur SPPG: Gerbang SLHS Biner & *Batch Passport*:**
   - Perlihatkan 1 dapur berstatus `SLHS SUSPENDED` **otomatis terkunci** dari pembuatan batch.
   - Beralih ke dapur `SLHS VALID` → isi menu porsi besar (Rp15.000 / bahan baku Rp10.000), waktu selesai masak, metode suhu ruang, centang + foto **Bank Sampel 2×24 jam** → terbit **Batch QR** dan *HACCP Golden-Hour Timer* mulai berjalan.
3. **1:25 – 2:30 | Momen Puncak (*Split-Screen Live*): *Pre-Check* & *Cross-School Kill-Switch*:**
   - Layar dibagi 3: *Ponsel Sekolah A*, *Ponsel Sekolah B*, dan *Layar Sekolah C + Command Center*.
   - Sekolah A memindai QR dalam <15 detik, mengunggah foto porsi, dan menandai *Anomali Aroma*.
   - Sekolah B ikut menandai *Anomali* (atau 1 sekolah menandai *Kritis*) → **Seketika itu juga (tanpa refresh)** layar Sekolah C meledak ke mode merah **STOP DISTRIBUSI — BATCH DITARIK PREVENTIF** dan *Blast-Radius Graph* di *Command Center* mengunci seluruh jaringan distribusi *batch* tersebut!
4. **2:30 – 3:15 | Transparansi Publik, Hak Jawab, & Audit SHA-256:**
   - Tampilkan Peta Transparansi Publik (wilayah Semarang), komparator visual **Foto Menu Acuan (Pagu Rp10.000) vs Foto Porsi Sekolah**, pengiriman laporan anonim *Zero-PII*, kolom **Hak Jawab SPPG**, dan 1-klik ekspor **Incident Dossier PDF** berantai hash SHA-256.
5. **3:15 – 3:35 | Penutup Dampak SDG 16 & Keunggulan Teknis:**
   - Rangkum kesiapan hosting live, arsitektur anti-template, kepatuhan UU PDP, dan kontribusi langsung terhadap tata kelola layanan publik yang transparan dan bebas keracunan.

---

## 11. Peta Jalan Eksekusi 19 Hari (29 Nov – 18 Des 2026) & Keputusan Terbuka

### 11.1 Rencana Sprint 19 Hari (Tim Maksimal 3 Orang)

| Fase & Rentang Tanggal | Fokus Deliverable | Pembagian Kerja Tipikal (3 Orang) |
| :--- | :--- | :--- |
| **Sprint 0: Fondasi & Desain** *(29 Nov – 1 Des)* | Finalisasi nama, *tech stack*, *Design System* kustom tanpa template, skema DB + *seed data* realistis Kota/Kab. Semarang, inisialisasi **Monorepo GitHub**. | **Lead/Fullstack:** Monorepo & skema DB · **UI/UX:** Token visual, wireframe 3 peran · **Data/QA:** Kurasi data SPPG, sekolah, & pagu BGN. |
| **Sprint 1: Core Engine & Multi-Aktor** *(2 – 8 Des)* | **F1** (*Binary SLHS Gate*), **F2** (*Batch Passport* + QR + Bank Sampel), **F3** (*Mobile Pre-Check Scanner*), dan **F4** (*Realtime Kill-Switch* + *Blast-Radius Graph*). | **Backend/Realtime:** State machine, API RBAC, pub/sub & timer · **Frontend:** QR scanner, *Pre-Check* 15 detik, *Command Center* · **UI/QA:** Komponen visual & alur responsif. |
| **Sprint 2: Transparansi, Audit, & Sandbox** *(9 – 13 Des)* | **F5** (*Public Civic Map* + Komparator Porsi vs Pagu + Hak Jawab + *Zero-PII* Report), **F6** (*Hash-Chained Audit Log* & Ekspor PDF), **F7** (*Judge Sandbox* 3 skenario). | Integrasi penuh *frontend–backend*, optimasi kompresi gambar sisi klien, kalibrasi graf & peta interaktif. |
| **Sprint 3: Polish, Hosting, & Pengumpulan** *(14 – 18 Des)* | Audit performa (Lighthouse ≥90), *deploy* publik final, *end-to-end smoke test* lintas perangkat, rekaman & editing **Video Demo**, serta unggah tautan Drive + GitHub + Web sebelum **18 Des pukul 23.59 WIB**. | Seluruh tim fokus *bug-bash*, pengujian juri *Judge Sandbox*, perekaman demo, dan verifikasi akhir izin akses semua tautan. |

### 11.2 Keputusan Terbuka (*Open Decisions*) Sebelum Masuk Tahap Teknis

Sebelum menyusun `implementation_plan.md` dan menulis kode pertama, tim Anda perlu mengunci **4 keputusan berikut** (nama produk telah dikunci sebagai **Curvis**):

1. **Integrasi Blockchain / *Smart Contract* (Ditangguhkan Sementara):**
   - Untuk saat ini implementasi *blockchain* / *smart contract* **ditangguhkan** dan **tidak** masuk dalam lingkup fitur inti (`F1–F7`), dengan mekanisme bawaan menggunakan ***Off-Chain SHA-256 Hash-Chain*** pada modul audit (`F6`). Tim masih mendiskusikan apakah akan tetap sepenuhnya *off-chain* atau menambahkan lapisan *invisible on-chain anchoring* opsional di kemudian hari.
2. **Pilihan *Tech Stack* Utama Tim:**
   - Opsi rekomendasi untuk kecepatan eksekusi + *realtime Kill-Switch*: **Next.js (App Router) + TypeScript + Tailwind CSS (custom tokens) + Supabase (PostgreSQL + Realtime + Storage)** dalam satu monorepo, atau apakah tim Anda lebih memilih pasangan lain (mis. *React/Vite + Express/Go/Laravel + PostgreSQL/Socket.io*)?
3. **Wilayah *Seed Dataset* Publik untuk Demo:**
   - Direkomendasikan menggunakan wilayah **Kota & Kabupaten Semarang** (data simulasi terkurasi berbasis daftar sekolah nyata/NPSN & kecamatan setempat, diberi penanda jelas sebagai data simulasi demonstrasi) agar sangat relevan dengan lokasi final di Politeknik Negeri Semarang.
4. **Penggunaan AI Opsional (Patuh Rulebook G.6):**
   - Apakah MVP penyisihan akan dibuat **100% deterministik** (paling cepat, nol biaya API, nol risiko *timeout* saat diakses juri), atau menambah 1 modul **AI Visual Portion Advisory** (membantu mengecek kelengkapan 5 komponen gizi dari foto ompreng sebelum konfirmasi manual guru)?
