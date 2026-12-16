export type FaqCategory = 'ALL' | 'PUBLIC' | 'SPPG' | 'SCHOOL' | 'PRIVACY'

export interface FaqItem {
  readonly id: string
  readonly category: Exclude<FaqCategory, 'ALL'>
  readonly question: string
  readonly answer: string
}

export const FAQ_CATEGORIES: ReadonlyArray<{ value: FaqCategory; label: string }> = [
  { value: 'ALL', label: 'Semua' },
  { value: 'PUBLIC', label: 'Publik' },
  { value: 'SPPG', label: 'Dapur SPPG' },
  { value: 'SCHOOL', label: 'Sekolah' },
  { value: 'PRIVACY', label: 'Privasi' },
]

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'what-is-curvis',
    category: 'PUBLIC',
    question: 'Apa peran Curvis dalam program MBG?',
    answer:
      'Sekolah memakai Curvis untuk memeriksa makanan sebelum disajikan. Warga bisa melihat kesesuaian porsi. Badan Gizi Nasional (BGN) tetap mengelola program melalui sistem internalnya, SIPGN.',
  },
  {
    id: 'what-is-pci',
    category: 'PUBLIC',
    question: 'Apa arti skor PCI di Janji vs. Saji?',
    answer:
      'Skor PCI menunjukkan kesesuaian porsi dengan menu dan lima komponen Isi Piringku. Skor 85–100 berarti sesuai, 70–84 perlu evaluasi, dan di bawah 70 menunjukkan perbedaan komponen porsi.',
  },
  {
    id: 'citizen-report',
    category: 'PUBLIC',
    question: 'Bagaimana cara melapor tanpa nama?',
    answer:
      'Buka Papan Publik, lalu pilih “Buat laporan anonim”. Pilih dapur, sekolah, dan kondisi yang Anda amati. Anda bisa mengirim laporan tanpa masuk akun atau mengisi identitas anak.',
  },
  {
    id: 'neutral-status',
    category: 'PUBLIC',
    question: 'Apa arti status penundaan sementara?',
    answer:
      'Sekolah menunda penyajian selama petugas memeriksa sampel. Pengawas memperbarui status setelah hasil pemeriksaan tersedia.',
  },
  {
    id: 'slhs-gate',
    category: 'SPPG',
    question: 'Kapan dapur bisa menerbitkan QR?',
    answer:
      'Periksa status Sertifikat Laik Higiene Sanitasi (SLHS) di profil dapur. Dapur dapat menerbitkan QR setelah pengawas memverifikasi bahwa sertifikat masih valid.',
  },
  {
    id: 'temp-nonce-sample',
    category: 'SPPG',
    question: 'Mengapa dapur harus mencatat suhu, kode sesi, dan foto sampel?',
    answer:
      'Dapur mencatat suhu makanan saat dikirim dan memotret sampel yang disimpan untuk pemeriksaan lanjutan. Kode sesi berlaku tiga menit dan mengunci waktu selesai masak.',
  },
  {
    id: 'hak-jawab',
    category: 'SPPG',
    question: 'Bagaimana SPPG memberi hak jawab?',
    answer:
      'Buka Kartu QR di portal Dapur SPPG atau pilih pengiriman di Janji vs. Saji. Tulis tanggapan dan tambahkan foto bila perlu. Warga bisa membaca tanggapan di samping data porsi.',
  },
  {
    id: 'sajicheck-offline',
    category: 'SCHOOL',
    question: 'Apakah SajiCheck bisa dilakukan saat internet terputus?',
    answer:
      'SajiCheck dirancang untuk selesai dalam sekitar 15 detik. Saat koneksi terputus, perangkat menyimpan hasil pemeriksaan dan mengirimkannya ketika kembali terhubung.',
  },
  {
    id: 'unilateral-check',
    category: 'SCHOOL',
    question: 'Bagaimana jika kiriman datang tanpa QR?',
    answer:
      'Pilih Cek mandiri di halaman Sekolah. Catat kondisi makanan, ketersediaan label waktu, dan kesesuaian porsi untuk dapur pengirim.',
  },
  {
    id: 'single-anomaly-vs-quorum',
    category: 'SCHOOL',
    question: 'Kapan penundaan berlaku di beberapa sekolah sekaligus?',
    answer:
      'Laporan dari satu sekolah biasanya menunda penyajian di sekolah itu. Penundaan dapat meluas jika jumlah laporan memenuhi ambang yang ditetapkan atau gejala klinis mendapat verifikasi ganda.',
  },
  {
    id: 'zero-child-pii',
    category: 'PRIVACY',
    question: 'Apa saja data siswa yang dicatat?',
    answer:
      'Curvis hanya mencatat jumlah siswa yang terdampak. Hindari wajah anak saat mengambil foto. Perangkat menghapus metadata foto sebelum mengunggahnya.',
  },
  {
    id: 'audit-chain',
    category: 'PRIVACY',
    question: 'Bagaimana cara memeriksa riwayat audit?',
    answer:
      'Di Jejak audit, pilih Verifikasi ulang. Curvis memeriksa hubungan antarcatatan dan menandai ketidaksesuaian jika ada perubahan pada riwayat.',
  },
]

export function filterFaqItems(
  items: readonly FaqItem[],
  category: FaqCategory,
  query: string,
): FaqItem[] {
  const normalizedQuery = query.trim().toLowerCase()
  return items.filter((item) => {
    if (category !== 'ALL' && item.category !== category) {
      return false
    }
    if (!normalizedQuery) {
      return true
    }
    return (
      item.question.toLowerCase().includes(normalizedQuery) ||
      item.answer.toLowerCase().includes(normalizedQuery)
    )
  })
}
