# System Architecture - Curvis

**Stack:** Bun + React 19 + Vite 6 + TypeScript 5.8 + Tailwind CSS v4 + Radix UI + PWA (`public/manifest.webmanifest` + `public/sw.js`) + **Convex** (Reactive Database, `ctx.scheduler`, File Storage) dalam **1 Monorepo GitHub** dengan *atomic deploy* Vercel (`vercel.json`).

---

## 1. Diagram Arsitektur Menyeluruh

```mermaid
flowchart TB
    subgraph Client["React 19 + Vite 6 + PWA (Browser & Mobile 375px)"]
        UI["4 Role Surfaces<br/>(Public Zero-Login · SPPG · School PWA · Command Center)"]
        LIB["Pure Domain Logic (src/lib/)<br/>haccp · quorum · pci · hashChain · imagePrivacy"]
        SW["Service Worker + Offline Draft Queue"]
    end

    subgraph Convex["Convex Serverless Backend (convex/)"]
        GUARDS["Server-Side Guards<br/>requireRole · requireValidSlhs · requireBatchRecipient (SPS-3)"]
        MUT["Transactional Mutations & Queries<br/>kitchens · batches · prechecks · killswitch · transparency · sandbox"]
        AUDIT["Append-Only SHA-256 Audit Chain<br/>(@noble/hashes in SAME transaction)"]
        SCHED["ctx.scheduler<br/>4-Hour / 1-Hour HACCP Auto-Hold"]
        STOR["Convex File Storage<br/>EXIF-stripped WebP (<300KB)"]
    end

    UI --> LIB
    UI --> SW
    UI <-->|"Reactive WebSocket (<2s)"| MUT
    MUT --> GUARDS
    MUT --> AUDIT
    MUT --> SCHED
    LIB -->|"Canvas EXIF Strip + SHA-256"| STOR
```

---

## 2. Mengapa Convex + PWA Menjadi Tulang Punggung Curvis

1. **Propagasi `PRECAUTIONARY_HOLD` Real-Time (<2 Detik):** Seluruh sekolah yang membuka halaman `SchoolScannerPage` atau `BatchScanPage` berlangganan (*subscribe*) langsung pada `useQuery(api.prechecks.getSchoolActiveAlerts)`. Begitu mutasi `submitPrecheck` mencapai kuorum $Q(N)$ atau *Clinical Override*, WebSocket Convex mendorong perubahan status atomik ke seluruh klien tanpa *polling* manual atau refresh.
2. **Penjadwal Deterministik `ctx.scheduler`:** Saat `batches:createBatch` menyegel batch, server langsung menjadwalkan `ctx.scheduler.runAt(expiresAt, internal.killswitch.autoExpireBatch, { batchId })`. Bila batas 4 jam (`AMBIENT`) atau 1 jam (`AMBIENT_HOT_32C`) habis sementara masih ada sekolah berstatus `IN_TRANSIT`, status otomatis berpindah ke `AUTO_HOLD_EXPIRED`.
3. **Transaksionalitas Audit SHA-256:** Karena Convex menjamin transaksi ACID lintas tabel dalam satu mutasi, setiap perubahan status (`SLHS_UPDATED`, `BATCH_SEALED`, `PRECHECK_SUBMITTED`, `PRECAUTIONARY_HOLD_TRIGGERED`, `AUTO_HOLD_EXPIRED`, `SPPG_CLARIFIED`) **pasti** memiliki baris `auditLogs` yang sah dan berantai hash.
4. **Ketahanan Sinyal Sekolah (PWA):** `public/sw.js` menyimpan *app shell* agar aplikasi terbuka instan di area selasar sekolah; jika koneksi putus sesaat saat guru mengisi *SajiCheck*, draf disangga di penyimpanan lokal lalu dikirim ulang begitu online.
5. **Graceful Preview Mode:** Bila `VITE_CONVEX_URL` belum diisi saat setup awal, `src/lib/convex.ts` mengembalikan `null` dan `AppProviders` menampilkan status konfigurasi yang jujur tanpa *crash*.

---

## 3. Batas Pure Logic (`src/lib/`) vs Convex (`convex/`)

Mengikuti prinsip portabilitas & keterbukaan audit kode `cirquo`:
- `src/lib/haccp.ts`, `src/lib/quorum.ts`, `src/lib/pci.ts`, dan `src/lib/hashChain.ts` **dilarang mengimpor modul `convex/*`**.
- Handler Convex di `convex/*.ts` hanya memuat dokumen dari DB, memanggil fungsi murni dari `../src/lib/...`, menulis perubahan + `recordAuditEvent()`, lalu mengembalikan hasilnya.
- Dengan demikian seluruh logika bisnis inti dapat diuji instan via `bun test` tanpa perlu menyalakan server.
