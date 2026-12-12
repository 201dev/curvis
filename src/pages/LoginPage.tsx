import { useMemo, useState, type FormEvent } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import { useQuery } from 'convex/react'
import { ArrowRight, KeyRound, School, ShieldCheck, ShieldUser, Utensils } from 'lucide-react'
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
import { EditorialCard } from '@/components/ui'

type LoginTab = 'sppg' | 'school' | 'regulator'

function normalizeTab(raw: string | null): LoginTab {
  if (raw === 'school' || raw === 'regulator') return raw
  return 'sppg'
}

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { isConvexReady, user, isSandbox, login, loginSchoolPic, logout } = useAuth()

  const activeTab = normalizeTab(searchParams.get('tab'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('')
  const [schoolPin, setSchoolPin] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const schools = useQuery(
    api.auth.listLoginSchools,
    isConvexReady ? { isSandbox } : 'skip',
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

  async function handleEmailLogin(
    event: FormEvent,
    expectedRole: 'sppg_operator' | 'regulator_auditor',
  ) {
    event.preventDefault()
    setErrorMessage(null)
    setSubmitting(true)
    try {
      const authed = await login({ email, password, expectedRole })
      toast.success(`Berhasil masuk sebagai ${formatRoleLabel(authed.role)}.`)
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
      toast.success(`Berhasil masuk untuk ${authed.schoolName ?? authed.entityCode}.`)
      navigate('/sekolah')
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'PIN PIC Sekolah tidak cocok.')
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="site-container py-8 sm:py-12">
      <div className="mx-auto max-w-5xl space-y-5">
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
                <span>Buka Portal</span>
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
            <EditorialCard
              eyebrow="Portal Akses Terverifikasi"
              title="Masuk ke Layanan Curvis"
              description="Pilih peran sesuai kewenangan Anda untuk mengelola sertifikasi dapur SPPG, pemeriksaan penerimaan makanan sekolah, atau pengawasan kepatuhan wilayah."
            >
              <div className="mt-5 flex items-center gap-3 rounded-xl border border-[#d6e3f0] bg-[#f4faff] p-3.5">
                <img
                  src="/brand/curvis-icon-color.svg"
                  width={40}
                  height={40}
                  alt="Logo Curvis"
                  className="h-10 w-10 shrink-0"
                />
                <p className="text-xs leading-relaxed text-[#475569]">
                  Akses peran terpisah untuk Operator Dapur SPPG, PIC Sekolah / Guru UKS, dan
                  Pengawas BGN/Dinkes/BPOM.
                </p>
              </div>
              <Link
                to="/transparansi"
                className="mt-4 flex min-h-12 items-center justify-between rounded-xl border border-safe-border bg-safe-bg px-4 py-3 text-sm font-semibold text-safe transition hover:opacity-95"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Papan Transparansi Publik</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
              <p className="mt-2 text-xs text-muted-foreground">
                Orang tua dan masyarakat dapat memantau kepatuhan SLHS dapur SPPG tanpa perlu
                masuk.
              </p>
            </EditorialCard>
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
                  <span>Pengawas</span>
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
                    Gunakan akun terdaftar milik satuan pelayanan pemenuhan gizi Anda.
                  </p>
                </div>

                <form
                  onSubmit={(e) => void handleEmailLogin(e, 'sppg_operator')}
                  className="space-y-3.5"
                >
                  <div>
                    <label
                      htmlFor="sppg-email"
                      className="block text-xs font-semibold text-primary"
                    >
                      Email Entitas SPPG
                    </label>
                    <input
                      id="sppg-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama-dapur@curvis.sim"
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
                      placeholder="Masukkan kata sandi"
                      className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || !isConvexReady}
                    className="btn-tactile-primary min-h-12 w-full px-4 text-sm disabled:opacity-50"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>{submitting ? 'Memverifikasi...' : 'Masuk Portal Dapur SPPG'}</span>
                  </button>
                </form>
              </Tabs.Content>

              <Tabs.Content value="school" className="mt-5 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-primary">
                    Masuk PIC Sekolah / Guru UKS
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Pilih satuan pendidikan penerima MBG dan masukkan PIN verifikasi sekolah.
                  </p>
                </div>

                <form onSubmit={(e) => void handleSchoolPicLogin(e)} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="school-select"
                      className="block text-xs font-semibold text-primary"
                    >
                      Sekolah Penerima MBG
                    </label>
                    <select
                      id="school-select"
                      required
                      value={effectiveSchoolId}
                      onChange={(e) => setSelectedSchoolId(e.target.value)}
                      className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    >
                      {!schools ? (
                        <option value="">Memuat daftar sekolah...</option>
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
                    <label
                      htmlFor="school-pin"
                      className="block text-xs font-semibold text-primary"
                    >
                      PIN PIC Sekolah
                    </label>
                    <input
                      id="school-pin"
                      type="password"
                      inputMode="numeric"
                      required
                      maxLength={12}
                      value={schoolPin}
                      onChange={(e) => setSchoolPin(e.target.value)}
                      placeholder="Masukkan 6 digit PIN sekolah"
                      className="tabular-data mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !isConvexReady || !effectiveSchoolId}
                    className="btn-tactile-primary min-h-12 w-full px-4 text-sm disabled:opacity-50"
                  >
                    <School className="h-4 w-4" />
                    <span>{submitting ? 'Memverifikasi PIN...' : 'Masuk Layanan Sekolah'}</span>
                  </button>
                </form>
              </Tabs.Content>

              <Tabs.Content value="regulator" className="mt-5 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-primary">
                    Masuk Pengawas (BGN · Dinkes · BPOM)
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Akses verifikasi sertifikat SLHS, inspeksi IKL, dan pemantauan distribusi
                    wilayah.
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
                      Email Pengawas
                    </label>
                    <input
                      id="regulator-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="pengawas@curvis.sim"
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
                      placeholder="Masukkan kata sandi"
                      className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || !isConvexReady}
                    className="btn-tactile-primary min-h-12 w-full px-4 text-sm disabled:opacity-50"
                  >
                    <ShieldUser className="h-4 w-4" />
                    <span>{submitting ? 'Memverifikasi...' : 'Masuk Pusat Pengawasan'}</span>
                  </button>
                </form>
              </Tabs.Content>
            </Tabs.Root>
          </section>
        </div>
      </div>
    </main>
  )
}
