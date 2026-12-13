import { useMemo, useState, type FormEvent } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import { useQuery } from 'convex/react'
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Mail, School, ShieldUser, Utensils } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import {
  formatRoleLabel,
  getConvexErrorMessage,
  useAuth,
  type UserRole,
} from '@/app/authContext'
import { TouchButton } from '@/components/ui'

type LoginTab = 'sppg' | 'school' | 'regulator'

const roles = {
  sppg: {
    label: 'Operator SPPG',
    title: 'Portal Dapur SPPG',
    description: 'Siapkan menu, terbitkan paspor pangan, dan pantau pengiriman ke sekolah.',
    icon: Utensils,
    mascot: 'vico-present',
    mascotWidth: 378,
    mascotHeight: 386,
  },
  school: {
    label: 'PIC Sekolah',
    title: 'Portal Sekolah',
    description: 'Pindai kode QR dan periksa makanan sebelum dibagikan kepada siswa.',
    icon: School,
    mascot: 'vico-thumb',
    mascotWidth: 339,
    mascotHeight: 386,
  },
  regulator: {
    label: 'Pengawas',
    title: 'Pusat Pengawasan',
    description: 'Tinjau sertifikat dapur, pantau distribusi, dan periksa riwayat audit.',
    icon: ShieldUser,
    mascot: 'vico-think',
    mascotWidth: 330,
    mascotHeight: 386,
  },
} as const

function normalizeTab(raw: string | null): LoginTab {
  if (raw === 'school' || raw === 'regulator') return raw
  return 'sppg'
}

export function LoginPage() {
  const navigate = useNavigate()
  const { state } = useLocation() as { state: { qrToken?: string } | null }
  const [searchParams, setSearchParams] = useSearchParams()
  const { isConvexReady, user, isSandbox, login, loginSchoolPic, logout } = useAuth()

  const activeTab = normalizeTab(searchParams.get('tab'))
  const role = roles[activeTab]
  const [visibleTab, setVisibleTab] = useState<LoginTab | null>(null)
  const revealed = visibleTab === activeTab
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
    setVisibleTab(null)
    setSearchParams({ tab: nextTab }, { replace: true })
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
      const token = state?.qrToken
      navigate(typeof token === 'string' && token ? `/scan/${encodeURIComponent(token)}` : '/sekolah', {
        replace: true,
      })
    } catch (err) {
      const msg = getConvexErrorMessage(err, 'PIN PIC Sekolah tidak cocok.')
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const isSchool = activeTab === 'school'
  const secretLabel = isSchool ? 'PIN sekolah' : 'Kata sandi'

  return (
    <div className="relative flex min-h-svh flex-1 flex-col justify-between overflow-x-clip bg-[linear-gradient(180deg,#f3faff_0%,#e7f4fd_52%,#e7f4fd_100%)]">
      {/* Uncropped full-bleed scenic school & SPPG backdrop anchored cleanly to the horizon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-0 flex flex-col select-none"
      >
        <div className="w-full overflow-hidden">
          <img
            src="/illustrations/cta-school-scene.webp"
            width={1440}
            height={467}
            alt=""
            className="mx-auto block h-auto w-full min-w-[44rem] sm:min-w-0"
            decoding="async"
          />
        </div>
        <div className="landing-footer-surface">
          <div className="w-full overflow-hidden">
            <div className="curvis-anim-footer-wave">
              <img
                src="/illustrations/footer-wave.svg"
                width={1513}
                height={8}
                alt=""
                className="block h-2 w-[1513px] shrink-0"
                decoding="async"
              />
              <img
                src="/illustrations/footer-wave.svg"
                width={1513}
                height={8}
                alt=""
                className="block h-2 w-[1513px] shrink-0"
                decoding="async"
              />
            </div>
          </div>
          <div className="h-11 sm:h-10" />
        </div>
      </div>

      <div className="site-container relative z-10 pt-4 sm:pt-6">
        <div className="mx-auto flex w-full max-w-[58rem] items-center justify-between gap-3">
          <Link
            to="/"
            aria-label="Beranda Curvis"
            className="inline-flex min-h-11 items-center rounded-lg"
          >
            <img
              src="/brand/curvis-logo-color.svg"
              width={121}
              height={32}
              alt="Curvis"
              className="block h-7 w-auto sm:h-8"
            />
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white/85 px-3.5 text-sm font-bold text-curvis-slate shadow-xs ring-1 ring-curvis-secondary-lip/80 backdrop-blur-xs transition-colors hover:bg-white hover:text-curvis-ink"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>
      </div>

      <main className="site-container relative z-10 flex flex-1 items-center justify-center py-5 sm:py-8">
        <div className="mx-auto grid w-full max-w-[58rem] overflow-hidden rounded-[1.75rem] border border-white/90 bg-white/95 shadow-[0_4px_0_rgba(214,228,241,0.9),0_24px_56px_rgba(21,41,66,0.14)] backdrop-blur-md md:grid-cols-[0.9fr_1.1fr]">
          <div className="flex items-center justify-between gap-4 border-b border-curvis-hairline bg-[linear-gradient(180deg,#f7fcff_0%,#eaf6ff_100%)] p-5 sm:p-7 md:flex-col md:justify-center md:border-r md:border-b-0 md:p-8 md:text-center">
            <div
              aria-hidden="true"
              className="relative order-last w-24 shrink-0 md:order-first md:mb-5 md:aspect-[1.4] md:w-full md:max-w-[17rem]"
            >
              <img
                src="/illustrations/pond.svg"
                width={1266}
                height={527}
                alt=""
                className="absolute bottom-0 hidden w-full md:block"
              />
              <img
                key={role.mascot}
                src={`/illustrations/${role.mascot}.svg`}
                width={role.mascotWidth}
                height={role.mascotHeight}
                alt=""
                className="curvis-hero-mascot-enter relative mx-auto h-24 w-auto md:h-auto md:w-[57%]"
              />
            </div>
            <div>
              <h1 className="portal-title text-[1.65rem] md:text-[2.1rem]">{role.title}</h1>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
                {role.description}
              </p>
            </div>
          </div>

          <section className="bg-white p-5 pb-6 sm:p-7 md:p-8 lg:p-9">
          <h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">Masuk ke Curvis</h2>
          {user && (
            <div className="mt-4 rounded-2xl bg-curvis-sky-mid p-3 text-sm">
              <p className="font-semibold">{formatRoleLabel(user.role)} · {user.entityCode}</p>
              <div className="flex flex-wrap gap-4 font-bold text-curvis-blue-deep">
                <Link to={routeForRole(user.role)} className="inline-flex min-h-11 items-center gap-1">
                  Buka portal <ArrowRight size={16} />
                </Link>
                <button type="button" onClick={() => void logout()}>Ganti akun</button>
              </div>
            </div>
          )}

          <Tabs.Root value={activeTab} onValueChange={handleTabChange}>
            <Tabs.List aria-label="Pilih peran masuk" className="portal-tabs mt-5">
              {Object.entries(roles).map(([id, { label, icon: Icon }]) => (
                <Tabs.Trigger key={id} value={id} aria-label={label} disabled={submitting} className="flex-col">
                  <Icon size={21} aria-hidden="true" />
                  <span className="text-xs">
                    <span className="sm:hidden">{id === 'sppg' ? 'Dapur' : id === 'school' ? 'Sekolah' : label}</span>
                    <span className="hidden sm:inline">{label}</span>
                  </span>
                </Tabs.Trigger>
              ))}
            </Tabs.List>
            <Tabs.Content key={activeTab} value={activeTab} className="mt-6">
              <form
                onSubmit={(e) => isSchool
                  ? void handleSchoolPicLogin(e)
                  : void handleEmailLogin(e, activeTab === 'sppg' ? 'sppg_operator' : 'regulator_auditor')}
                className="space-y-5 text-sm font-bold"
              >
                {isSchool ? (
                  <div>
                    <label htmlFor="school-select">Sekolah penerima</label>
                    <select
                      id="school-select"
                      required
                      value={effectiveSchoolId}
                      onChange={(e) => setSelectedSchoolId(e.target.value)}
                      className="mt-2 w-full px-3 font-medium"
                    >
                      {!schools?.length ? (
                        <option value="">{schools ? 'Belum ada sekolah' : 'Memuat daftar sekolah…'}</option>
                      ) : schools.map((school) => (
                        <option key={school._id} value={school._id}>
                          {school.name} · {school.district} ({school.npsn})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label htmlFor={activeTab + '-email'}>
                      {activeTab === 'sppg' ? 'Email SPPG' : 'Email pengawas'}
                    </label>
                    <div className="relative mt-2">
                      <Mail aria-hidden="true" className="absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground" size={18} />
                      <input
                        id={activeTab + '-email'}
                        type="email"
                        required
                        autoComplete="username"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Masukkan alamat email"
                        className="w-full pr-3 pl-12 font-medium"
                      />
                    </div>
                  </div>
                )}
                <div>
                  <label htmlFor={isSchool ? 'school-pin' : activeTab + '-password'}>{secretLabel}</label>
                  <div className="relative mt-2">
                    <KeyRound aria-hidden="true" className="absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground" size={18} />
                    <input
                      id={isSchool ? 'school-pin' : activeTab + '-password'}
                      type={revealed ? 'text' : 'password'}
                      inputMode={isSchool ? 'numeric' : undefined}
                      required
                      autoComplete="current-password"
                      maxLength={isSchool ? 12 : undefined}
                      value={isSchool ? schoolPin : password}
                      onChange={(e) => isSchool ? setSchoolPin(e.target.value) : setPassword(e.target.value)}
                      placeholder={isSchool ? 'Masukkan PIN sekolah' : 'Masukkan kata sandi'}
                      className="w-full px-12 font-medium"
                    />
                    <button
                      type="button"
                      aria-label={(revealed ? 'Sembunyikan ' : 'Tampilkan ') + secretLabel.toLowerCase()}
                      onClick={() => setVisibleTab(revealed ? null : activeTab)}
                      className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl text-muted-foreground hover:text-primary"
                    >
                      {revealed ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </div>
                {errorMessage && (
                  <p role="alert" className="rounded-xl bg-critical-bg p-3 font-medium text-critical">{errorMessage}</p>
                )}
                <TouchButton
                  type="submit"
                  disabled={submitting || !isConvexReady || (isSchool && !effectiveSchoolId)}
                  className="mt-1 w-full text-base"
                >
                  {submitting ? 'Memverifikasi…' : 'Masuk sebagai ' + role.label}
                  <ArrowRight size={18} />
                </TouchButton>
              </form>
            </Tabs.Content>
          </Tabs.Root>
            <div className="mt-6 border-t border-border pt-2 text-center text-sm">
              <Link to="/transparansi" className="inline-flex min-h-11 items-center gap-2 font-bold text-curvis-blue-deep hover:underline">
                Lihat papan publik tanpa masuk <ArrowRight size={16} />
              </Link>
            </div>
          </section>
        </div>
      </main>

      <p className="site-container relative z-10 py-3 text-center text-xs font-medium text-curvis-footer-ink">
        © 2026 Curvis · Wilayah Kota &amp; Kab. Semarang · Data entitas yang ditampilkan merupakan
        data simulasi.
      </p>
    </div>
  )
}
