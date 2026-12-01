# Development & Deployment Guide - Curvis

## 1. Prerequisites
- **Bun** (recommended, same as `201dev/cirquo`) or Node.js v22+
- Akun **Convex** (gratis) & akun **Vercel** (gratis)

> **Catatan Windows PowerShell:** Jika `bun` belum masuk `PATH` sistem, tambahkan `%USERPROFILE%\.bun\bin` ke PATH atau jalankan `&$env:USERPROFILE\.bun\bin\bun.exe`.

## 2. Local Development

```bash
bun install                 # 1. Install dependencies
cp .env.example .env.local  # 2. Siapkan environment lokal
bunx convex dev             # 3. Terminal 1: Convex dev & codegen (isi VITE_CONVEX_URL)
bun run dev                 # 4. Terminal 2: Vite dev server (http://localhost:5173)
```

Tanpa `VITE_CONVEX_URL`, aplikasi tetap menyala bersih dalam mode shell/preview tanpa crash sehingga UI bisa langsung dikembangkan.

## 3. Quality Gates (Wajib Hijau Sebelum Push)

```bash
bun run lint                # oxlint
bun test                    # pure domain unit tests (src/lib/*)
bun run test:convex         # Convex handler tests (vitest edge-runtime)
bun run build               # tsc -b && vite build
```

## 4. Production Deployment (Vercel + Convex Atomic Deploy)

`vercel.json` sudah dikonfigurasi dengan perintah atomic deploy ala `cirquo`:
```json
"buildCommand": "bunx convex deploy --cmd-url-env-var-name VITE_CONVEX_URL --cmd 'bun run build'"
```

Set environment variable berikut di dashboard Vercel:
- `CONVEX_DEPLOY_KEY` (production deploy key dari dashboard Convex)
- `VITE_MAPBOX_ACCESS_TOKEN` *(hanya jika tim memilih Mapbox di F5 Sprint 2)*

## 5. PWA Verification Checklist
- Buka URL HTTPS produksi di Chrome/Edge Desktop & Chrome Android.
- Pastikan `manifest.webmanifest` valid, ikon tampil, Service Worker (`public/sw.js`) berstatus *Activated*, dan tombol **Install App** muncul.
- Uji *Offline Mode* di DevTools: shell aplikasi harus tetap termuat tanpa *white screen*.
