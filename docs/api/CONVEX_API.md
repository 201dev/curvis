# Convex API Contracts - Curvis (`convex/`)

Seluruh mutasi non-publik wajib memanggil server-side guard (`convex/lib/guards.ts`) di baris pertama dan menulis `recordAuditEvent()` pada transaksi yang sama.

---

## 1. Error Codes Standar (`ConvexError`)

| Code | Makna |
| :--- | :--- |
| `AUTH_REQUIRED` / `SESSION_EXPIRED` | Sesi belum ada atau kedaluwarsa |
| `FORBIDDEN` | Peran tidak diizinkan untuk aksi ini |
| `SLHS_NOT_VALID` | Gerbang F1: SLHS dapur non-valid / kedaluwarsa (`slhsStatus !== 'VALID'`) |
| `INVALID_DISPATCH_TEMP` | Suhu keluar dapur <60°C untuk metode pangan panas |
| `SAMPLE_BANK_REQUIRED` | Bukti Bank Sampel 2×24 jam wajib sebelum segel batch |
| `FORBIDDEN_NOT_BATCH_RECIPIENT` | **SPS-3 Dispatch Lock:** sekolah bukan penerima sah batch ini |
| `DUPLICATE_PRECHECK` | Sekolah sudah mengirim laporan aktif untuk delivery ini |
| `DUAL_SIGNOFF_REQUIRED` | *Clinical Override* atau batch $N=1$ membutuhkan persetujuan 2 peran |
| `BATCH_HOLD_LOCKED` | Batch sudah `AUTO_HOLD_EXPIRED` / `PRECAUTIONARY_HOLD` - tidak dapat dibagikan |

---

## 2. Kontrak Modul Convex

### `convex/auth.ts` *(Sprint 1)*
- `mutation login({ email, password })` → membuat token sesi ter-hash SHA-256 di `sessions`.
- `mutation switchSandboxRole({ role, schoolId?, kitchenId? })` → login instan khusus lingkungan **F7 Judge Sandbox** (`isSandbox: true`) agar juri menguji semua peran dalam 5 detik.
- `query currentUser({ sessionToken })` → mengembalikan profil ringkas user aktif (tanpa hash password).

### `convex/kitchens.ts` *(F1 - Sprint 1)*
- `query listKitchens({ isSandbox, slhsStatus? })` → daftar entitas SPPG (zero nama individu).
- `mutation updateSlhsStatus({ sessionToken, kitchenId, slhsStatus, slhsNumber, slhsExpiresAt, reason })` → guard `requireRole(['regulator_auditor'])` → update status + `recordAuditEvent('SLHS_UPDATED')`.

### `convex/batches.ts` *(F2 - Sprint 1)*
- `mutation generateUploadUrl({ sessionToken })` → menghasilkan signed URL Convex File Storage.
- `mutation requestBatchNonce({ sessionToken, kitchenId })` → menerbitkan **4-Digit Session Nonce** berlaku 3 menit.
- `mutation createBatch({ sessionToken, kitchenId, portionTier, menuName, allergens, plannedComponents, holdingMethod, dispatchTempC, nonceUsed, referencePhotoId, referencePhotoSha256, sampleBankPhotoId, sampleBankPhotoSha256, deliveries: [{ schoolId, portionCount }] })`:
  1. `requireRole(['sppg_operator'])` + `requireValidSlhs(ctx, kitchenId)`.
  2. Validasi suhu awal (`dispatchTempC >= 60` untuk panas) & bukti Bank Sampel.
  3. Set `cookingFinishedAt = Date.now()` **di server** + hitung `expiresAt` lewat `computeBatchExpiryMs()` (`src/lib/haccp.ts`).
  4. Jadwalkan `ctx.scheduler.runAt(expiresAt, internal.killswitch.autoExpireBatch, { batchId })`.
  5. Buat baris `batchDeliveries` dengan `qrToken` unik + catat `recordAuditEvent('BATCH_SEALED')`.
- `query getBatchByQrToken({ qrToken })` - data paspor untuk layar scan sekolah & `/scan/:qrToken`.

### `convex/prechecks.ts` *(F3 & F4 - Sprint 1)*
- `mutation submitPrecheck({ sessionToken, mode, deliveryId?, kitchenId?, safetyChecks, pciBreakdown, decision, reportType, affectedCount?, actualPhotoId?, photoSha256?, sampleSecured, cosignedByRole?, legalAttested })`:
  1. `requireRole(['school_pic'])`; pada mode `PASSPORT`, wajib lolos `requireBatchRecipient(ctx, batchId, schoolId)` (**SPS-3 Lock**).
  2. Hitung `pciScore` lewat `computePci(args.pciBreakdown)` (`src/lib/pci.ts`); tolak `CLEARED_SERVED` bila batch sudah `EXPIRED`/`HOLD`. (Foto di klien wajib diproses `stripExifAndCompressPhoto()` dari `src/lib/imagePrivacy.ts` sebelum unggah.)
  3. Simpan `schoolPrechecks` (Zero-Child-PII) + update `batchDeliveries`.
  4. Bila `decision === 'ANOMALY'`, panggil evaluasi `evaluateHoldEscalation()` (`src/lib/quorum.ts`):
     - Belum kuorum → `LOCAL_HOLD` (internal) + `recordAuditEvent('LOCAL_HOLD_TRIGGERED')`.
     - Kuorum $Q(N)$ atau *Clinical Override* tercapai → **`PRECAUTIONARY_HOLD`**, kunci seluruh `batchDeliveries` lain ke `HOLD_LOCKED`, buat `recallEvents`, & catat `recordAuditEvent('PRECAUTIONARY_HOLD_TRIGGERED')`.
- `mutation confirmOmprengSecured({ sessionToken, deliveryId })` → PIC sekolah mengonfirmasi ompreng ditahan aman (`SECURED_ACK`).
- `query getSchoolActiveAlerts({ sessionToken, schoolId })` → langganan WebSocket real-time untuk *Full-Screen Hold Overlay*.

### `convex/killswitch.ts` *(F4 - Sprint 1-2)*
- `internalMutation autoExpireBatch({ batchId })` → dipanggil `ctx.scheduler`; jika masih ada delivery `IN_TRANSIT` setelah `expiresAt`, ubah batch ke `AUTO_HOLD_EXPIRED`, kunci delivery, & tulis `auditLogs`.
- `mutation escalateOfficialRecall({ sessionToken, batchId, reason })` → guard `requireRole(['regulator_auditor'])` → `OFFICIAL_RECALL_CLASS_I` (PerBPOM 22/2025).
- `mutation clearBatchWithNote({ sessionToken, batchId, clearanceNote })` → guard `requireRole(['regulator_auditor'])` → `RESOLVED_CLEARED`.

### `convex/transparency.ts` *(F5 - Sprint 2)*
- `query getPublicBoard({ isSandbox, district? })` → **Zero-Login, Zero-PII**: mengembalikan peta SPPG, *scorecard* ketepatan 4 jam & rata-rata PCI, perbandingan *Janji vs. Saji*, status publik netral, & **Hak Jawab SPPG**. *(Tidak pernah mengakses `users` atau `reporterIdentities`.)*
- `mutation submitPublicReport({ deliveryId, sppgId, category, noteEnum, photoId?, isSandbox })` → **Zero-PII** (tidak menyimpan nama/email/HP/IP; tidak pernah mengubah `foodBatches.status`).
- `mutation submitSppgClarification({ sessionToken, sppgId, targetBatchId, responseText, supportingPhotoId? })` → guard `requireRole(['sppg_operator'])` → simpan **Hak Jawab** + `recordAuditEvent('SPPG_CLARIFIED')`.

### `convex/auditTrail.ts` & `convex/sandbox.ts` *(F6 & F7 - Sprint 2)*
- `query verifyChain({ isSandbox })` → memverifikasi seluruh rantai `auditLogs` via `verifyAuditChain()` (`src/lib/hashChain.ts`).
- `query getIncidentDossier({ batchId })` → data lengkap Formulir 1 Permenkes 2/2013 + PCI + Hak Jawab + SHA-256 untuk cetak/PDF.
- `mutation resetSandbox()` → menghapus & menanam ulang seluruh baris `isSandbox === true` (6 SPPG Kota/Kab. Semarang, 18 sekolah, batch aktif 3 sekolah untuk simulasi Kill-Switch, & rantai SHA-256 valid dalam 1 transaksi).
- `mutation fastForwardBatchTimer({ batchId, targetMinutesElapsed })` → khusus `isSandbox === true` untuk simulasi +2j15m / +4j10m <5 detik.
