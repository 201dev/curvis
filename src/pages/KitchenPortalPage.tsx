import { useEffect, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import {
  Building2,
  CheckCircle2,
  KeyRound,
  Lock,
  QrCode,
  ShieldBan,
  ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import { formatRoleLabel, getConvexErrorMessage, useAuth } from '@/app/authContext'
import { IklChecklistGrid, SlhsStatusBadge } from '@/components/StatusBadge'
import { getEffectiveSlhsStatus } from '@/lib/slhs'
import { formatWib } from '@/lib/utils'

export function KitchenPortalPage() {
  const { isConvexReady, sessionToken, user, isLoadingUser } = useAuth()

  const [nowMs, setNowMs] = useState(() => Date.now())
  const [checkingGate, setCheckingGate] = useState(false)
  const [gateProbeResult, setGateProbeResult] = useState<{
    gateKey: string
    kind: 'allowed' | 'blocked'
    message: string
  } | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const isOperator = user?.role === 'sppg_operator' && Boolean(sessionToken)

  const gateData = useQuery(
    api.kitchens.getMyKitchenGateStatus,
    isConvexReady && isOperator && sessionToken ? { sessionToken } : 'skip',
  )

  const checkGateMutation = useMutation(api.kitchens.checkBatchCreationGate)
  const currentGateKey = gateData
    ? `${gateData.kitchen._id}:${gateData.kitchen.slhsStatus}:${gateData.kitchen.slhsExpiresAt}`
    : ''
  const visibleGateProbe =
    gateProbeResult && gateProbeResult.gateKey === currentGateKey ? gateProbeResult : null

  async function handleCheckServerGate() {
    if (!sessionToken || !gateData) return
    setCheckingGate(true)
    try {
      const res = await checkGateMutation({
        sessionToken,
        kitchenId: gateData.kitchen._id,
      })
      const message = `Kepatuhan SLHS ${res.kitchenCode} (${res.slhsNumber}) terverifikasi aktif. Dapur siap menerbitkan Batch Passport.`
      setGateProbeResult({ gateKey: currentGateKey, kind: 'allowed', message })
      toast.success(message)
    } catch (err) {
      const message = getConvexErrorMessage(
        err,
        'Penerbitan Batch QR ditolak karena status SLHS tidak valid.',
      )
      setGateProbeResult({ gateKey: currentGateKey, kind: 'blocked', message })
      toast.error(message)
    } finally {
      setCheckingGate(false)
    }
  }

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-5">
        {!isConvexReady ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Layanan data sedang tidak terhubung. Muat ulang halaman beberapa saat lagi.
          </div>
        ) : isLoadingUser ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Memuat profil dapur SPPG...
          </div>
        ) : !isOperator ? (
          <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-safe">
              Portal Dapur SPPG
            </p>
            <h1 className="mt-1.5 text-2xl font-bold text-primary">
              Masuk sebagai Operator SPPG
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {user
                ? `Anda sedang masuk sebagai ${formatRoleLabel(user.role)} (${user.entityCode}). Halaman ini dikhususkan bagi akun Operator Dapur SPPG.`
                : 'Kelola kepatuhan SLHS, checklist inspeksi kesehatan lingkungan, dan penerbitan Batch QR pengiriman ke sekolah binaan.'}
            </p>
            <div className="mt-5">
              <Link
                to="/masuk?tab=sppg"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
              >
                <KeyRound className="h-4 w-4" />
                <span>Masuk Operator SPPG</span>
              </Link>
            </div>
          </section>
        ) : !gateData ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Memuat status sertifikasi SLHS dapur Anda...
          </div>
        ) : (
          (() => {
            const { kitchen, assignedSchools } = gateData
            const effectiveStatus = getEffectiveSlhsStatus(
              kitchen.slhsStatus,
              kitchen.slhsExpiresAt,
              nowMs,
            )
            const isGateBlocked = effectiveStatus !== 'VALID'

            return (
              <>
                {isGateBlocked ? (
                  <section
                    role="alert"
                    aria-live="assertive"
                    className="rounded-2xl border-2 border-critical bg-critical-bg p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-critical text-white">
                        <ShieldBan className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <SlhsStatusBadge
                            status={kitchen.slhsStatus}
                            expiresAt={kitchen.slhsExpiresAt}
                            nowMs={nowMs}
                          />
                        </div>
                        <h1 className="text-xl font-bold text-critical sm:text-2xl">
                          Penerbitan Batch QR Dihentikan Sementara
                        </h1>
                        <p className="text-sm text-foreground">
                          Sesuai <strong>Perbadan BGN No. 4/2026</strong> dan{' '}
                          <strong>SE Kemenkes HK.02.02/C.I/4202/2025</strong>, dapur dengan status
                          SLHS <strong className="tabular-data">{effectiveStatus}</strong> tidak
                          diizinkan menerbitkan Batch Passport baru hingga status SLHS kembali
                          terverifikasi <strong className="text-safe">VALID</strong>.
                        </p>
                        <div className="rounded-xl border border-critical-border bg-card p-3.5 text-xs">
                          <p className="font-semibold text-primary">Catatan Pengawas Terakhir:</p>
                          <p className="mt-1 text-foreground">
                            {kitchen.latestSlhsReason ??
                              'Status sertifikat SLHS tidak aktif atau telah melewati masa berlaku.'}
                          </p>
                          {kitchen.latestSlhsUpdatedAt && (
                            <p className="tabular-data mt-1 text-muted-foreground">
                              Diperbarui pada {formatWib(kitchen.latestSlhsUpdatedAt)} · Sertifikat{' '}
                              {kitchen.slhsNumber}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                ) : (
                  <section className="rounded-2xl border border-safe-border bg-safe-bg p-5 sm:p-6">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-safe text-white">
                        <ShieldCheck className="h-6 w-6" />
                      </div>
                      <div>
                        <SlhsStatusBadge
                          status={kitchen.slhsStatus}
                          expiresAt={kitchen.slhsExpiresAt}
                          nowMs={nowMs}
                        />
                        <h1 className="mt-1.5 text-xl font-bold text-primary sm:text-2xl">
                          {kitchen.name} Siap Beroperasi
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Sertifikat <strong className="tabular-data">{kitchen.slhsNumber}</strong>{' '}
                          berlaku hingga{' '}
                          <strong className="tabular-data">
                            {formatWib(kitchen.slhsExpiresAt)}
                          </strong>
                          .
                        </p>
                      </div>
                    </div>
                  </section>
                )}

                <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="tabular-data text-xs font-semibold text-muted-foreground">
                        {kitchen.kitchenCode} · {kitchen.district}
                      </p>
                      <h2 className="mt-0.5 text-lg font-bold text-primary">
                        Penerbitan Batch Passport &amp; QR Pengiriman
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {isGateBlocked
                          ? 'Akses penerbitan batch dikunci otomatis hingga verifikasi SLHS selesai.'
                          : 'Kepatuhan SLHS terpenuhi untuk segel kloter masak dan distribusi sekolah.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isGateBlocked || checkingGate}
                      aria-disabled={isGateBlocked}
                      onClick={() => void handleCheckServerGate()}
                      className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:opacity-95 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                    >
                      {isGateBlocked ? (
                        <Lock className="h-4 w-4 text-critical" />
                      ) : (
                        <QrCode className="h-4 w-4" />
                      )}
                      <span>
                        {isGateBlocked
                          ? 'Terbitkan Batch QR (Terkunci)'
                          : checkingGate
                            ? 'Memverifikasi SLHS...'
                            : 'Terbitkan Batch QR'}
                      </span>
                    </button>
                  </div>

                  {visibleGateProbe && (
                    <div
                      role="status"
                      className={
                        visibleGateProbe.kind === 'allowed'
                          ? 'mt-4 flex items-start gap-2 rounded-xl border border-safe-border bg-safe-bg p-3.5 text-sm text-safe'
                          : 'mt-4 flex items-start gap-2 rounded-xl border border-critical-border bg-critical-bg p-3.5 text-sm text-critical'
                      }
                    >
                      {visibleGateProbe.kind === 'allowed' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      ) : (
                        <ShieldBan className="mt-0.5 h-4 w-4 shrink-0" />
                      )}
                      <span>{visibleGateProbe.message}</span>
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-base font-bold text-primary">
                      Checklist Inspeksi Kesehatan Lingkungan ({kitchen.iklScore}/5)
                    </h2>
                    <span className="tabular-data text-xs text-muted-foreground">
                      Kapasitas {kitchen.dailyCapacity} porsi/hari
                    </span>
                  </div>
                  <IklChecklistGrid checklist={kitchen.iklChecklist} />
                </section>

                <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                  <h2 className="flex items-center gap-2 text-base font-bold text-primary">
                    <Building2 className="h-4 w-4" />
                    <span>Sekolah Penerima Terdaftar ({assignedSchools.length})</span>
                  </h2>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                    {assignedSchools.map((school) => (
                      <div
                        key={school._id}
                        className="rounded-xl border border-border bg-background p-3.5 text-sm"
                      >
                        <p className="tabular-data text-xs font-semibold text-muted-foreground">
                          NPSN {school.npsn}
                        </p>
                        <p className="mt-1 font-semibold text-primary">{school.name}</p>
                        <p className="tabular-data mt-1.5 text-xs text-muted-foreground">
                          {school.educationTier === 'SMALL_13K'
                            ? 'Porsi Kecil Rp13.000'
                            : 'Porsi Besar Rp15.000'}{' '}
                          · {school.studentCount} siswa
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )
          })()
        )}
      </div>
    </main>
  )
}
