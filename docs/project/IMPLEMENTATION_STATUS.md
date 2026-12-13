# Implementation Status - Curvis

Terakhir diperbarui: 2026-12-13.

Status di bawah hanya ditandai selesai jika kode, guard server, penulisan `auditLogs`, dan pengujiannya sudah benar-benar berjalan.

## Foundation (Selesai)
- [x] `PRD.md` v1.2, `AGENTS.md`, `README.md`, `docs/api-contract.md` (Issue #2), dan dokumentasi `docs/`
- [x] Setup monorepo: Vite, React 19, TypeScript, Tailwind v4, Radix UI, `oxlint`, `vercel.json`
- [x] Aset PWA: `public/manifest.webmanifest`, `public/sw.js`, dan ikon SVG kustom
- [x] Token desain (`src/index.css`), komponen UI kustom (`src/components/ui/`), dan routing shell (`src/App.tsx`, `src/components/AppShell.tsx`)
- [x] Pure domain logic di `src/lib/` (`haccp`, `quorum`, `pci`, `hashChain`, `imagePrivacy`, `qrToken`, `slhs`) + 17 unit test (`tests/domain-rules.test.ts`, `tests/dev-security.test.ts`)
- [x] Skema Convex (`convex/schema.ts` + indeks `by_sandbox`) dan helper `convex/lib/` (`tokens`, `guards`, `audit`)

## Sprint 1 (1-7 Des 2026)
- [x] Setup project Convex (`bunx convex dev` & `convex/_generated/*`)
- [x] Seed data simulasi Kota & Kab. Semarang idempoten (`convex/seed.ts`) & 1-transaksi reset sandbox (`convex/sandbox.ts`) + aset visual bebas lisensi (`public/demo/`) + tes integrasi (`convex/seed.test.ts`)
- [x] `convex/auth.ts` + multi-role login (PBKDF2-SHA256, email/password, PIC sekolah + PIN, & `LoginPage`)
- [x] F1 - Registri SPPG, 5 indikator IKL & Binary SLHS Gate (`convex/kitchens.ts`, `CommandCenterPage`, `KitchenPortalPage` hard-lock, & `PublicTransparencyPage` live badge)
- [x] F2 - Batch Passport, Nonce 4-digit, Bank Sampel 2x24 jam, & 4-hour scheduler (`convex/batches.ts`, `convex/media.ts`, `BatchPassportForm`, `BatchQrCard`, `HaccpCountdownGauge`, `KitchenPortalPage`)
- [x] F3 - Mobile PWA 15s SajiCheck, PCI 0-100%, Mode Cek Mandiri (+ Tanpa Label Waktu), QR scanner, & EXIF strip (`convex/prechecks.ts`, `SchoolScannerPage`, `BatchScanPage`, `SchoolPrecheckForm`, `QrCameraScanner`)
- [x] F4 (Core & Command UI) - Graduated Hold engine (`LOCAL_HOLD` -> `PRECAUTIONARY_HOLD` -> `OFFICIAL_RECALL_CLASS_I` / `RESOLVED_CLEARED`), Full-Screen Hold Overlay + audio/getar, & Blast-Radius Graph (`convex/killswitch.ts`, `SchoolHoldOverlay`, `BlastRadiusGraph`, `CommandCenterPage`)
- [x] Integration test Convex untuk Auth/RBAC & F1-F4 (`convex/auth-kitchens.test.ts`, `convex/batches.test.ts`, `convex/prechecks.test.ts`, `convex/killswitch.test.ts`, `convex/seed.test.ts`)

## Sprint 2 (8-15 Des 2026)
- [x] Daftar Gelombang II & unggah `WebApplication-NamaTim.pdf` (Issue #3 selesai)
- [x] Polish tampilan website jadi (bebas label mode uji/sandbox/AI/kode error mentah, footer disclaimer halus, tanpa halaman `/evaluasi`)
- [x] F4 (UI) - Command Center, Blast-Radius Graph, & eskalasi regulator (`OFFICIAL_RECALL_CLASS_I` / `RESOLVED_CLEARED`)
- [x] F5 - Papan Transparansi Publik, peta Semarang, komparator Janji vs Saji, laporan Zero-PII, & Hak Jawab (`convex/transparency.ts`, `convex/transparency.test.ts`, `SemarangCivicMap`, `JanjiVsSajiCard`, `AnonymousReportModal`, `PublicTransparencyPage`, & `KitchenPortalPage`)
- [x] F6 (UI) - Verifier rantai SHA-256 (server + browser), Timeline Audit Trail, & ekspor Incident Dossier PDF Formulir 1 Permenkes (`convex/auditTrail.ts`, `convex/auditTrail.test.ts`, `AuditTrailPanel`, `IncidentDossierModal`, `CommandCenterPage`, & `BlastRadiusGraph`)
- [x] Finalisasi `README.md` monorepo, panduan alur demo natural per peran, instruksi `bunx convex run --prod seed:seedProduction`, & transparansi AI Rulebook G.6 (Issue #45)
- [x] Kesiapan demo natural & QA E2E (Issues #35-#38): CLI `bun run demo:refresh` (`seed:refreshDemoDataset`), audit otomatis production-ready UI (`tests/production-ui-audit.test.ts`), sanitasi error teknis di `authContext.ts`, & rehearsal F1–F6 (`convex/e2e-demo-rehearsal.test.ts`)
- [x] Smoke test awal URL produksi `https://curvis.vercel.app` (HTTP 200 di `/`, `/transparansi`, `/masuk`, fallback 404 tanpa bocoran mentah `/AGENTS.md` atau `/PRD.md`, 0 horizontal overflow di 375px, & error login bersih tanpa prefix `[INVALID_CREDENTIALS]`; catatan per 2026-12-09: domain masih menyajikan build `main` `9a46c63` dan `/transparansi` live menampilkan 0 SPPG karena `bunx convex run --prod seed:seedProduction` belum dijalankan pada Convex Prod)
- [x] Optimasi performa bundle, aksesibilitas & monitoring backend (Issues #39-#43): `React.lazy` route splitting + `manualChunks` (`vite.config.ts`), skip-to-content a11y (`AppShell.tsx`), `convex/health.ts` readiness/SHA-256 check, & benchmark latensi realtime <2 detik (`convex/realtime-load.test.ts`)
- [x] Slicing UI/UX Figma (`landing-desktop 2` & `landing-mobile 1`, brand Curvis & maskot Vico, navbar responsif, Semarang scenic band & gradient footer) serta penutupan gap FE `#17`, `#20`, `#21`, `#29`, `#30`, `#34`, `#39` (tautan QR langsung, sticky SLHS+HACCP bar, kuas blur privasi `<canvas>`, auto-sync antrean luring, filter kondisi/PCI, rincian pagu BGN, foto pendukung Hak Jawab, & drawer payload audit SHA-256)
- [x] Optimasi Lighthouse >=90 & Audit Production-Ready UI pada build pasca PR #66 (Issues #37, #43): preload LCP `hero-otter.svg`, viewport-gating SVG animasi offscreen + `content-visibility: auto`, variasi responsif `cta-school-scene-{800,1440}.webp`, dynamic import `html5-qrcode`, lazy-load `SemarangCivicMap`/`BlastRadiusGraph`/`AuditTrailPanel`/`PrivacyPhotoBlurEditor`/`SchoolHoldOverlay`, `public/robots.txt`, cache header statis `vercel.json`, warna tombol biru Figma asli (`#56abf4`) dipertahankan + kontras teks muted WCAG AA, `RouteErrorBoundary`, serta pemulihan disclaimer simulasi 1 baris di footer global (terukur lokal: Mobile Performance **97**, Desktop **97–100**, A11y **95–96**, Best Practices **100**, SEO **100**, FCP `0.9s`/`0.2–0.3s`, CLS `0`)
- [ ] Sinkronisasi deploy `dev` -> `main` ke Vercel pasca PR #43 + eksekusi `bunx convex run --prod seed:seedProduction` bila data prod masih kosong + uji nyata lintas perangkat (code freeze 15 Des)

## Presentasi & Video (16-18 Des 2026)
- [ ] Uji multi-perangkat di URL produksi (laptop + 2 HP)
- [ ] Rekam & edit video demo 3:35, unggah ke Google Drive (akses viewer publik)
- [ ] Finalisasi presentasi & submit di `techcomfest.ukmpcc.org` sebelum 18 Des 23.59 WIB
