# Domain Model, State Machine & Convex Schema - Curvis

Dokumen ini mengunci bahasa domain baku, siklus status *batch*, dan skema database Convex untuk **Curvis**.

---

## 1. Ubiquitous Language (Istilah Wajib Konsisten di Kode & UI)

- **SPPG Kitchen (`sppgKitchens`):** Entitas dapur produksi MBG yang diidentifikasi hanya dengan `kitchenCode` (mis. `SPPG-SMG-01`) - **tanpa nama/foto individu**.
- **Binary SLHS Gate:** Validasi biner di server (`slhsStatus === 'VALID' && slhsExpiresAt > Date.now()`). Nilai lain (`EXPIRED`, `SUSPENDED`, `UNVERIFIED`) memblokir penerbitan batch.
- **Food Batch (`foodBatches`):** Satu kloter masak harian yang disegel dengan `cookingFinishedAt` milik server, `nonceUsed`, `dispatchTempC`, bukti `sampleBankPhotoId`, dan `scheduledExpiryJobId`.
- **Batch Delivery (`batchDeliveries`):** Alokasi kiriman dari 1 `foodBatch` ke 1 `school` penerima - berfungsi sebagai **SPS-3 Dispatch Lock** sekaligus pembawa `qrToken` unik.
- **School Pre-Check (`schoolPrechecks`):** Pemeriksaan 15 detik oleh PIC Sekolah/UKS dalam mode `PASSPORT` (via QR) atau `UNILATERAL` (Mode Cek Mandiri bila SPPG belum tergabung), menghasilkan 6 hasil cek keamanan + skor **PCI (0-100%)**.
- **Graduated Recall Event (`recallEvents`):** Catatan eskalasi berjenjang selaras **PerBPOM No. 22/2025** (`LOCAL_HOLD` → `PRECAUTIONARY_HOLD` → `OFFICIAL_RECALL_CLASS_I` / `RESOLVED_CLEARED`).
- **Audit Log (`auditLogs`):** Buku besar *append-only* berantai SHA-256 (`prevHash` → `sha256Hash`) yang ditulis di transaksi yang sama pada setiap perubahan status.

---

## 2. Batch Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> SEALED_SAFE: Server segel batch (SLHS VALID, temp>=60C, Bank Sampel)
    SEALED_SAFE --> WARNING_WINDOW: Usia >2j (AMBIENT) atau >1j (AMBIENT_HOT_32C)
    SEALED_SAFE --> LOCAL_HOLD: 1 sekolah lapor anomali (internal silent prompt)
    WARNING_WINDOW --> LOCAL_HOLD: 1 sekolah lapor anomali (internal silent prompt)
    LOCAL_HOLD --> CLEARED_SERVED: Verifikasi ulang aman sebelum batas waktu
    SEALED_SAFE --> CLEARED_SERVED: Seluruh sekolah PASS sebelum batas waktu
    WARNING_WINDOW --> CLEARED_SERVED: Seluruh sekolah PASS sebelum batas waktu
    SEALED_SAFE --> AUTO_HOLD_EXPIRED: Convex Scheduler > batas aman (4j / 1j)
    WARNING_WINDOW --> AUTO_HOLD_EXPIRED: Convex Scheduler > batas aman
    LOCAL_HOLD --> PRECAUTIONARY_HOLD: Kuorum Q(N) ATAU Clinical Override >=2 siswa (dual sign-off)
    SEALED_SAFE --> PRECAUTIONARY_HOLD: Kuorum Q(N) ATAU Clinical Override >=2 siswa (dual sign-off)
    WARNING_WINDOW --> PRECAUTIONARY_HOLD: Kuorum Q(N) ATAU Clinical Override >=2 siswa (dual sign-off)
    PRECAUTIONARY_HOLD --> OFFICIAL_RECALL_CLASS_I: Keputusan resmi Regulator (Dinkes/BPOM/BGN)
    PRECAUTIONARY_HOLD --> RESOLVED_CLEARED: Hasil cek sampel aman + Hak Jawab
    AUTO_HOLD_EXPIRED --> OFFICIAL_RECALL_CLASS_I: Eskalasi KLB / audit
    AUTO_HOLD_EXPIRED --> RESOLVED_CLEARED: Berita acara penggantian selesai
```

### Aturan Visibilitas Status (Anti-Kepanikan Publik - Putusan MK 115/2024)
| Status Internal | Tampilan Jaringan Operasional (Sekolah/SPPG/Pengawas) | Tampilan Papan Publik |
| :--- | :--- | :--- |
| `LOCAL_HOLD` | Sekolah pelapor menahan lokal; sekolah serumpun terima *Silent Priority-Inspect Prompt* | Tetap `DALAM PEMANTAUAN` (nol alarm publik) |
| `PRECAUTIONARY_HOLD` | **Full-Screen Red Overlay:** *"PENUNDAAN DISTRIBUSI SEMENTARA (HOLD & INSPECT)"* + chime + getar | Netral: *"Penundaan Sementara - Menunggu Verifikasi Sampel"* |
| `AUTO_HOLD_EXPIRED` | **Full-Screen Red Overlay:** *"MELEWATI BATAS WAKTU AMAN HACCP - TAHAN DISTRIBUSI"* | Netral: *"Melewati Batas Waktu Konsumsi 4 Jam (SE BGN 16/2026)"* |
| `OFFICIAL_RECALL_CLASS_I` | Penarikan Resmi Kelas I (PerBPOM 22/2025) | Advisory Penarikan Resmi Terverifikasi Regulator |
| `RESOLVED_CLEARED` | Selesai + Berita Acara | Selesai + **Hak Jawab & Hasil Klarifikasi** sejajar |

---

## 3. Ringkasan 13 Tabel Convex (`convex/schema.ts`)

1. **`users`** - Akun peran operasional (`sppg_operator`, `school_pic`, `regulator_auditor`) terikat ke `kitchenId` atau `schoolId`.
2. **`sessions`** - Token sesi ter-hash SHA-256 (`by_token_hash`), TTL 30 hari, mendukung *Instant Sandbox Switch*.
3. **`reporterIdentities`** *(Isolated - INTERNAL ONLY)* - Memetakan akun pelapor sekolah ke `npsn`, `roleLabel`, `reliabilityScore`, dan flag `requiresCosign`. **Tidak pernah di-join pada query publik atau SPPG.**
4. **`sppgKitchens`** - Profil entitas SPPG (`kitchenCode`, koordinat Semarang, `slhsStatus`, `slhsNumber`, `slhsExpiresAt`, `iklChecklist`, `isSandbox`).
5. **`schools`** - Profil sekolah penerima (`npsn`, `name`, `educationTier`: `SMALL_13K` | `LARGE_15K`, koordinat, `assignedKitchenId`, `isSandbox`).
6. **`batchNonces`** - Penyimpan 4-digit *session nonce* berlaku 3 menit (`by_kitchen_nonce`) untuk verifikasi segel batch live.
7. **`foodBatches`** - *Batch Passport* (`batchCode`, `kitchenId`, `portionTier`, `budgetTotalIdr`, `rawFoodBudgetIdr`, `menuName`, `allergens`, `plannedComponents`, `holdingMethod`, `maxSafeMinutes`, `cookingFinishedAt`, `expiresAt`, `nonceUsed`, `dispatchTempC`, `sampleBankStored`, `sampleBankPhotoId`, `referencePhotoId`, `status`, `anomalySchoolCount`, `recipientCount`, `scheduledExpiryJobId`, `initialSha256`, `isSandbox`).
8. **`batchDeliveries`** - Relasi **SPS-3 Dispatch Lock** (`batchId`, `schoolId`, `serviceDate`, `qrToken`, `portionCount`, `deliveryStatus`, `dispatchedAt`, `securedAckAt`, `isSandbox`).
9. **`schoolPrechecks`** - Hasil *15-Second Pre-Check* (`deliveryId`, `batchId`, `schoolId`, `mode`: `PASSPORT` | `UNILATERAL`, `safetyChecks`, `pciBreakdown` [persis `PciInput` di `src/lib/pci.ts`], `pciScore`, `decision`, `reportType`: `ORGANOLEPTIC` | `SYMPTOMATIC`, `affectedCount` *[Zero-Child-PII]*, `actualPhotoId`, `photoSha256`, `sampleSecured`, `cosignedByRole`, `legalAttestedAt`, `checkedAt`, `isSandbox`).
10. **`recallEvents`** - Catatan *Graduated Hold* & *Official Recall* (`batchId`, `stage`, `triggerType`, `triggerReason`, `affectedSchoolsCount`, `triggeredAt`, `resolvedAt`, `clearanceNote`, `isSandbox`).
11. **`publicReports`** - Laporan warga *Zero-PII* (tanpa kolom nama, email, HP, NIK, atau IP).
12. **`sppgClarifications`** - Kanal **Hak Jawab Terbuka SPPG** bertanda-waktu.
13. **`auditLogs`** - Rantai audit *append-only* SHA-256 (`prevHash` → `sha256Hash`).
