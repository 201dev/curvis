# Curvis

Platform pengawasan rantai keamanan pangan preventif dan transparansi porsi-anggaran untuk program Makan Bergizi Gratis (MBG).

Dibangun untuk Web Application Competition **TECHCOMFEST 2027** (Sub-Tema 1: Smart Governance & Public Service - SDG 16).

## Overview

Curvis menghubungkan dapur SPPG, PIC sekolah (Guru UKS), pengawas (BGN/Dinkes/BPOM/Ombudsman), dan orang tua dalam satu alur pengawasan pra-konsumsi:

- **SLHS Gate (`F1`)** - Dapur SPPG dengan status SLHS non-valid diblokir di sisi server dari penerbitan batch baru.
- **Batch Passport & HACCP Timer (`F2`)** - Waktu selesai masak dikunci di server bersama 4-digit nonce, suhu keluar dapur (>=60°C), foto Bank Sampel 2x24 jam, dan penjadwal otomatis batas konsumsi 4 jam (1 jam untuk suhu >32°C).
- **15-Second School Pre-Check & PCI (`F3`)** - Pemeriksaan organoleptik 6 poin dan skor objektif Portion Compliance Index (0-100%) berbasis 5 komponen gizi BGN. Mendukung Mode Cek Mandiri bila dapur belum tergabung.
- **Cross-School Preventive Hold (`F4`)** - Penundaan distribusi berjenjang (`LOCAL_HOLD` -> `PRECAUTIONARY_HOLD`) yang disiarkan real-time (<2 detik) ke seluruh sekolah penerima batch yang sama saat kuorum terpenuhi atau timer habis, dengan kunci penerima batch (SPS-3).
- **Public Transparency & Hak Jawab (`F5`)** - Peta dapur SPPG (simulasi Semarang), perbandingan menu acuan vs foto porsi sekolah, pelaporan anonim tanpa PII, dan kanal klarifikasi resmi SPPG.
- **Audit Trail & Sandbox (`F6`-`F7`)** - Log perubahan status berantai SHA-256, ekspor Incident Dossier, serta ruang simulasi terisolasi (`isSandbox`) untuk pengujian.

## Tech Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, Radix UI, React Router v7, React Hook Form, Zod
- **PWA:** Web App Manifest + Service Worker (`public/manifest.webmanifest`, `public/sw.js`)
- **Backend:** Convex (database, realtime queries, `ctx.scheduler`, file storage)
- **Crypto & Testing:** `@noble/hashes` (SHA-256), `oxlint`, `bun test`, `vitest` + `convex-test`
- **Deployment:** Vercel + Convex (`vercel.json`)

## Getting Started

```bash
git clone https://github.com/201dev/curvis.git
cd curvis
bun install
cp .env.example .env.local
```

Jalankan backend dan frontend di dua terminal:

```bash
# Terminal 1 - Convex backend (akan login dan mengisi VITE_CONVEX_URL)
bunx convex dev

# Terminal 2 - Vite dev server
bun run dev
```

## Scripts

| Command | Keterangan |
| :--- | :--- |
| `bun run dev` | Menjalankan Vite dev server |
| `bunx convex dev` | Menjalankan Convex dev server & codegen |
| `bun run lint` | Menjalankan `oxlint` |
| `bun test` | Menjalankan unit test domain logic (`tests/domain-rules.test.ts`) |
| `bun run test:convex` | Menjalankan integration test Convex (`edge-runtime`) |
| `bun run build` | Typecheck (`tsc -b`) dan production build ke `dist/` |
| `bun run preview` | Preview hasil production build |

## Environment Variables

| Variable | Keterangan |
| :--- | :--- |
| `VITE_CONVEX_URL` | URL deployment Convex (otomatis diisi oleh `bunx convex dev`) |
| `VITE_MAPBOX_ACCESS_TOKEN` | Opsional, hanya jika peta publik menggunakan Mapbox |

## Project Structure

```text
curvis/
├── convex/           # Schema, server guards, hash-chained audit, backend functions
├── src/
│   ├── app/          # Providers & router setup
│   ├── lib/          # Pure domain logic (haccp, quorum, pci, hashChain, imagePrivacy)
│   └── App.tsx       # Route shell per peran
├── public/           # PWA manifest, service worker, icons
├── tests/            # Unit tests untuk aturan domain
├── docs/             # Dokumentasi teknis, sprint plan, API, dan keamanan
└── PRD.md            # Product Requirements Document
```

Aturan domain inti (`src/lib/*.ts`) ditulis tanpa import Convex agar tetap bisa diuji langsung via `bun test`.

## Documentation

- [PRD.md](PRD.md) - Spesifikasi produk dan fitur F1-F7
- [docs/SPRINT_PLAN.md](docs/SPRINT_PLAN.md) - Rencana pengerjaan 2 Sprint (1-7 Des, 8-15 Des) dan persiapan presentasi (16-18 Des)
- [docs/README.md](docs/README.md) - Indeks dokumentasi lengkap (domain, API, arsitektur, desain, dan keamanan)

---

*Data dapur SPPG dan sekolah pada lingkungan demo merupakan data simulasi wilayah Semarang.*
