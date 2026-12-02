# Design System - Curvis (Anti-Template & Best Visual Aesthetics)

**Bobot Penilaian:** Desain UI/UX & Estetika Visual = **25%** + Nominasi ***Best Visual Aesthetics***.  
**Aturan Keras Rulebook (G.5):** **Dilarang menggunakan template atau website builder.** Seluruh token visual dan komponen UI **Curvis** dibangun kustom di atas Tailwind CSS v4 + Radix UI primitives.

---

## 1. Arah Visual (*Own-World*)

Curvis menggabungkan dua karakter fungsional yang saling melengkapi:
1. ***High-Trust Civic Editorial*** (Landing, Papan Transparansi Publik, Komparator *Janji vs. Saji*, Dossier PDF):
   - Latar kertas hangat *Warm Porcelain* (`#FAF9F6`), kartu putih bersih bertepi halus `1px`, kontras tinta tajam, terasa seperti jurnalisme data sipil yang berwibawa dan dapat dipercaya orang tua.
2. ***Mission-Critical Operational Command*** (Dapur SPPG, Mobile PWA *SajiCheck*, *Command Center* & *Blast-Radius Graph*):
   - Hierarki angka monospaced tegas, warna sinyal HACCP yang tidak ambigu, dan **Full-Screen Crimson Hold Overlay** yang mustahil terlewat saat darurat di selasar sekolah.

**Anti-Pattern yang Dilarang:** Template admin dashboard generik, gradien neon ungu/gelap dekoratif, atau form panjang bertumpuk.

---

## 2. Semantic Color Tokens (`src/index.css`)

| Token | Nilai | Makna Fungsional (WCAG AA ≥4,5:1) |
| :--- | :---: | :--- |
| `--civic-navy` (Primary) | `#0F2942` | Otoritas tata kelola publik, navigasi utama, CTA primer (juga selaras halus dengan tema laut dalam Techcomfest). |
| `--civic-paper` (Background) | `#FAF9F6` | Permukaan baca editorial yang hangat & bebas silau di luar ruangan. |
| `--civic-ink` (Foreground) | `#111827` | Teks utama kontras tinggi. |
| `--safe-emerald` | `#0E7C5B` / `#ECFDF5` | SLHS `VALID`, HACCP `<2 jam`, PCI ≥85, rantai SHA-256 terverifikasi. |
| `--caution-amber` | `#B45309` / `#FFFBEB` | *Warning Window* (2-4j ambient / <1j >32°C), `LOCAL_HOLD`, PCI 70-84, butuh klarifikasi SPPG. |
| `--critical-crimson` | `#C81E1E` / `#FEF2F2` | `PRECAUTIONARY_HOLD` (*Hold & Inspect*), `AUTO_HOLD_EXPIRED`, `OFFICIAL_RECALL_CLASS_I`, SLHS `SUSPENDED`. |

---

## 3. Tipografi & Keterbacaan Data

- **Display & UI Body:** `Plus Jakarta Sans Variable` (`@fontsource-variable/plus-jakarta-sans`) - tajam untuk teks Bahasa Indonesia di ponsel 375px maupun proyektor ruang final Polines.
- **Angka Waktu, Rupiah, PCI, & Hash:** `JetBrains Mono Variable` (`@fontsource-variable/jetbrains-mono`) **WAJIB** dengan `font-variant-numeric: tabular-nums` agar hitung mundur `03:42:18` tidak bergeser setiap detik dan selisih pagu `Rp10.000` terbaca presisi.

---

## 4. Aturan Interaksi & Responsivitas

- **Ponsel Guru UKS (`360px-430px`):**
  - *One-handed layout*, seluruh tombol keputusan minimal `48×48px` (standar aksesibilitas ≥44px).
  - *Exception-first* **SajiCheck 15 detik:** 6 cek keamanan dan 5 chip komponen PCI default `PASS / Ada`; guru hanya mengetuk saat ada penyimpangan.
  - *HACCP Golden-Hour Gauge* terkunci (*sticky*) di bagian atas selama inspeksi.
- **Desktop Pengawas & Publik (`≥1024px`):**
  - *Split-screen* sinkron antara Peta SPPG Semarang + Panel *Janji vs. Saji* + *Live Blast-Radius Recall Graph*.
- **Aksesibilitas Wajib:** `focus-visible` jelas, `prefers-reduced-motion` dihormati, label eksplisit untuk semua input & status (warna selalu didampingi ikon dan teks status - ramah buta warna).

---

## 5. Aturan Copy & Presentasi Website Jadi (*Production-Ready Civic UI*)

1. **Bebas Label Mode Uji, Sandbox & AI:** Antarmuka web utama tidak boleh menampilkan banner "Mode Simulasi", "Mode Uji", "Evaluasi Sistem", tombol isi cepat akun demo, atau penyebutan/branding AI di mana pun.
2. **Bebas Kode Internal & Jargon Developer:** Dilarang menampilkan kode fitur (`F1`–`F6`, `S1-E*`, `Sprint`), nama lomba (`TECHCOMFEST`), status backend (`Convex terhubung`), atau istilah teknis (`HTTP 403`, `PBKDF2`, `isSandbox=true`) di copy pengguna.
3. **Pesan Error Bahasa Manusia:** Setiap alert/toast error hanya menampilkan kalimat Bahasa Indonesia yang ramah dan jelas (mis. *"Email atau kata sandi tidak valid."*), tanpa prefix kode error mentah seperti `[INVALID_CREDENTIALS]` atau `[FORBIDDEN]`.
4. **Nama Entitas Natural + Disclaimer Halus di Footer:** Nama SPPG, sekolah, dan menu ditampilkan natural tanpa imbuhan `(Data Simulasi)` / `(Sandbox)` di tiap kartu; penanda data simulasi cukup ditulis rapi 1 baris di footer global (`SiteFooter`).
