import { useState } from 'react'
import { ArrowRight, ChevronDown, HelpCircle, Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { TouchButton } from '@/components/ui'

type FaqCategory = 'ALL' | 'PUBLIC' | 'SPPG' | 'SCHOOL' | 'PRIVACY'

interface FaqItem {
  readonly id: string
  readonly category: Exclude<FaqCategory, 'ALL'>
  readonly question: string
  readonly answer: string
}

const CATEGORIES: ReadonlyArray<{ value: FaqCategory; label: string }> = [
  { value: 'ALL', label: 'Semua' },
  { value: 'PUBLIC', label: 'Publik' },
  { value: 'SPPG', label: 'Dapur SPPG' },
  { value: 'SCHOOL', label: 'Sekolah' },
  { value: 'PRIVACY', label: 'Privasi' },
]

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'what-is-curvis',
    category: 'PUBLIC',
    question: 'Apa itu Curvis dan apakah menggantikan sistem internal BGN?',
    answer:
      'Curvis adalah pendamping gerbang keamanan pangan pra-konsumsi dan papan transparansi porsi untuk Program Makan Bergizi Gratis (MBG). Curvis tidak menggantikan sistem manajemen internal pemerintah (SIPGN), melainkan fokus pada verifikasi sebelum makanan disajikan ke siswa dan keterbukaan informasi bagi warga.',
  },
  {
    id: 'what-is-pci',
    category: 'PUBLIC',
    question: 'Apa arti skor PCI (0–100) pada halaman Janji vs. Saji?',
    answer:
      'Skor PCI (Portion Compliance Index) mengukur kesesuaian porsi yang diterima sekolah terhadap standar 5 komponen Isi Piringku (lauk hewani, makanan pokok, sayur, lauk nabati, buah segar), kesesuaian dengan menu rencana dapur, serta kelengkapan kuota dan label waktu. Skor 85–100 berarti patuh standar, 70–84 perlu evaluasi, dan di bawah 70 menandakan deviasi komponen porsi.',
  },
  {
    id: 'citizen-report',
    category: 'PUBLIC',
    question: 'Bagaimana cara orang tua atau warga melaporkan temuan porsi atau aroma makanan?',
    answer:
      'Buka halaman Papan Transparansi (/transparansi) lalu tekan tombol "Buat laporan anonim". Anda tidak perlu masuk akun dan tidak diminta mengisi nama, nomor telepon, atau identitas anak. Pilih dapur, sekolah, dan kategori pengamatan objektif yang tersedia agar dapat ditinjau oleh UKS dan pengawas.',
  },
  {
    id: 'neutral-status',
    category: 'PUBLIC',
    question: 'Mengapa status penundaan di Papan Publik menggunakan bahasa yang netral?',
    answer:
      'Status "Penundaan Sementara — Menunggu Verifikasi Sampel" dipakai untuk melindungi siswa tanpa menimbulkan kepanikan atau tuduhan sebelum pemeriksaan sampel resmi oleh Dinkes/BPOM selesai. Jika hasil verifikasi aman, status diperbarui menjadi Terklarifikasi.',
  },
  {
    id: 'slhs-gate',
    category: 'SPPG',
    question: 'Mengapa dapur SPPG tidak dapat menerbitkan Batch Passport saat SLHS tidak valid?',
    answer:
      'Sesuai ketentuan sertifikasi laik higiene sanitasi, Curvis menerapkan kunci otomatis di server: dapur dengan status SLHS Kedaluwarsa, Ditangguhkan, atau Belum Terverifikasi tidak diizinkan menerbitkan kode QR pengiriman hingga pengawas memverifikasi status SLHS kembali Valid.',
  },
  {
    id: 'temp-nonce-sample',
    category: 'SPPG',
    question: 'Mengapa dapur wajib mengisi suhu ≥60°C, kode sesi 4 digit, dan foto Bank Sampel 2×24 jam?',
    answer:
      'Suhu keluar minimal 60°C mencegah makanan masuk ke zona bahaya pertumbuhan bakteri. Kode sesi 4 digit (berlaku 3 menit) mengunci waktu selesai masak langsung dari jam server agar tidak bisa dimundurkan, sementara Bank Sampel 2×24 jam (<5°C) menjadi bukti uji laboratorium jika ditemukan anomali di sekolah.',
  },
  {
    id: 'hak-jawab',
    category: 'SPPG',
    question: 'Bagaimana dapur SPPG menyampaikan klarifikasi atau Hak Jawab resmi?',
    answer:
      'Operator SPPG dapat mengirim Hak Jawab melalui tab Kartu QR di portal /dapur atau langsung pada kartu batch miliknya di halaman Janji vs. Saji. Klarifikasi dan foto pendukung (opsional) langsung tampil terbuka sejajar dengan data porsi dan tercatat di riwayat audit.',
  },
  {
    id: 'sajicheck-offline',
    category: 'SCHOOL',
    question: 'Berapa lama pemeriksaan SajiCheck di sekolah dan bagaimana jika internet terputus?',
    answer:
      'Formulir SajiCheck dirancang selesai dalam sekitar 15 detik dengan pilihan cepat. Jika perangkat sedang luring, laporan otomatis disimpan di antrean lokal browser dan langsung dikirim begitu koneksi internet kembali.',
  },
  {
    id: 'unilateral-check',
    category: 'SCHOOL',
    question: 'Bagaimana jika makanan datang tanpa kartu QR Curvis?',
    answer:
      'PIC Sekolah tetap dapat melakukan pemeriksaan melalui tab "Cek mandiri" di halaman /sekolah. Sistem akan mencatat kondisi keamanan makanan, ketiadaan label waktu (bila ada), serta skor PCI untuk dapur mitra sekolah tersebut.',
  },
  {
    id: 'single-anomaly-vs-quorum',
    category: 'SCHOOL',
    question: 'Apakah laporan anomali dari 1 sekolah langsung menghentikan distribusi ke semua sekolah?',
    answer:
      'Tidak untuk keluhan organoleptik tunggal. Laporan dari 1 sekolah mengaktifkan penahanan lokal dan pengingat pemeriksaan prioritas secara internal ke sekolah serumpun tanpa memicu kepanikan massal. Penundaan Distribusi Sementara ke seluruh sekolah aktif jika kuorum sekolah penerima terpenuhi atau ada laporan gejala klinis dengan verifikasi ganda Kepala Sekolah/Puskesmas.',
  },
  {
    id: 'zero-child-pii',
    category: 'PRIVACY',
    question: 'Apakah Curvis menyimpan identitas pribadi siswa atau foto wajah anak?',
    answer:
      'Tidak. Curvis menerapkan prinsip Zero-Child-PII sesuai UU PDP No. 27/2022: tidak ada kolom nama, NISN, NIK, atau tanggal lahir siswa. Untuk gejala klinis hanya angka agregat yang dicatat, metadata EXIF/GPS foto dihapus otomatis di perangkat, dan tersedia Kuas Blur Privasi sebelum unggah.',
  },
  {
    id: 'audit-chain',
    category: 'PRIVACY',
    question: 'Bagaimana Curvis menjaga agar riwayat status dan audit tidak bisa diubah diam-diam?',
    answer:
      'Setiap perubahan penting—seperti pembaruan SLHS, segel batch, hasil SajiCheck, penundaan distribusi, hingga Hak Jawab—ditulis ke log audit berantai SHA-256 dalam transaksi yang sama. Jika ada satu catatan yang diubah di luar alur resmi, verifikasi rantai hash akan langsung mendeteksi ketidaksesuaiannya.',
  },
]

export function FaqPage() {
  const [category, setCategory] = useState<FaqCategory>('ALL')

  const visibleItems =
    category === 'ALL'
      ? FAQ_ITEMS
      : FAQ_ITEMS.filter((item) => item.category === category)

  return (
    <main className="site-container py-6 sm:py-10">
      <div className="mx-auto max-w-4xl space-y-6 sm:space-y-8">
        {/* Hero */}
        <section className="portal-panel p-5 sm:p-8">
          <div className="flex flex-col-reverse items-center justify-between gap-5 sm:flex-row">
            <div className="min-w-0 flex-1 space-y-2.5 text-center sm:text-left">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-curvis-sky-end px-3 py-1 text-xs font-bold text-curvis-blue-deep">
                <HelpCircle className="size-3.5" aria-hidden="true" />
                <span>Pusat Bantuan</span>
              </p>
              <h1 className="portal-title">Pertanyaan yang sering diajukan</h1>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Jawaban singkat seputar cara kerja Curvis, standar keamanan pangan, skor porsi PCI,
                hingga perlindungan privasi anak.
              </p>
            </div>
            <img
              src="/illustrations/vico-think.svg"
              alt="Maskot Vico menjawab pertanyaan seputar layanan Curvis"
              width={180}
              height={180}
              className="w-32 shrink-0 sm:w-44"
            />
          </div>
        </section>

        {/* Category Filter */}
        <div className="portal-tabs" role="group" aria-label="Kategori pertanyaan">
          {CATEGORIES.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={category === item.value}
              onClick={() => setCategory(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* FAQ Accordion List */}
        <section aria-label="Daftar pertanyaan umum" className="space-y-3">
          {visibleItems.map((item, idx) => (
            <details
              key={item.id}
              open={idx === 0}
              className="portal-panel group px-4 sm:px-6"
            >
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 text-left text-sm font-extrabold text-primary sm:text-base [&::-webkit-details-marker]:hidden">
                <span>{item.question}</span>
                <ChevronDown
                  className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="border-t border-border py-3.5 text-sm leading-relaxed text-muted-foreground">
                {item.answer}
              </div>
            </details>
          ))}
        </section>

        {/* Bottom CTA */}
        <section className="portal-panel flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-primary">
              Ingin memahami alur lengkap dan rujukan kepatuhannya?
            </h2>
            <p className="text-sm text-muted-foreground">
              Pelajari prinsip kerja Curvis atau langsung pantau data distribusi di Papan Publik.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <TouchButton asChild variant="secondary">
              <Link to="/tentang">
                <Info className="size-4" aria-hidden="true" />
                <span>Tentang Curvis</span>
              </Link>
            </TouchButton>
            <TouchButton asChild variant="primary">
              <Link to="/transparansi">
                <span>Papan Publik</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </TouchButton>
          </div>
        </section>
      </div>
    </main>
  )
}
