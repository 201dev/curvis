# AGENTS.md

Guidance for AI coding agents and developers working in this repository. Read this before writing any code.

---

## What Curvis Is

**Curvis** is a **Closed-Loop Preventive Food-Safety & Portion-Budget Transparency Platform** for Indonesia's **Program Makan Bergizi Gratis (MBG)**, built for **Web Application Competition TECHCOMFEST 2027** (UKM PCC Politeknik Negeri Semarang - **Sub-Tema 1: Smart Governance & Public Service | SDG 16**).

**It is not a passive post-incident complaint portal, nor a rival ERP to BGN's SIPGN.** It is a pre-consumption safety gate and open civic accountability companion:

```
SPPG Kitchen (SLHS === VALID hard-lock)
        │
        ├── Server locks cookingFinishedAt + 4-digit Nonce + >=60°C + Bank Sampel 2x24h
        ├── Convex ctx.scheduler arms HACCP Golden-Hour Auto-Hold (4h / 1h >32°C)
        └── Dispatches QR Batch Passport (SPS-3 locked to recipient NPSN schools)
                 │
                 ├── School PIC 15s Pre-Check (or Mode Cek Mandiri if SPPG unverified)
                 │     ├── PASS  ⇒ CLEARED_SERVED + Public "Janji vs Saji" & PCI (0-100%)
                 │     ├── 1 School Anomaly ⇒ LOCAL_HOLD (internal silent prompt, zero panic)
                 │     └── Quorum Q(N) OR Clinical Override (>=2 symptomatic + dual sign-off)
                 │           ⇒ PRECAUTIONARY_HOLD (Real-Time Red Overlay <2s + Audit Chain)
                 │                 ├── Regulator verifies KLB ⇒ OFFICIAL_RECALL_CLASS_I
                 │                 └── Sample cleared         ⇒ RESOLVED_CLEARED + Hak Jawab
                 └── Timer expires past safe window ⇒ AUTO_HOLD_EXPIRED
```

Every state change writes an append-only, SHA-256 hash-chained entry to `auditLogs` in the **same Convex transaction**.

Product name is **Curvis** - never "CURVIS" (unless all-caps styling) or "CurvisAI".

---

## Working Method (Ponytail Discipline)

Read the file you are about to change, then take the smallest complete path that actually works:

1. Does this need to exist for Sprint 1 or Sprint 2? Speculative need ⇒ skip it and say so in one line.
2. Does something in this repo already do it? Check `src/lib/`, `src/components/ui/`, `convex/lib/` first.
3. Does the standard library or platform do it? `Intl.NumberFormat('id-ID')` for IDR, `<canvas>.toBlob` for EXIF strip, `crypto.subtle` / `@noble/hashes` for SHA-256, Convex indexes over in-memory `.filter()`.
4. Does an installed dependency solve it? Never add a dependency for a few lines of code.
5. Every non-trivial pure rule or mutation leaves one runnable test (`bun run test` or `bun run test:convex`).

**Where laziness NEVER applies:**
- Append-only `auditLogs` hash-chain write in the same mutation transaction
- Server-side authorization guards (`requireAuth`, `requireRole`, `requireValidSlhs`, `requireBatchRecipient`)
- Input validation at trust boundaries & UU PDP privacy (Zero-Child-PII, 100% client-side EXIF strip, `reporterIdentities` isolation)
- Accessibility basics (44×44px touch targets, WCAG AA contrast, keyboard focus, reduced motion). The current Figma blue primary buttons with white text have a known contrast shortfall. Preserve the requested appearance and report this limitation when relevant.

---

## Source of Truth (In Order)

1. The user's latest explicit instructions and accepted revisions
2. Current source code (`convex/schema.ts`, `src/lib/*`, `convex/*`)
3. Project configuration (`package.json`, `vite.config.ts`, `vercel.json`)
4. [`PRD.md`](PRD.md) (v1.2 - locked requirements F1-F6 & natural production UI rules)
5. [`docs/`](docs/README.md) (execution & design specs)

---

## Read These First

| Priority | Document | Why |
|---|---|---|
| 1 | [`docs/SPRINT_PLAN.md`](docs/SPRINT_PLAN.md) | 2-Sprint execution board (1-7 Des, 8-15 Des, 16-18 Des Presentation/Video) |
| 2 | [`PRD.md`](PRD.md) | Locked product requirements F1-F6 & rubric alignment |
| 3 | [`docs/domain/DOMAIN.md`](docs/domain/DOMAIN.md) | State machine, Convex schema, ubiquitous terms |
| 4 | [`docs/domain/ALGORITHMS.md`](docs/domain/ALGORITHMS.md) | Pure formulas: HACCP, Quorum $Q(N)$, PCI 0-100%, SHA-256 chain |
| 5 | [`docs/security/SECURITY_LEGAL.md`](docs/security/SECURITY_LEGAL.md) | 2026 legal shield (SE BGN 16/2026, KUHP 433-434, MK 105/2024, UU PDP) |

---

## Non-Negotiable Rules

### 1. Every state-changing mutation writes to `auditLogs` in the same transaction
Convex mutations are transactional across tables. Call `recordAuditEvent(ctx, ...)` directly inside the mutation handler - **never** from an `action`, **never** scheduled asynchronously, **never** from the client.

### 2. Authorization & Compliance Gates are enforced server-side
- Every non-public Convex function calls `requireAuth` / `requireRole` as its **first statement**.
- Batch creation MUST call `requireValidSlhs(ctx, kitchenId)` and set `cookingFinishedAt = Date.now()` server-side (never trust client-supplied cooking timestamps).
- School pre-checks in `PASSPORT` mode MUST call `requireBatchRecipient(ctx, batchId, schoolId)` (SPS-3 Dispatch Lock) so non-recipient accounts cannot trigger holds.

### 3. `auditLogs` is strictly append-only
Never call `ctx.db.patch`, `delete`, or `replace` on `auditLogs`. Only `sandbox:resetSandbox` may wipe rows strictly filtered by `isSandbox === true`.

### 4. Fixed Units
| Value | Storage | Display |
|---|---|---|
| Money | Integer **IDR** (`8000`, `10000`, `13000`, `15000`) | `Rp10.000` via `Intl.NumberFormat('id-ID')` |
| Time | Integer **epoch ms UTC** (`Date.now()`) | WIB (`Asia/Jakarta`), at render only |
| Temperature | Number **°C** (rounded 1 decimal) | `64,5 °C` |
| PCI Score | Integer **0-100** | `88/100` (`tabular-nums`) |

### 5. Pure business logic stays framework-agnostic in `src/lib/`
Core algorithms live in `src/lib/{haccp,quorum,pci,hashChain}.ts` with **zero Convex imports**. Convex handlers fetch records, call these pure functions, and persist results. This keeps every critical rule unit-testable with `bun run test` and directly explainable to Polines judges during live code verification.

### 6. Privacy & Legal Safety-by-Design
- **Zero-Child-PII:** Never store student names, NISN, NIK, DOB, or faces. Store only aggregate `affectedCount`.
- **Zero-Individual-Naming (Putusan MK 105/2024):** Never store or render personal names/photos of SPPG owners, cooks, or drivers-use entity codes (`SPPG-SMG-01`) only.
- **Mandatory EXIF Strip:** All uploaded photos MUST pass through `src/lib/imagePrivacy.ts` (`<canvas>.toBlob('image/webp', 0.82)`) before hitting Convex File Storage.

### 7. Production-Ready Civic UI & Natural Seed-Demo Flow (Zero Test/AI Clutter)
- **Look & feel like a finished national public-service website:** NEVER render visible "mode uji", "mode simulasi", "mode sandbox", `/evaluasi`, `JudgeSandboxDrawer`, quick-demo credential boxes, or debug/test buttons (`Uji Tolak Server`, `Reset Sandbox`) anywhere in the UI.
- **Zero dev/competition/AI leakage in UI copy:** NEVER display internal feature IDs (`F1`–`F6`, `S1-E1`..`E6`, `Sprint 1/2`), competition branding (`TECHCOMFEST`), tech-stack banners (`Convex terhubung`, `PBKDF2`, `HTTP 403`, `isSandbox=true`), or AI wording/badges anywhere on screen.
- **Clean human-readable error messages:** Show only plain Indonesian messages in UI alerts/toasts (e.g., `"Email atau kata sandi tidak valid."`) — NEVER prefix user-facing messages with raw error codes like `[INVALID_CREDENTIALS]` or `[FORBIDDEN]`.
- **Natural entity names and footer copyright:** Render clean entity names (`SPPG Tembalang 01`, `SDN Bulusan 01 Tembalang`) without `(Data Simulasi)` or `(Sandbox)` appended to cards/titles. The copyright row displays only `© 2026 Curvis` across all pages, with no location, simulation notice, or connection-status badge. The footer's illustration and navigation links remain in place where currently displayed.
- **Shared visual design:** Keep the navbar consistent across pages and responsive to the Figma design. Blue primary buttons use white text without a stroke and retain their tactile press animation. Preserve the accepted Vico illustrations and animations, including the footer's existing swimming animation, unless the user requests further changes.
- **Natural live demo on seeded data:** Demos run naturally directly on the real seeded Semarang dataset (`convex/seed.ts`, `isSandbox: false`) via normal `/masuk` login — do NOT build a Judge Sandbox UI; `convex/sandbox.ts` remains strictly an optional backend/CLI utility.

---

## Language Rules (Legally Safe Copy)

| ✅ Use | ❌ Never Use in Public UI or Pitch |
|---|---|
| Curvis | CurvisAI, CURVIS (in prose) |
| Penundaan Distribusi Sementara (*Hold & Inspect*) | Makanan Beracun, Terbukti Keracunan |
| Indikasi Anomali Organoleptik *(Menunggu Verifikasi Sampel)* | Dapur Curang, Dapur Nakal, Koruptor |
| Deviasi Komponen Porsi / Skor PCI | Dapur Sunat Anggaran *(as accusation on named entity)* |
| Rem Darurat Preventif (*Cross-School Preventive Hold*) | *Kill-Switch* on public-facing UI *(fine in internal architecture docs)* |
| Pelaporan Warga Anonim (*Zero-PII*) | Whistleblower Identitas Tersembunyi |
| Audit Trail Berantai SHA-256 (*Off-Chain*) | Blockchain Anti-Korupsi |
| `© 2026 Curvis` in the footer copyright row | Simulation notices, location details, `Mode Luring`, or `Pemantauan Aktif` in the copyright row |
| Clean public-facing copy | `(Data Simulasi)` / `Mode Uji` / `Sandbox` / `AI` banners or raw `[ERROR_CODE]` prefixes in UI |

---

## 2-Sprint Build Order (1 - 18 Des 2026)

Follow [`docs/SPRINT_PLAN.md`](docs/SPRINT_PLAN.md). No milestones - strictly **2 build sprints + 3 days presentation/video**:

- **Sprint 1 (1 - 7 Des):** Foundation, Schema, Auth/Guards, Hash-Chained Audit Trail + Core Preventive Loop (**F1** Binary SLHS Gate, **F2** Batch Passport + Nonce/Scheduler 4h, **F3** 15s Mobile Pre-Check + Mode Mandiri + PCI, **F4** Graduated Cross-School Hold + Blast-Radius Graph).
- **Sprint 2 (8 - 15 Des):** **F5** Public Civic Map & *Janji vs. Saji* + Zero-PII Report + Hak Jawab, **F6** SHA-256 Chain Verifier & Incident Dossier PDF, Visual Polish (*Best Visual Aesthetics*, production-ready copy), Lighthouse ≥90 & Prod Deploy (seeded cleanly via `convex/seed.ts`).
- **Presentation & Video (16 - 18 Des):** Code freeze 15 Des night → Demo Video 3:35 recording & editing (20% rubric weight), presentation prep, multi-device smoke test, submit before **18 Des 2026 23:59 WIB**.

---

## Commands

```bash
bun install              # install dependencies
bunx convex dev          # backend dev & codegen (terminal 1)
bun run dev              # Vite frontend (terminal 2)
bun run build            # tsc -b && vite build
bun run lint             # oxlint
bun run test             # unit and UI audit tests (tests/)
bun run test:convex      # Convex handler integration tests (convex-test + vitest)
```

Without `VITE_CONVEX_URL`, the app boots cleanly in setup/offline shell mode without crashing.

---

## Multi-Agent & Team Git Hygiene

- Branch flow: `main` <- `dev` <- `feat/<scope>` (mis. `feat/s1-batches`, `feat/s1-school-pwa`, `feat/s2-public-board`).
- **Schema lock:** hanya 1 PR yang mengubah `convex/schema.ts` dalam satu waktu; merge perubahan schema ke `dev` terlebih dahulu sebelum agent lain membangun mutasi/UI yang bergantung padanya.
- **No leftover mock data:** setiap fitur Sprint 1 / Sprint 2 yang dinyatakan selesai wajib membaca/menulis data Convex nyata (bukan hardcoded mock di UI). Data awal berasal dari seed resmi `convex/seed.ts` (`isSandbox: false`).
- **Convex AI guidelines:** setelah `bunx convex dev` berjalan dan menghasilkan `convex/_generated/ai/guidelines.md`, baca file tersebut sebelum menulis fungsi Convex baru.

---

## Definition of Done

- [ ] Convex schema & indexes updated if needed
- [ ] Server-side guards (`requireAuth`/`requireRole`/`requireValidSlhs`/`requireBatchRecipient`) run first
- [ ] Append-only SHA-256 `auditLogs` entry written in the same mutation transaction
- [ ] Pure business logic lives in `src/lib/` with a `bun run test` covering edge cases
- [ ] Mobile layout verified at `375px` and desktop at `1440px`
- [ ] Zero `any`, zero unexplained `@ts-ignore`, `bun run lint`, `bun run test`, `bun run test:convex`, and `bun run build` pass cleanly
- [ ] Legally safe neutral wording + production-ready UI (zero mode-uji/sandbox/dev/AI copy, zero `[ERROR_CODE]` prefixes)

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->
