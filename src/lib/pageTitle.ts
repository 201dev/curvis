const PAGE_TITLES: ReadonlyArray<readonly [prefix: string, title: string]> = [
  ['/masuk', 'Masuk'],
  ['/transparansi', 'Publik'],
  ['/dapur', 'Dapur SPPG'],
  ['/sekolah', 'Sekolah'],
  ['/scan', 'Pemindaian Batch'],
  ['/pengawas', 'Pengawas'],
]

/** "Curvis" di landing, "Curvis - <halaman>" di halaman lain. */
export function getPageTitle(pathname: string): string {
  if (pathname === '/') return 'Curvis'
  const match = PAGE_TITLES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  return `Curvis - ${match ? match[1] : 'Halaman Tidak Ditemukan'}`
}
