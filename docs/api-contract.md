# API Contract, Tech Stack & Monorepo Agreement - Curvis

Dokumen kesepakatan resmi **Issue #2 (`[S1-E1]`)** sebagai kontrak kerja paralel tim (`@catursetyo`, `@umarhyl`, `@ZackAreNot`) untuk seluruh Sprint 1 & Sprint 2 **TECHCOMFEST 2027**.

---

## 1. Finalisasi 4 Keputusan Terbuka PRD

| # | Keputusan | Pilihan Final Terkunci | Alasan Ringkas |
| :--- | :--- | :--- | :--- |
| 1 | **Tech Stack Utama** | **Bun + React 19 + Vite 6 + TypeScript 5.8 + Tailwind CSS v4 + Radix UI + PWA + Convex** (deploy atomik Vercel via `vercel.json`) | Satu monorepo TypeScript end-to-end dengan *reactive WebSocket* native (<2 detik untuk *Cross-School Hold*), `ctx.scheduler` deterministik untuk auto-hold 4 jam, dan transaksi ACID lintas tabel untuk `auditLogs`. |
| 2 | **Modul Audit Trail** | **Off-Chain SHA-256 Hash-Chain** (`@noble/hashes/sha2.js`) di tabel `auditLogs` *append-only* | Tanpa blockchain/gas fee di MVP penyisihan; integritas tetap *tamper-evident* karena setiap mutasi menulis `prevHash -> sha256Hash` dalam transaksi Convex yang sama. |
| 3 | **Cakupan Dataset Simulasi** | **Kota & Kabupaten Semarang** (6 SPPG, 18 sekolah lintas **Tembalang, Banyumanik, Pedurungan, Semarang Tengah, Gunungpati, Ungaran**) | Selaras lokasi final Polines (Tembalang) sekaligus mencakup variasi wilayah urban & kabupaten, 3 status SLHS (`VALID`, `SUSPENDED`, `EXPIRED`), dan penanda eksplisit *Data Simulasi Demonstrasi*. |
| 4 | **Logika Inti vs. AI Visual** | **100% Deterministik di MVP** (tanpa ketergantungan API LLM eksternal & tanpa label AI di UI) | Menjamin *zero hallucination*, kepatuhan penuh Rulebook G.6, latensi rendah, tampilan website publik yang bersih, dan seluruh aturan HACCP/Kuorum/PCI/SHA-256 teruji unit di `src/lib/`. |
| 5 | **Presentasi UI & Alur Demo** | **Website Produksi Natural (Tanpa UI Sandbox / `/evaluasi`)** | Demo dan penjurian berjalan natural langsung di atas dataset seed `convex/seed.ts` tanpa banner mode uji, kode fitur internal, atau prefix error mentah. |

---

## 2. Struktur Monorepo & Aturan Branch / PR

```text
curvis/
├── convex/                  # Backend Convex: schema, guards, transactional mutations/queries, seed & sandbox
│   ├── _generated/          # Codegen resmi `bunx convex dev` (jangan diedit manual)
│   ├── lib/                 # audit.ts (SHA-256 chain), guards.ts (RBAC/SLHS/SPS-3), tokens.ts, seedData.ts
│   ├── schema.ts            # 13 tabel operasional + isolasi `isSandbox`
│   ├── seed.ts              # Seed idempoten produksi & bootstrap penuh
│   ├── sandbox.ts           # Reset & simulasi terisolasi Judge Sandbox (`isSandbox: true`)
│   └── *.test.ts            # Integration test `convex-test` (`bun run test:convex`)
├── docs/                    # Dokumentasi arsitektur, domain, kontrak API, hukum 2026, & sprint plan
├── public/                  # Aset PWA (`manifest.webmanifest`, `sw.js`, icons) & aset demo bebas lisensi (`demo/`)
├── src/
│   ├── app/                 # Providers & routing shell
│   ├── lib/                 # Pure domain rules TANPA import Convex (haccp, quorum, pci, hashChain, imagePrivacy)
│   └── ...                  # Komponen UI & halaman per peran
└── tests/                   # Unit test pure domain logic (`bun test`)
```

### Aturan Branch & PR
1. Alur branch: `main` <- `dev` <- `feat/<scope>` (contoh: `feat/s1-seed-semarang`, `feat/s1-kitchen-portal`, `feat/s1-school-pwa`).
2. **Schema Lock:** hanya 1 PR yang mengubah `convex/schema.ts` dalam satu waktu; merge ke `dev` terlebih dahulu sebelum branch lain menambahkan mutasi/UI yang bergantung padanya.
3. **Quality Gates sebelum PR merge:** `bun run lint`, `bun test`, `bun run test:convex`, dan `bun run build` wajib lulus tanpa error.
4. **Zero Hardcoded Mock di UI:** seluruh fitur Sprint 1 & Sprint 2 membaca/menulis data Convex nyata (produksi `isSandbox: false` atau sandbox `isSandbox: true`).

---

## 3. Kontrak API Convex & Payload Event Realtime

Karena Curvis memakai **Convex**, seluruh endpoint beroperasi melalui typed RPC (`query` / `mutation` / `internalMutation`) dan langganan **WebSocket reaktif otomatis (`useQuery`)** tanpa perlu REST polling atau broker pub/sub terpisah. Spesifikasi lengkap seluruh argumen dan *error code* tersedia di [`docs/api/CONVEX_API.md`](api/CONVEX_API.md).

### Ringkasan Modul Operasi

| Modul | Fungsi | Tipe | Akses / Guard | Audit Event |
| :--- | :--- | :--- | :--- | :--- |
| `seed` | `seedProduction`, `seedAll` | `internalMutation` | CLI / server internal only | `SLHS_UPDATED`, `BATCH_SEALED`, `PRECHECK_SUBMITTED`, `PRECAUTIONARY_HOLD_TRIGGERED`, `BATCH_CLEARED`, `SPPG_CLARIFIED` |
| `sandbox` | `resetSandbox` | `mutation` | Public (strictly scoped `isSandbox === true`) | Rantai audit sandbox baru dari `GENESIS_PREV_HASH` |
| `auth` | `login`, `switchSandboxRole`, `currentUser` | `mutation` / `query` | Session SHA-256 token | — |
| `kitchens` | `listKitchens`, `updateSlhsStatus` | `query` / `mutation` | Public / `regulator_auditor` | `SLHS_UPDATED` |
| `batches` | `generateUploadUrl`, `requestBatchNonce`, `createBatch`, `getBatchByQrToken` | `mutation` / `query` | `sppg_operator` + `requireValidSlhs` / Public QR | `BATCH_SEALED` |
| `prechecks` | `submitPrecheck`, `confirmOmprengSecured`, `getSchoolActiveAlerts` | `mutation` / `query` | `school_pic` + `requireBatchRecipient` (SPS-3) | `PRECHECK_SUBMITTED`, `LOCAL_HOLD_TRIGGERED`, `PRECAUTIONARY_HOLD_TRIGGERED`, `OMPRENG_SECURED_ACK` |
| `killswitch` | `autoExpireBatch`, `escalateOfficialRecall`, `clearBatchWithNote` | `internalMutation` / `mutation` | `ctx.scheduler` / `regulator_auditor` | `AUTO_HOLD_EXPIRED`, `OFFICIAL_RECALL_ISSUED`, `BATCH_CLEARED` |
| `transparency` | `getPublicBoard`, `submitPublicReport`, `submitSppgClarification` | `query` / `mutation` | Zero-Login Zero-PII / `sppg_operator` | `SPPG_CLARIFIED` |
| `auditTrail` | `verifyChain`, `getIncidentDossier` | `query` | Public / `regulator_auditor` | — *(read-only verification)* |

### Kontrak Payload Event Realtime (Convex Reactive Subscriptions)

1. **Siaran `HOLD & INSPECT` Sekolah (`api.prechecks.getSchoolActiveAlerts` — target <2 detik):**
   ```ts
   type SchoolActiveAlertPayload = {
     deliveryId: Id<'batchDeliveries'>
     batchId: Id<'foodBatches'>
     batchCode: string
     menuName: string
     stage: 'LOCAL_HOLD' | 'PRECAUTIONARY_HOLD' | 'AUTO_HOLD_EXPIRED' | 'OFFICIAL_RECALL_CLASS_I'
     deliveryStatus: 'ANOMALY_REPORTED' | 'HOLD_LOCKED' | 'SECURED_ACK'
     triggerReason: string
     affectedSchoolsCount: number
     triggeredAt: number // epoch ms UTC
   }
   ```
2. **Feed Topologi *Blast-Radius Graph* (`CommandCenterPage`):**
   - Berlangganan langsung ke `foodBatches` + `batchDeliveries` + `recallEvents` dengan filter `isSandbox`, memancarkan transisi status per simpul sekolah (`IN_TRANSIT` -> `ANOMALY_REPORTED` -> `HOLD_LOCKED` -> `SECURED_ACK`) dalam 1 transaksi atomik.
3. **Status Publik Netral (`api.transparency.getPublicBoard`):**
   - Tidak pernah memaparkan `LOCAL_HOLD` sebagai alarm publik; `PRECAUTIONARY_HOLD` dipetakan ke label netral *"Penundaan Sementara - Menunggu Verifikasi Sampel"* dan selalu menampilkan slot **Hak Jawab SPPG** sejajar.
   - Tidak pernah mengakses tabel `users`, `sessions`, atau `reporterIdentities` (isolasi UU PDP).
