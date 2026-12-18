import { useEffect, useMemo, useState, type FormEvent } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import { useQuery } from 'convex/react'
import {
  ArrowRight,
  Check,
  ChefHat,
  ChevronDown,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Mail,
  School,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import {
  formatRoleLabel,
  getConvexErrorMessage,
  useAuth,
} from '@/app/authContext'
import { SkeletonCard } from '@/components/ui'
import { routeForRole } from '@/lib/navigation'

type LoginTab = 'sppg' | 'school' | 'regulator'

const ROLES = {
  sppg: {
    label: 'Operator SPPG',
    mobileLabel: 'Dapur',
    icon: ChefHat,
    mascotSrc: '/illustrations/login-vico-sppg.svg',
    mascotAlt: 'Maskot Vico koki melambaikan tangan sambil membawa nampan makanan bergizi',
  },
  school: {
    label: 'PIC Sekolah',
    mobileLabel: 'Sekolah',
    icon: School,
    mascotSrc: '/illustrations/login-vico-sekolah.svg',
    mascotAlt: 'Maskot Vico sekolah berseragam khaki mengenakan peci dan kacamata sambil memeluk buku',
  },
  regulator: {
    label: 'Pengawas',
    mobileLabel: 'Pengawas',
    icon: ShieldCheck,
    mascotSrc: '/illustrations/login-vico-pengawas.svg',
    mascotAlt: 'Maskot Vico pengawas membawa kaca pembesar dan papan pemeriksaan',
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
  const { isConvexReady, user, isLoadingUser, isSandbox, login, loginSchoolPic, logout } = useAuth()

  const activeTab = normalizeTab(searchParams.get('tab'))
  const role = ROLES[activeTab]
  const [previousTab, setPreviousTab] = useState(activeTab)
  const [visibleTab, setVisibleTab] = useState<LoginTab | null>(null)
  const revealed = visibleTab === activeTab
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('')
  const [showNpsnFilter, setShowNpsnFilter] = useState(false)
  const [schoolNpsn, setSchoolNpsn] = useState('')
  const [schoolPin, setSchoolPin] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Navbar links and browser history can change the role without firing onValueChange.
  if (previousTab !== activeTab) {
    setPreviousTab(activeTab)
    setErrorMessage(null)
    setVisibleTab(null)
    setPassword('')
    setSchoolPin('')
  }

  useEffect(() => {
    for (const item of Object.values(ROLES)) {
      const img = new Image()
      img.src = item.mascotSrc
    }
  }, [])

  const schools = useQuery(
    api.auth.listLoginSchools,
    isConvexReady ? { isSandbox, npsn: schoolNpsn.trim() || undefined } : 'skip',
  )

  const effectiveSchoolId = useMemo(() => {
    if (!schools || schools.length === 0) return ''
    return schools.some((s) => s._id === selectedSchoolId) ? selectedSchoolId : schools[0]._id
  }, [schools, selectedSchoolId])

  function handleTabChange(nextTab: string) {
    setSearchParams({ tab: nextTab }, { replace: true })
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
      navigate(
        typeof token === 'string' && token
          ? `/scan/${encodeURIComponent(token)}`
          : '/sekolah',
        { replace: true },
      )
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

  if (!isLoadingUser && user && !(state?.qrToken && user.role !== 'school_pic')) {
    return <Navigate to={routeForRole(user.role)} replace />
  }

  if (isLoadingUser) {
    return (
      <main className="site-container py-12">
        <div className="mx-auto max-w-lg">
          <SkeletonCard lines={4} />
        </div>
      </main>
    )
  }

  return (
    <div className="relative flex flex-1 flex-col justify-between overflow-x-clip bg-[#8dd4f9] lg:bg-[linear-gradient(180deg,#e4f5ff_0%,#e4f5ff_60%,#8dd4f9_100%)]">
      {/* Animated full-bleed scenic pond & Semarang school horizon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
      >
        <img
          src="/illustrations/login-scene-mobile.svg"
          width={390}
          height={365}
          alt=""
          className="block h-auto w-full object-cover object-top lg:hidden"
          decoding="async"
        />
        <img
          src="/illustrations/login-scene-bg.svg"
          width={1440}
          height={856}
          alt=""
          className="hidden h-full w-full object-cover object-bottom lg:block"
          decoding="async"
        />
      </div>

      <main className="relative z-10 mx-auto flex w-full max-w-[1260px] flex-1 flex-col items-center justify-center px-4 pt-1 pb-4 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,548px)] lg:items-center lg:gap-8 lg:px-10 lg:py-8 xl:gap-12 xl:px-14">
        {/* Left (desktop) / Top (mobile): Continuous animated grass island + role-specific Vico mascot */}
        <div className="relative mx-auto aspect-[644/706] w-[286px] shrink-0 sm:w-[320px] lg:mx-0 lg:w-full lg:max-w-[605px] lg:justify-self-center">
          <img
            src="/illustrations/login-vico-island.svg"
            width={644}
            height={706}
            alt=""
            aria-hidden="true"
            className="block h-full w-full select-none"
          />
          <img
            key={activeTab}
            src={role.mascotSrc}
            width={644}
            height={706}
            alt={role.mascotAlt}
            className="curvis-login-vico-enter absolute inset-0 block h-full w-full select-none"
            fetchPriority="high"
          />
        </div>

        {/* Right (desktop) / Bottom (mobile): Tactile white login card */}
        <section
          aria-labelledby="login-heading"
          className="login-panel relative z-10 mt-1 w-full max-w-[358px] rounded-[28px] px-[21px] pt-6 pb-6 sm:max-w-[440px] sm:px-8 sm:py-8 lg:mt-0 lg:max-w-[548px] lg:justify-self-end lg:rounded-[32px] lg:px-12 lg:pt-10 lg:pb-10"
        >
          <h1
            id="login-heading"
            className="text-center text-[1.625rem] leading-[1.2] font-extrabold tracking-[-0.025em] text-curvis-ink lg:text-[2.25rem]"
          >
            Masuk ke Curvis
          </h1>
          <p className="mt-1.5 text-center text-[0.8125rem] leading-normal font-normal text-[#526981] lg:mt-2 lg:text-base">
            Pilih peran untuk masuk ke portal.
          </p>

          {user && (
            <div className="mt-4 rounded-2xl border border-[#d2e7f8] bg-[#eaf6ff] px-3.5 py-2.5 text-sm">
              <p className="font-bold text-curvis-ink">
                {formatRoleLabel(user.role)} ·{' '}
                <span className="tabular-data">{user.entityCode}</span>
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-4 font-bold text-curvis-blue-deep">
                <Link
                  to={routeForRole(user.role)}
                  className="inline-flex min-h-11 items-center gap-1 hover:underline"
                >
                  Buka portal <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="min-h-11 text-left text-[#526981] hover:text-curvis-ink hover:underline"
                >
                  Ganti akun
                </button>
              </div>
            </div>
          )}

          <Tabs.Root value={activeTab} onValueChange={handleTabChange}>
            <Tabs.List
              aria-label="Pilih peran masuk"
              className="mt-6 grid grid-cols-3 gap-[7px] sm:gap-2.5 lg:mt-7 lg:gap-3"
            >
              {(Object.entries(ROLES) as Array<[LoginTab, (typeof ROLES)[LoginTab]]>).map(
                ([id, item]) => {
                  const Icon = item.icon
                  const isActive = activeTab === id
                  return (
                    <Tabs.Trigger
                      key={id}
                      value={id}
                      aria-label={item.label}
                      disabled={submitting}
                      className="login-role-card h-[72px] px-1.5 lg:h-[84px]"
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute top-[6px] right-[6px] grid size-4 place-items-center rounded-full bg-[#3f90de] text-white"
                        >
                          <Check className="size-2.5" strokeWidth={3} />
                        </span>
                      )}
                      <Icon
                        className="size-5 shrink-0 lg:size-6"
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                      <span className="text-[0.75rem] leading-tight font-bold lg:text-[0.84375rem]">
                        <span className="sm:hidden">{item.mobileLabel}</span>
                        <span className="hidden sm:inline">{item.label}</span>
                      </span>
                    </Tabs.Trigger>
                  )
                },
              )}
            </Tabs.List>

            <Tabs.Content key={activeTab} value={activeTab} className="mt-6 lg:mt-7">
              <form
                onSubmit={(event) =>
                  isSchool
                    ? void handleSchoolPicLogin(event)
                    : void handleEmailLogin(
                        event,
                        activeTab === 'sppg' ? 'sppg_operator' : 'regulator_auditor',
                      )
                }
                className="space-y-5 lg:space-y-6"
              >
                {isSchool ? (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="school-select"
                        className="text-[0.8125rem] font-bold text-curvis-ink lg:text-[0.9375rem]"
                      >
                        Sekolah penerima
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNpsnFilter((prev) => {
                            if (prev) setSchoolNpsn('')
                            return !prev
                          })
                        }}
                        className="-my-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-bold text-[#2e6fb6] hover:bg-[#eaf6ff]"
                      >
                        <Search className="size-3.5" aria-hidden="true" />
                        {showNpsnFilter ? 'Tutup NPSN' : 'Cari NPSN'}
                      </button>
                    </div>

                    {showNpsnFilter && (
                      <div className="relative mt-2 mb-2.5">
                        <Search
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[#647a91]"
                        />
                        <input
                          id="school-npsn"
                          value={schoolNpsn}
                          onChange={(e) => setSchoolNpsn(e.target.value)}
                          inputMode="numeric"
                          placeholder="Ketik nomor NPSN sekolah"
                          aria-label="Filter sekolah berdasarkan NPSN"
                          className="login-field-input h-11 w-full pr-4 pl-11 text-sm font-medium"
                        />
                      </div>
                    )}

                    <div className="relative mt-2">
                      <School
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-[#647a91]"
                      />
                      <select
                        id="school-select"
                        required
                        value={effectiveSchoolId}
                        onChange={(e) => setSelectedSchoolId(e.target.value)}
                        className="login-field-input h-12 w-full appearance-none pr-11 pl-12 text-base font-medium lg:h-14 lg:text-[0.9375rem]"
                      >
                        {!schools?.length ? (
                          <option value="">
                            {schools ? 'Sekolah tidak ditemukan' : 'Memuat daftar sekolah…'}
                          </option>
                        ) : (
                          schools.map((school) => (
                            <option key={school._id} value={school._id}>
                              {school.name} · {school.district} ({school.npsn})
                            </option>
                          ))
                        )}
                      </select>
                      <ChevronDown
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 right-4 size-[18px] -translate-y-1/2 text-[#647a91]"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor={`${activeTab}-email`}
                      className="block text-[0.8125rem] font-bold text-curvis-ink lg:text-[0.9375rem]"
                    >
                      {activeTab === 'sppg' ? 'Email SPPG' : 'Email pengawas'}
                    </label>
                    <div className="relative mt-2">
                      <Mail
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-[#647a91]"
                      />
                      <input
                        id={`${activeTab}-email`}
                        type="email"
                        required
                        autoComplete="username"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Masukkan alamat email"
                        className="login-field-input h-12 w-full pr-4 pl-12 text-base font-medium lg:h-14 lg:text-[0.9375rem]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor={isSchool ? 'school-pin' : `${activeTab}-password`}
                    className="block text-[0.8125rem] font-bold text-curvis-ink lg:text-[0.9375rem]"
                  >
                    {secretLabel}
                  </label>
                  <div className="relative mt-2">
                    <Lock
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-[#647a91]"
                    />
                    <input
                      id={isSchool ? 'school-pin' : `${activeTab}-password`}
                      type={revealed ? 'text' : 'password'}
                      inputMode={isSchool ? 'numeric' : undefined}
                      required
                      autoComplete="current-password"
                      maxLength={isSchool ? 12 : undefined}
                      value={isSchool ? schoolPin : password}
                      onChange={(e) =>
                        isSchool ? setSchoolPin(e.target.value) : setPassword(e.target.value)
                      }
                      placeholder={isSchool ? 'Masukkan PIN sekolah' : 'Masukkan kata sandi'}
                      className="login-field-input h-12 w-full px-12 text-base font-medium lg:h-14 lg:text-[0.9375rem]"
                    />
                    <button
                      type="button"
                      aria-label={`${revealed ? 'Sembunyikan' : 'Tampilkan'} ${secretLabel.toLowerCase()}`}
                      onClick={() => setVisibleTab(revealed ? null : activeTab)}
                      className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl text-[#647a91] transition-colors hover:text-curvis-ink"
                    >
                      {revealed ? (
                        <EyeOff className="size-[19px]" aria-hidden="true" />
                      ) : (
                        <Eye className="size-[19px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {errorMessage && (
                  <p
                    role="alert"
                    className="rounded-xl border border-critical-border bg-critical-bg px-3.5 py-2.5 text-sm font-semibold text-critical"
                  >
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !isConvexReady || (isSchool && !effectiveSchoolId)}
                  className="btn-tactile-primary btn-tactile-sheen mt-1 h-[50px] w-full rounded-[14px] px-5 text-[0.9375rem] font-bold disabled:pointer-events-none disabled:opacity-55 lg:h-[56px] lg:text-base"
                >
                  <span>{submitting ? 'Memverifikasi…' : `Masuk sebagai ${role.label}`}</span>
                  <ArrowRight className="size-[18px]" aria-hidden="true" />
                </button>
              </form>
            </Tabs.Content>
          </Tabs.Root>

          <div className="mt-6 border-t-[1.4px] border-[#dfeaf3] pt-4 text-center lg:mt-7 lg:pt-5">
            <Link
              to="/transparansi"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 text-[0.8125rem] font-bold text-[#2e6fb6] transition-colors hover:text-curvis-ink hover:underline lg:text-[0.9375rem]"
            >
              <Globe className="size-[17px] shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>Lihat papan publik tanpa masuk</span>
            </Link>
          </div>
        </section>
      </main>

      <footer className="relative z-10 pt-1 pb-5 text-center lg:pb-6">
        <p className="text-[0.8125rem] font-semibold text-curvis-ink lg:text-sm">
          © 2026 Curvis
        </p>
      </footer>
    </div>
  )
}
