# Security & 2026 Indonesian Legal Shield - Curvis

Dokumen ini menjadi pegangan teknis sekaligus referensi Q&A hukum/keamanan untuk **Rulebook G.5 (Hukum RI)**, **Rulebook G.6 (Keamanan Data)**, dan **Sub-Tema 1 (SDG 16)**.

---

## 1. Perisai Hukum Pencemaran Nama Baik & Pelaporan Kepentingan Umum (2026)

| Regulasi / Putusan | Ketentuan Kunci | Implementasi Wajib di Curvis |
| :--- | :--- | :--- |
| **KUHP Baru (UU No. 1/2023)** *(berlaku 2 Jan 2026)* - **Pasal 433(3) & 434** | Pasal 433(3): **tidak dipidana jika dilakukan untuk kepentingan umum**. Pasal 434 (Fitnah): efek jera terhadap penyabotase yang sengaja melapor palsu. | Framing seluruh fitur untuk keselamatan siswa & akuntabilitas publik + catatan *legal attestation* sebelum submit anomali. |
| **Putusan MK No. 105/PUU-XXII/2024** *(29 April 2025)* | Delik pencemaran nama baik Pasal 27A UU ITE **HANYA berlaku untuk individu manusia (*natuurlijke persoon*)** - instansi pemerintah dan badan usaha/yayasan SPPG tidak memiliki *legal standing* mengadu pidana pencemaran. | **Zero-Individual-Naming:** Schema dan UI **tidak pernah** menyimpan/menampilkan nama atau foto pemilik, koki, maupun pengemudi SPPG - hanya kode entitas (`SPPG-SMG-01`). |
| **Putusan MK No. 115/PUU-XXII/2024** | Mempersempit Pasal 28(3) UU ITE (berita bohong) pada dampak **kerusuhan fisik**. | **Private Operational Hold First:** Siaran merah *Hold & Inspect* hanya dikirim ke jaringan operasional (sekolah penerima batch + SPPG + Dinkes/BGN); papan publik menampilkan status netral *"Penundaan Sementara - Menunggu Verifikasi Sampel"*. |
| **Permenkes No. 2 Tahun 2013** *(Pasal 3-4)* | Mewajibkan siapa pun (termasuk Guru UKS) melaporkan **"Dugaan Keracunan Pangan"** (≥2 orang bergejala) ke Puskesmas dalam **1×24 jam** (**Formulir 1**) & mengamankan sampel pangan. | *Clinical Override* pada ≥2 siswa bergejala + *dual sign-off* + ekspor otomatis format Formulir 1 + checklist wajib amankan 1 ompreng Bank Sampel. |
| **PerBPOM No. 22 Tahun 2025** | Klasifikasi Penarikan Pangan Kelas I (bahaya serius, pengumuman <1×24j), Kelas II (kehati-hatian), & Kelas III (administratif internal). | Mesin status berjenjang: `LOCAL_HOLD` (Kelas III internal) → `PRECAUTIONARY_HOLD` (Kelas II operasional) → `OFFICIAL_RECALL_CLASS_I` (hanya otoritas Dinkes/BPOM/BGN). |
| **Keseimbangan Perdata (Pasal 1365 KUHPerdata / PMH)** | Badan usaha tetap dapat menempuh jalur perdata bila dirugikan oleh tuduhan tanpa dasar. | Checklist organoleptik terstruktur tanpa kolom fitnah bebas + **Hak Jawab SPPG** sejajar + status klarifikasi (`RESOLVED_CLEARED`). |

---

## 2. Kepatuhan UU PDP (UU No. 27 Tahun 2022) & Ringkasan DPIA (Pasal 34)

- **Pasal 4 ayat (2) huruf a & huruf e + Pasal 25:** *Data kesehatan* (huruf a) dan *data anak* (huruf e) merupakan **Data Pribadi Spesifik** yang mensyaratkan persetujuan orang tua/wali bila diproses.
- **Strategi *Zero-Child-PII*:** Curvis **sama sekali tidak mengumpulkan** nama siswa, NISN, NIK, tanggal lahir, nomor kelas, atau foto wajah siswa. Laporan gejala hanya menyimpan jumlah agregat (`affectedCount`) dan foto ompreng. Rekam medis individu tetap berada di Puskesmas.
- **Zero-PII Laporan Warga:** Tabel `publicReports` tidak memiliki kolom nama, email, telepon, NIK, maupun IP pelapor.
- **Penghapusan 100% Metadata EXIF di Browser (`src/lib/imagePrivacy.ts`):** Sebelum memanggil Convex `generateUploadUrl`, seluruh foto melewati `<canvas>` re-encode (`image/webp`, kualitas `0.82`, maks sisi `1280px`, <300 KB) sehingga 100% GPS/model kamera/EXIF hilang total, lalu dihitung `SHA-256` untuk bukti integritas.
- **Notifikasi Pelanggaran Data (Pasal 46):** Kebijakan operasional 3×24 jam didokumentasikan untuk transisi fase pilot pasca-kompetisi.

---

## 3. 4 Lapis Pertahanan Anti-Sabotase

1. **Authenticated Institutional Role (`guards.ts`):** Hanya `school_pic` terverifikasi ber-NPSN yang dapat mengakses mutasi `prechecks`.
2. **SPS-3 Dispatch Lock (`requireBatchRecipient`):** Server menolak mutasi (`FORBIDDEN_NOT_BATCH_RECIPIENT`) bila `schoolId` tidak terdaftar pada `batchDeliveries` untuk `batchId` tersebut.
3. **1 Laporan Aktif per `(schoolId, batchId)` + Kuorum $Q(N)$:** Satu akun yang disusupi hanya menghasilkan `LOCAL_HOLD` internal - tidak dapat menghentikan seluruh jaringan SPPG.
4. **Tamper-Evident Append-Only `auditLogs`:** Setiap aksi diikat ke rantai SHA-256 (`prevHash → sha256Hash`) tanpa mutasi `patch`/`delete`.
