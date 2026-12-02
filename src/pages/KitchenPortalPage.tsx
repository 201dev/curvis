import { useEffect, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import {
  Building2,
  CheckCircle2,
  KeyRound,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatRoleLabel, getConvexErrorMessage, useAuth } from '@/app/authContext'
import {
  IklChecklistGrid,
  PartitionNoticeBar,
  SlhsStatusBadge,
} from '@/components/StatusBadge'
import { getEffectiveSlhsStatus } from '@/lib/slhs'
import { formatWib } from '@/lib/utils'

export function KitchenPortalPage() {
  const {
    isConvexReady,
    sessionToken,
    user,
    isLoadingUser,
    isSandbox,
    setIsSandbox,
    switchSandboxRole,
  } = useAuth()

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

  const sandboxKitchens = useQuery(
    api.kitchens.listKitchens,
    isConvexReady && isSandbox && !isOperator ? { isSandbox: true } : 'skip',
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
      const message = `Gerbang SLHS Server LOLOS (${res.kitchenCode} · ${res.slhsNumber}). Form penerbitan Batch Passport & Nonce siap pada S1-E4.`
      setGateProbeResult({ gateKey: currentGateKey, kind: 'allowed', message })
      toast.success(message)
    } catch (err) {
      const message = getConvexErrorMessage(
        err,
        'Penerbitan Batch QR ditolak oleh server (HTTP 403).',
      )
      setGateProbeResult({ gateKey: currentGateKey, kind: 'blocked', message })
      toast.error(message)
    } finally {
      setCheckingGate(false)
    }
  }

  async function handleQuickOperatorSandbox(kitchenId: Id<'sppgKitchens'>, label: string) {
    try {
      await switchSandboxRole({ role: 'sppg_operator', kitchenId })
      toast.success(`Masuk sebagai Operator ${label}.`)
    } catch (err) {
      toast.error(getConvexErrorMessage(err, 'Gagal berpindah ke akun SPPG Sandbox.'))
    }
  }

  return (
    <main className="site-container py-6 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <PartitionNoticeBar
          isSandbox={isSandbox}
          onToggle={setIsSandbox}
          lockedBySession={Boolean(user)}
        />

        {!isConvexReady ? (
          <div className="rounded-2xl border border-caution-border bg-caution-bg p-6 text-sm text-caution">
            Convex belum terhubung (`VITE_CONVEX_URL` kosong). Jalankan <code>bunx convex dev</code>{' '}
            untuk mengaktifkan Portal Dapur SPPG real-time.
          </div>
        ) : isLoadingUser ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Memverifikasi sesi Operator SPPG...
          </div>
        ) : !isOperator ? (
          <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-safe">
              Portal Dapur SPPG · F1 Binary SLHS Gate
            </p>
            <h1 className="mt-1.5 text-2xl font-bold text-primary">
              Masuk sebagai Operator SPPG untuk Mengakses Gerbang Batch QR
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {user
                ? `Sesi aktif Anda saat ini adalah ${formatRoleLabel(user.role)} (${user.entityCode}). Portal ini dikunci oleh RBAC server khusus untuk peran sppg_operator.`
                : 'Setiap akun Operator SPPG terikat pada satu entitas dapur (ownership check server) dan berlangganan status SLHS secara real-time.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/masuk?tab=sppg"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
              >
                <KeyRound className="h-4 w-4" />
                <span>Masuk Operator SPPG</span>
              </Link>
              {!isSandbox && (
                <button
                  type="button"
                  onClick={() => setIsSandbox(true)}
                  className="min-h-11 rounded-xl border border-caution-border bg-caution-bg px-4 text-sm font-semibold text-caution"
                >
                  Coba Mode Sandbox (1-Klik)
                </button>
              )}
            </div>

            {isSandbox && sandboxKitchens && sandboxKitchens.length > 0 && (
              <div className="mt-6 border-t border-border pt-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Pilih Dapur Sandbox (1-Klik Masuk)
                </p>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {sandboxKitchens.map((kitchen) => (
                    <button
                      key={kitchen._id}
                      type="button"
                      onClick={() => void handleQuickOperatorSandbox(kitchen._id, kitchen.name)}
                      className="rounded-xl border border-border bg-background p-3.5 text-left transition hover:border-primary/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="tabular-data text-xs font-bold text-primary">
                          {kitchen.kitchenCode}
                        </span>
                        <SlhsStatusBadge
                          status={kitchen.slhsStatus}
                          expiresAt={kitchen.slhsExpiresAt}
                          nowMs={nowMs}
                        />
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-primary">{kitchen.name}</p>
                      <p className="text-xs text-muted-foreground">{kitchen.district}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : !gateData ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Memuat status Gerbang SLHS dapur Anda secara real-time...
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
                          <span className="tabular-data rounded-md bg-critical px-2.5 py-0.5 text-xs font-bold text-white">
                            HARD-LOCK AKTIF · HTTP 403
                          </span>
                          <SlhsStatusBadge
                            status={kitchen.slhsStatus}
                            expiresAt={kitchen.slhsExpiresAt}
                            nowMs={nowMs}
                          />
                        </div>
                        <h1 className="text-xl font-bold text-critical sm:text-2xl">
                          Penerbitan Batch QR Diblokir — Status SLHS Tidak Valid
                        </h1>
                        <p className="text-sm text-foreground">
                          Sesuai <strong>Perbadan BGN No. 4/2026</strong> dan{' '}
                          <strong>SE Kemenkes HK.02.02/C.I/4202/2025</strong>, dapur dengan status{' '}
                          <strong className="tabular-data">{effectiveStatus}</strong> tidak
                          diizinkan menerbitkan Batch Passport baru hingga regulator memperbarui
                          verifikasi SLHS menjadi <strong className="text-safe">VALID</strong>.
                        </p>
                        <div className="rounded-xl border border-critical-border bg-card p-3.5 text-xs">
                          <p className="font-semibold text-primary">
                            Catatan Regulator Terakhir:
                          </p>
                          <p className="mt-1 text-foreground">
                            {kitchen.latestSlhsReason ??
                              'Status sertifikat SLHS tidak aktif atau telah melewati masa berlaku.'}
                          </p>
                          {kitchen.latestSlhsUpdatedAt && (
                            <p className="tabular-data mt-1 text-muted-foreground">
                              Dicatat pada {formatWib(kitchen.latestSlhsUpdatedAt)} · Sertifikat{' '}
                              {kitchen.slhsNumber}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                ) : (
                  <section className="rounded-2xl border border-safe-border bg-safe-bg p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-safe text-white">
                          <ShieldCheck className="h-6 w-6" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tabular-data rounded-md bg-safe px-2.5 py-0.5 text-xs font-bold text-white">
                              GERBANG SLHS LOLOS
                            </span>
                            <SlhsStatusBadge
                              status={kitchen.slhsStatus}
                              expiresAt={kitchen.slhsExpiresAt}
                              nowMs={nowMs}
                            />
                          </div>
                          <h1 className="mt-1.5 text-xl font-bold text-primary sm:text-2xl">
                            {kitchen.name} Siap Menerbitkan Batch QR
                          </h1>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Sertifikat <strong className="tabular-data">{kitchen.slhsNumber}</strong>{' '}
                            aktif hingga{' '}
                            <strong className="tabular-data">
                              {formatWib(kitchen.slhsExpiresAt)}
                            </strong>
                            . Sinkronisasi status real-time aktif tanpa reload.
                          </p>
                        </div>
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
                        Penerbitan Batch Passport &amp; QR Sekolah
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {isGateBlocked
                          ? 'Tombol dikunci otomatis mengikuti status SLHS real-time dari Command Center Regulator.'
                          : 'Gerbang kepatuhan biner terpenuhi. Verifikasi server siap untuk segel Batch Passport.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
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
                            ? 'Terbitkan Batch QR (Terkunci SLHS)'
                            : checkingGate
                              ? 'Memverifikasi Gerbang Server...'
                              : 'Terbitkan Batch QR'}
                        </span>
                      </button>

                      {isGateBlocked && (
                        <button
                          type="button"
                          disabled={checkingGate}
                          onClick={() => void handleCheckServerGate()}
                          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-critical-border bg-card px-4 text-xs font-semibold text-critical hover:bg-critical-bg disabled:opacity-50"
                        >
                          <ShieldAlert className="h-4 w-4" />
                          <span>Uji Tolak Server (HTTP 403)</span>
                        </button>
                      )}
                    </div>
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
                      Status Checklist IKL Dapur ({kitchen.iklScore}/5)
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
                    <span>Daftar Sekolah Penerima Terikat ({assignedSchools.length})</span>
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
                          {school.educationTier === 'SMALL_13K' ? 'Porsi Kecil Rp13k' : 'Porsi Besar Rp15k'}{' '}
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
