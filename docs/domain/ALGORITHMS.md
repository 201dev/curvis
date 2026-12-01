# Pure Domain Algorithms - Curvis (`src/lib/`)

Seluruh logika keputusan inti **Curvis** hidup di `src/lib/*.ts` **tanpa satu pun import Convex**. Setiap fungsi bersifat deterministik, memiliki unit test otomatis di `tests/domain-rules.test.ts`, dan siap ditunjukkan langsung saat verifikasi kode di Polines.

---

## 1. HACCP Golden-Hour Evaluator (`src/lib/haccp.ts`)

Berbasis **SE Kepala BGN No. 16 Tahun 2026**, **Permenkes No. 2 Tahun 2023**, dan **FDA Food Code 3-501.19 (TPHC)** (*Temperature Danger Zone* **5°C-60°C**).

| `holdingMethod` | `warningAfterMinutes` (Kuning) | `maxSafeMinutes` (Merah / Auto-Hold) | Syarat Suhu Awal |
| :--- | :---: | :---: | :---: |
| `AMBIENT` *(Suhu ruang standar)* | **120 menit** (2 jam, anjuran ketat BPOM) | **240 menit** (4 jam, batas keras SE BGN 16/2026) | **≥ 60°C** saat selesai masak |
| `AMBIENT_HOT_32C` *(Suhu lingkungan >32°C)* | **40 menit** | **60 menit** (1 jam, anjuran ketat BPOM) | **≥ 60°C** saat selesai masak |
| `THERMAL_HOT_HOLD` *(Wadah termal aktif >60°C)* | **240 menit** | **360 menit** (wajib verifikasi suhu tiba ≥60°C) | **≥ 60°C** terjaga |

```ts
elapsedMinutes = Math.max(0, (nowMs - cookingFinishedAt) / 60_000)
if (elapsedMinutes >= maxSafeMinutes) -> 'EXPIRED'
else if (elapsedMinutes >= warningAfterMinutes) -> 'WARNING'
else -> 'SAFE'
```

---

## 2. Anti-Sabotage Quorum & Graduated Hold (`src/lib/quorum.ts`)

Berbasis **PerBPOM No. 22 Tahun 2025** & **Permenkes No. 2 Tahun 2013** (ambang KLB ≥2 orang bergejala).

### Rumus Kuorum Multi-Sekolah
Untuk sebuah *batch* yang dikirimkan ke $N$ sekolah penerima independen (NPSN berbeda):

$$Q(N) = \min\Big(N,\ \max\big(2,\ \lceil 0.25 \cdot N \rceil\big)\Big)$$

| Jumlah Sekolah Penerima ($N$) | Kuorum Anomali Organoleptik $Q(N)$ | Catatan Anti-Sabotase |
| :---: | :---: | :--- |
| $N = 1$ | 1 sekolah **+ wajib *dual sign-off*** (`school_pic` + `kepala_sekolah`) | Mencegah 1 akun tunggal memicu hold sepihak |
| $N = 2 \dots 8$ | **2 sekolah berbeda** | 1 akun disusupi hanya memicu `LOCAL_HOLD` internal |
| $N = 9 \dots 12$ | **3 sekolah berbeda** | Tetap responsif memotong rantai sebelum bel makan |

### Clinical Override (Permenkes No. 2/2013)
Bila `reportType === 'SYMPTOMATIC'` **dan** `affectedCount >= 2` **dan** `cosignedByRole` terisi (`KEPALA_SEKOLAH` atau `PUSKESMAS`) → langsung melompat ke **`PRECAUTIONARY_HOLD`** tanpa menunggu kuorum lintas sekolah, karena biaya menunda makan siang 30 menit jauh lebih kecil daripada risiko KLB keracunan massal.

---

## 3. Portion Compliance Index - PCI 0-100% (`src/lib/pci.ts`)

Menggantikan perkiraan subjektif Rupiah oleh guru dengan skor objektif berbasis **5 Komponen Wajib BGN (*Isi Piringku*)** + **Korea *NEIS*** + **Brasil *e-PNAE***:

| Indikator Kasat Mata | Skor Penuh | Skor Parsial | Skor Nol (Penalti) |
| :--- | :---: | :---: | :---: |
| **1. Lauk Hewani** *(target utama sunat porsi)* | **25** (`FULL`) | **12** (`MINIMAL`) | **0** (`MISSING` atau `UPF_SUBSTITUTED`) |
| **2. Makanan Pokok** *(Karbohidrat)* | **15** (`FULL`) | **7** (`MINIMAL`) | **0** (`MISSING`) |
| **3. Sayur** | **15** (`FULL`) | **7** (`MINIMAL`) | **0** (`MISSING`) |
| **4. Lauk Nabati** *(Tempe/Tahu/Kacang)* | **10** (`FULL`) | **5** (`MINIMAL`) | **0** (`MISSING`) |
| **5. Buah Segar** *(Non-UPF)* | **10** (`FULL`) | - | **0** (`MISSING` atau `UPF_SUBSTITUTED`) |
| **6. Keselarasan Menu (*Janji vs. Saji*)** | **15** (`MATCH`) | - | **0** (`DOWNGRADED`) |
| **7. Integritas Kuota & Label SE 16/2026 + Alergen** | **10** (`COMPLETE`) | - | **0** (`INCOMPLETE`) |
| **Total Maksimum** | **100** | | |

**Kategori Interpretasi:**
- **85 - 100:** `COMPLIANT` (*Patuh Standar BGN*)
- **70 - 84:** `NEEDS_REVIEW` (*Perlu Evaluasi*)
- **< 70:** `DEVIATION_FLAG` (*Indikasi Deviasi Porsi - Terbuka untuk Klarifikasi SPPG*)

---

## 4. Tamper-Evident SHA-256 Hash-Chain (`src/lib/hashChain.ts`)

Menggunakan **`@noble/hashes/sha2.js`** (berjalan murni di V8 Convex & Browser tanpa dependensi Node):

- Genesis `prevHash`: `"0000000000000000000000000000000000000000000000000000000000000000"` (64 nol).
- Canonical input: `JSON.stringify({ prevHash, eventType, entityType, entityId, actorRole, payloadCanonical, createdAt })` dengan kunci objek diurutkan alfabetis secara rekursif.
- Verifier `verifyAuditChain(entries)` menghitung ulang hash setiap entri secara berurutan dan langsung mengembalikan `{ valid: false, brokenIndex, reason }` bila ada 1 karakter payload atau timestamp yang dimodifikasi mundur.
