import { useMemo, useState, type FormEvent } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import { useQuery } from 'convex/react'
import {
  ArrowRight,
  FlaskConical,
  KeyRound,
  School,
  ShieldCheck,
  ShieldUser,
  Utensils,
} from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import {
  formatRoleLabel,
  getConvexErrorMessage,
  useAuth,
  type UserRole,
} from '@/app/authContext'
import { PartitionNoticeBar, SlhsStatusBadge } from '@/components/StatusBadge'

type LoginTab = 'sppg' | 'school' | 'regulator'

function normalizeTab(raw: string | null): LoginTab {
  if (raw === 'school' || raw === 'regulator') return raw
  return 'sppg'
}

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    isConvexReady,
    user,
    isSandbox,
    setIsSandbox,
    login,
    loginSchoolPic,
    switchSandboxRole,
    logout,
  } = useAuth()

  const activeTab = normalizeTab(searchParams.get('tab'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('')
  const [schoolPin, setSchoolPin] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [nowMs] = useState(() => Date.now())

  const schools = useQuery(
    api.auth.listLoginSchools,
    isConvexReady ? { isSandbox } : 'skip',
  )

  const sandboxKitchens = useQuery(
    api.kitchens.listKitchens,
    isConvexReady && isSandbox ? { isSandbox: true } : 'skip',
  )

  const effectiveSchoolId = useMemo(() => {
    if (!schools || schools.length === 0) return ''
    return schools.some((s) => s._id === selectedSchoolId) ? selectedSchoolId : schools[0]._id
  }, [schools, selectedSchoolId])

  function handleTabChange(nextTab: string) {
    setErrorMessage(null)
    setSearchParams({ tab: nextTab })
  }

  function routeForRole(role: UserRole): string {
    if (role === 'sppg_operator') return '/dapur'
    if (role === 'school_pic') return '/sekolah'
    return '/pengawas'
  }

  async function handleEmailLogin(event: FormEvent, expectedRole: 'sppg_operator' | 'regulator_auditor') {
    event.preventDefault()
    setErrorMessage(null)
    setSubmitting(true)
    try {
      const authed = await login({ email, password, expectedRole })
      toast.success(`Masuk sebagai ${formatRoleLabel(authed.role)} (${authed.entityCode}).`)
      navigate(routeForRole(authed.role))
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal masuk. Periksa kembali kredensial Anda.')
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSchoolPicLogin(event: FormEvent) {
    event.preventDefault()
    if (!effectiveSchoolId) {
      setErrorMessage('Pilih sekolah terlebih dahulu.')
      return
    }
    setErrorMessage(null)
    setSubmitting(true)
    try {
      const authed = await loginSchoolPic({
        schoolId: effectiveSchoolId as Id<'schools'>,
        pin: schoolPin,
      })
      toast.success(`Masuk sebagai PIC ${authed.schoolName ?? authed.entityCode}.`)
      navigate('/sekolah')
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'PIN PIC Sekolah tidak cocok.')
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSandboxSwitch(
    role: UserRole,
    opts?: { kitchenId?: Id<'sppgKitchens'>; schoolId?: Id<'schools'> },
  ) {
    setErrorMessage(null)
    setSubmitting(true)
    try {
      const authed = await switchSandboxRole({ role, ...opts })
      toast.success(`Sandbox aktif: ${formatRoleLabel(authed.role)} (${authed.entityCode}).`)
      navigate(routeForRole(authed.role))
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'Gagal berpindah peran Sandbox.')
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const emailPrefix = isSandbox ? 'sandbox-' : ''

  return (
    <main className="site-container py-6 sm:py-10">
      <div className="mx-auto max-w-5xl space-y-5">
        <PartitionNoticeBar
          isSandbox={isSandbox}
          onToggle={setIsSandbox}
          lockedBySession={Boolean(user)}
        />

        {user && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-safe-border bg-safe-bg px-4 py-3 text-sm">
            <div>
              <span className="font-semibold text-safe">Sesi aktif:</span>{' '}
              <strong className="text-primary">{formatRoleLabel(user.role)}</strong>{' '}
              <span className="tabular-data text-muted-foreground">({user.entityCode})</span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to={routeForRole(user.role)}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground"
              >
                <span>Buka Workspace</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="min-h-10 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground"
              >
                Ganti Akun
              </button>
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <section className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-border bg-card p-6">
              <p className="text-xs font-semibold uppercase tracking-widest text-safe">
                RBAC 4 Peran · Server-Side Enforcement
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-primary">
                Akses Operasional Curvis
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Setiap sesi terikat ke entitas dapur SPPG, NPSN sekolah, atau otoritas regulator
                dengan token ter-hash SHA-256 dan verifikasi PBKDF2-SHA256 di server Convex.
              </p>

              <Link
                to="/transparansi"
                className="mt-5 flex min-h-12 items-center justify-between rounded-xl border border-safe-border bg-safe-bg px-4 py-3 text-sm font-semibold text-safe transition hover:opacity-95"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Papan Transparansi Publik (Tanpa Login)</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            </div>

            {isSandbox && isConvexReady && (
              <div className="rounded-2xl border border-caution-border bg-caution-bg p-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-caution">
                  <FlaskConical className="h-4 w-4" />
                  <span>1-Klik Judge Sandbox Switcher</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Khusus partisi <code>isSandbox=true</code> untuk pengujian cepat seluruh peran:
                </p>

                <div className="mt-3 space-y-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSandboxSwitch('regulator_auditor')}
                    className="flex min-h-11 w-full items-center justify-between rounded-xl border border-border bg-card px-3.5 text-left text-xs font-semibold text-primary hover:border-primary/40 disabled:opacity-50"
                  >
                    <span>Regulator / Pengawas (Command Center)</span>
                    <span className="tabular-data text-safe">SBX-REG-01</span>
                  </button>

                  {sandboxKitchens?.slice(0, 6).map((kitchen) => (
                    <button
                      key={kitchen._id}
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void handleSandboxSwitch('sppg_operator', { kitchenId: kitchen._id })
                      }
                      className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-left text-xs hover:border-primary/40 disabled:opacity-50"
                    >
                      <span className="font-semibold text-primary">{kitchen.kitchenCode}</span>
                      <SlhsStatusBadge
                        status={kitchen.slhsStatus}
                        expiresAt={kitchen.slhsExpiresAt}
                        nowMs={nowMs}
                      />
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSandboxSwitch('school_pic')}
                    className="flex min-h-11 w-full items-center justify-between rounded-xl border border-border bg-card px-3.5 text-left text-xs font-semibold text-primary hover:border-primary/40 disabled:opacity-50"
                  >
                    <span>PIC Sekolah Tembalang (SajiCheck PWA)</span>
                    <span className="tabular-data text-muted-foreground">NPSN 99330101</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 sm:p-7 lg:col-span-7">
            <Tabs.Root value={activeTab} onValueChange={handleTabChange}>
              <Tabs.List
                aria-label="Pilih peran masuk"
                className="grid grid-cols-3 gap-1.5 rounded-xl bg-secondary p-1"
              >
                <Tabs.Trigger
                  value="sppg"
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-muted-foreground transition data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:text-sm"
                >
                  <Utensils className="h-4 w-4 shrink-0" />
                  <span>Operator SPPG</span>
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="school"
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-muted-foreground transition data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:text-sm"
                >
                  <School className="h-4 w-4 shrink-0" />
                  <span>PIC Sekolah</span>
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="regulator"
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-muted-foreground transition data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:text-sm"
                >
                  <ShieldUser className="h-4 w-4 shrink-0" />
                  <span>Regulator</span>
                </Tabs.Trigger>
              </Tabs.List>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-critical-border bg-critical-bg px-3.5 py-2.5 text-xs font-medium text-critical"
                >
                  {errorMessage}
                </div>
              )}

              <Tabs.Content value="sppg" className="mt-5 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-primary">Masuk Operator Dapur SPPG</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Akun terikat pada 1 entitas dapur SPPG untuk verifikasi Gerbang SLHS Biner.
                  </p>
                </div>

                <form
                  onSubmit={(e) => void handleEmailLogin(e, 'sppg_operator')}
                  className="space-y-3.5"
                >
                  <div>
                    <label htmlFor="sppg-email" className="block text-xs font-semibold text-primary">
                      Email Entitas SPPG
                    </label>
                    <input
                      id="sppg-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={`${emailPrefix}sppg01@curvis.sim`}
                      className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sppg-password"
                      className="block text-xs font-semibold text-primary"
                    >
                      Kata Sandi
                    </label>
                    <input
                      id="sppg-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi operator"
                      className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || !isConvexReady}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-95 disabled:opacity-50"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>{submitting ? 'Memverifikasi...' : 'Masuk Portal Dapur SPPG'}</span>
                  </button>
                </form>

                <div className="rounded-xl border border-border bg-background p-3.5 text-xs">
                  <p className="font-semibold text-primary">Isi Cepat Akun Demo Simulasi:</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[
                      { label: 'Tembalang 01 (VALID)', num: '01' },
                      { label: 'Gunungpati 05 (SUSPENDED)', num: '05' },
                      { label: 'Ungaran 06 (EXPIRED)', num: '06' },
                    ].map((preset) => (
                      <button
                        key={preset.num}
                        type="button"
                        onClick={() => {
                          setEmail(`${emailPrefix}sppg${preset.num}@curvis.sim`)
                          setPassword(`curvis-sppg${preset.num}-demo`)
                          setErrorMessage(null)
                        }}
                        className="min-h-9 rounded-lg border border-border bg-card px-2.5 font-medium text-primary hover:bg-secondary"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </Tabs.Content>

              <Tabs.Content value="school" className="mt-5 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-primary">
                    Masuk PIC Sekolah / Guru UKS (Pilih Sekolah + PIN)
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Login ringan berbasis NPSN sekolah dan PIN ter-hash PBKDF2-SHA256.
                  </p>
                </div>

                <form onSubmit={(e) => void handleSchoolPicLogin(e)} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="school-select"
                      className="block text-xs font-semibold text-primary"
                    >
                      Pilih Sekolah Penerima MBG
                    </label>
                    <select
                      id="school-select"
                      required
                      value={effectiveSchoolId}
                      onChange={(e) => setSelectedSchoolId(e.target.value)}
                      className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    >
                      {!schools ? (
                        <option value="">Memuat daftar sekolah Semarang...</option>
                      ) : (
                        schools.map((school) => (
                          <option key={school._id} value={school._id}>
                            [{school.npsn}] {school.name} — {school.district}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="school-pin" className="block text-xs font-semibold text-primary">
                      PIN PIC Sekolah (6 Digit)
                    </label>
                    <input
                      id="school-pin"
                      type="password"
                      inputMode="numeric"
                      required
                      maxLength={12}
                      value={schoolPin}
                      onChange={(e) => setSchoolPin(e.target.value)}
                      placeholder="Contoh demo: 202601"
                      className="tabular-data mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !isConvexReady || !effectiveSchoolId}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-95 disabled:opacity-50"
                  >
                    <School className="h-4 w-4" />
                    <span>{submitting ? 'Memverifikasi PIN...' : 'Masuk PWA Sekolah'}</span>
                  </button>
                </form>

                <div className="rounded-xl border border-border bg-background p-3.5 text-xs">
                  <p className="font-semibold text-primary">PIN Demo Simulasi:</p>
                  <p className="mt-1 text-muted-foreground">
                    Sekolah ke-1 s.d. ke-18 memakai PIN demo berurutan{' '}
                    <code className="tabular-data font-semibold text-primary">202601</code> –{' '}
                    <code className="tabular-data font-semibold text-primary">202618</code>.
                  </p>
                  {schools && schools.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSchoolId(schools[0]._id)
                        setSchoolPin('202601')
                        setErrorMessage(null)
                      }}
                      className="mt-2 min-h-9 rounded-lg border border-border bg-card px-2.5 font-medium text-primary hover:bg-secondary"
                    >
                      Isi Cepat {schools[0].name} (PIN 202601)
                    </button>
                  )}
                </div>
              </Tabs.Content>

              <Tabs.Content value="regulator" className="mt-5 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-primary">
                    Masuk Regulator / Pengawas (BGN · Dinkes · BPOM)
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Memiliki kewenangan mengubah status SLHS biner, indikator IKL, dan audit.
                  </p>
                </div>

                <form
                  onSubmit={(e) => void handleEmailLogin(e, 'regulator_auditor')}
                  className="space-y-3.5"
                >
                  <div>
                    <label
                      htmlFor="regulator-email"
                      className="block text-xs font-semibold text-primary"
                    >
                      Email Regulator
                    </label>
                    <input
                      id="regulator-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={`${emailPrefix}auditor@curvis.sim`}
                      className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="regulator-password"
                      className="block text-xs font-semibold text-primary"
                    >
                      Kata Sandi
                    </label>
                    <input
                      id="regulator-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi regulator"
                      className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || !isConvexReady}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-95 disabled:opacity-50"
                  >
                    <ShieldUser className="h-4 w-4" />
                    <span>{submitting ? 'Memverifikasi...' : 'Masuk Command Center'}</span>
                  </button>
                </form>

                <div className="rounded-xl border border-border bg-background p-3.5 text-xs">
                  <p className="font-semibold text-primary">Isi Cepat Akun Regulator Demo:</p>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(`${emailPrefix}auditor@curvis.sim`)
                      setPassword('curvis-auditor-demo-2026')
                      setErrorMessage(null)
                    }}
                    className="mt-2 min-h-9 rounded-lg border border-border bg-card px-2.5 font-medium text-primary hover:bg-secondary"
                  >
                    {emailPrefix}auditor@curvis.sim
                  </button>
                </div>
              </Tabs.Content>
            </Tabs.Root>
          </section>
        </div>
      </div>
    </main>
  )
}
