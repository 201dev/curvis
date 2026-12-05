import { useState } from 'react'
import { useQuery } from 'convex/react'
import { MapPin, ShieldCheck } from 'lucide-react'
import { api } from '../../convex/_generated/api'
import { useAuth } from '@/app/authContext'
import { SlhsStatusBadge } from '@/components/StatusBadge'
import { EmptyState, SkeletonCard } from '@/components/ui'
import type { SlhsStatus } from '@/lib/slhs'
import { cn, formatWib } from '@/lib/utils'

const PUBLIC_STATUS_FILTERS: ReadonlyArray<{ value: SlhsStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Semua SPPG' },
  { value: 'VALID', label: 'SLHS Valid' },
  { value: 'SUSPENDED', label: 'Ditangguhkan' },
  { value: 'EXPIRED', label: 'Kedaluwarsa' },
]

export function PublicTransparencyPage() {
  const { isConvexReady, isSandbox } = useAuth()
  const [statusFilter, setStatusFilter] = useState<SlhsStatus | 'ALL'>('ALL')
  const [districtFilter, setDistrictFilter] = useState('')
  const [nowMs] = useState(() => Date.now())

  const kitchens = useQuery(
    api.kitchens.listKitchens,
    isConvexReady
      ? {
          isSandbox,
          slhsStatus: statusFilter === 'ALL' ? undefined : statusFilter,
          district: districtFilter.trim() || undefined,
        }
      : 'skip',
  )

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="space-y-5">
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-safe">
            <ShieldCheck className="h-4 w-4" />
            <span>Papan Transparansi Publik · Akses Terbuka</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-primary sm:text-3xl">
            Kepatuhan SLHS &amp; IKL Dapur SPPG Kota &amp; Kab. Semarang
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">
            Informasi terbuka bagi orang tua, komite sekolah, dan masyarakat mengenai status
            Sertifikat Laik Higiene Sanitasi (SLHS) serta kelengkapan Inspeksi Kesehatan Lingkungan
            (IKL) seluruh dapur SPPG di wilayah layanan.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div className="flex flex-wrap gap-1.5">
              {PUBLIC_STATUS_FILTERS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setStatusFilter(item.value)}
                  className={cn(
                    'min-h-10 rounded-lg px-3 text-xs font-semibold transition',
                    statusFilter === item.value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <input
              type="search"
              aria-label="Filter wilayah Semarang"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              placeholder="Filter kecamatan (Tembalang, Banyumanik, Ungaran...)"
              className="min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm sm:w-80"
            />
          </div>
        </section>

        {!isConvexReady ? (
          <EmptyState
            title="Layanan data sedang tidak terhubung"
            description="Muat ulang halaman beberapa saat lagi untuk menampilkan data kepatuhan SLHS."
          />
        ) : !kitchens ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SkeletonCard lines={4} />
            <SkeletonCard lines={4} />
            <SkeletonCard lines={4} />
          </div>
        ) : kitchens.length === 0 ? (
          <EmptyState
            icon={<MapPin className="h-5 w-5" />}
            title="Tidak ada dapur SPPG yang cocok"
            description="Coba ubah filter status SLHS atau kata kunci kecamatan Semarang."
          />
        ) : (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {kitchens.map((kitchen) => (
              <article
                key={kitchen._id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="tabular-data rounded-md bg-secondary px-2 py-0.5 text-xs font-bold text-primary">
                      {kitchen.kitchenCode}
                    </span>
                    <SlhsStatusBadge
                      status={kitchen.slhsStatus}
                      expiresAt={kitchen.slhsExpiresAt}
                      nowMs={nowMs}
                    />
                  </div>
                  <h2 className="mt-3 text-base font-bold text-primary">{kitchen.name}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>{kitchen.district}</span>
                  </p>

                  <dl className="mt-4 space-y-1.5 rounded-xl border border-border bg-background p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Nomor SLHS</dt>
                      <dd className="tabular-data font-semibold text-primary">
                        {kitchen.slhsNumber}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Berlaku Hingga</dt>
                      <dd className="tabular-data font-semibold text-primary">
                        {formatWib(kitchen.slhsExpiresAt)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Skor IKL</dt>
                      <dd className="tabular-data font-semibold text-primary">
                        {kitchen.iklScore}/5 indikator
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Sekolah Binaan</dt>
                      <dd className="tabular-data font-semibold text-primary">
                        {kitchen.assignedSchoolCount} sekolah
                      </dd>
                    </div>
                  </dl>
                </div>

                {kitchen.latestSlhsReason && (
                  <p className="mt-3 rounded-lg bg-secondary px-3 py-2 text-xs text-muted-foreground">
                    {kitchen.latestSlhsReason}
                  </p>
                )}
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  )
}
