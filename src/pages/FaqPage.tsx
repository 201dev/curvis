import { useState, type ComponentType } from 'react'
import {
  ArrowRight,
  ChefHat,
  ChevronDown,
  Globe,
  HelpCircle,
  Info,
  LayoutGrid,
  Lock,
  School,
  Search,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { TouchButton } from '@/components/ui'
import { FAQ_CATEGORIES, FAQ_ITEMS, filterFaqItems, type FaqCategory } from '@/lib/faq'
import { cn } from '@/lib/utils'

const CATEGORY_ICONS: Record<FaqCategory, ComponentType<{ className?: string }>> = {
  ALL: LayoutGrid,
  PUBLIC: Globe,
  SPPG: ChefHat,
  SCHOOL: School,
  PRIVACY: Lock,
}

export function FaqPage() {
  const [category, setCategory] = useState<FaqCategory>('ALL')
  const [query, setQuery] = useState('')
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(
    () => new Set([FAQ_ITEMS[0].id]),
  )

  const visibleItems = filterFaqItems(FAQ_ITEMS, category, query)

  function handleSelectCategory(nextCategory: FaqCategory) {
    setCategory(nextCategory)
    const nextVisible = filterFaqItems(FAQ_ITEMS, nextCategory, query)
    setOpenIds(new Set(nextVisible[0] ? [nextVisible[0].id] : []))
  }

  function toggleItem(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  function resetFilters() {
    setCategory('ALL')
    setQuery('')
    setOpenIds(new Set([FAQ_ITEMS[0].id]))
  }

  return (
    <main className="public-board pb-10 md:pb-8">
      <div className="faq-hero">
        <img
          src="/illustrations/faq-hero-landscape.svg"
          alt=""
          width={2880}
          height={279}
          fetchPriority="high"
          className="faq-hero-art"
        />
        <div className="landing-container relative pt-6 pb-[11rem] text-center md:pt-10 md:pb-20 md:text-left">
          <p className="inline-flex min-h-8 items-center gap-2 rounded-full bg-white px-3.5 text-xs font-bold text-[#1763ac] md:min-h-9 md:px-4 md:text-sm">
            <HelpCircle size={16} aria-hidden="true" />
            <span>Pusat Bantuan</span>
          </p>
          <h1 className="public-hero-title mt-3 font-extrabold text-curvis-ink md:mt-3.5">
            Pertanyaan <span className="text-[#216fc5]">umum</span>
          </h1>
          <div className="relative mx-auto mt-4 w-full max-w-[30.5rem] md:mx-0 md:mt-5">
            <label htmlFor="faq-search" className="sr-only">
              Cari pertanyaan
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[#216fc5]"
              aria-hidden="true"
            />
            <input
              id="faq-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari pertanyaan"
              className="min-h-[3.25rem] w-full rounded-2xl border border-[#b9d4ec] bg-white py-3 pr-12 pl-11 text-sm font-medium text-curvis-ink shadow-[0_3px_0_#d7e9f7] placeholder:text-[#6f89a4] focus-visible:border-[#216fc5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#216fc5]/25 md:text-[0.9375rem] [&::-webkit-search-cancel-button]:hidden"
            />
            {query.trim() !== '' && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-1.5 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-xl text-[#6f89a4] transition-colors hover:bg-[#edf6fe] hover:text-curvis-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#216fc5]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="landing-container relative -mt-5 md:-mt-[3.5rem]">
        <div className="grid gap-4 lg:grid-cols-[19.25rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          {/* Mobile & tablet horizontal topic bar */}
          <nav
            aria-label="Topik pertanyaan"
            className="portal-panel p-1.5 lg:hidden"
          >
            <div
              className="flex items-center justify-between gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-1"
              role="group"
            >
              {FAQ_CATEGORIES.map((item) => {
                const active = category === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectCategory(item.value)}
                    className={cn(
                      'min-h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-xl border px-2 py-2 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#216fc5] sm:px-3.5 sm:text-sm',
                      active
                        ? 'border-[#c8e2f8] bg-[#e7f4fe] text-[#216fc5]'
                        : 'border-transparent text-[#49627e] hover:bg-[#f4faff] hover:text-curvis-ink',
                    )}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </nav>

          {/* Desktop sticky sidebar */}
          <aside
            aria-label="Topik pertanyaan"
            className="portal-panel sticky top-24 hidden p-5 lg:block"
          >
            <h2 className="px-2 pb-2.5 text-[1.25rem] font-extrabold text-curvis-ink">Topik</h2>
            <div className="space-y-1" role="group" aria-label="Filter topik pertanyaan">
              {FAQ_CATEGORIES.map((item) => {
                const Icon = CATEGORY_ICONS[item.value]
                const active = category === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectCategory(item.value)}
                    className={cn(
                      'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[0.9375rem] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#216fc5]',
                      active
                        ? 'bg-[#e7f4fe] text-[#216fc5]'
                        : 'text-[#49627e] hover:bg-[#f4faff] hover:text-curvis-ink',
                    )}
                  >
                    <Icon className="size-[1.125rem] shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          </aside>

          {/* Unified accordion card + bottom CTA */}
          <div>
            <section aria-label="Daftar pertanyaan umum" className="portal-panel overflow-hidden">
              {visibleItems.length > 0 ? (
                <div>
                  {visibleItems.map((item) => {
                    const isOpen = openIds.has(item.id)
                    const panelId = `faq-panel-${item.id}`
                    const triggerId = `faq-trigger-${item.id}`
                    return (
                      <article
                        key={item.id}
                        className="relative not-first:before:absolute not-first:before:inset-x-5 not-first:before:top-0 not-first:before:h-px not-first:before:bg-[#d6e6f5] sm:not-first:before:inset-x-7"
                      >
                        <h2 className="m-0">
                          <button
                            id={triggerId}
                            type="button"
                            aria-expanded={isOpen}
                            aria-controls={panelId}
                            onClick={() => toggleItem(item.id)}
                            className="flex min-h-[4rem] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#f8fcff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#216fc5] sm:px-7 sm:py-5"
                          >
                            <span
                              className={cn(
                                'text-[0.9375rem] leading-snug font-bold transition-colors sm:text-[1.0625rem]',
                                isOpen ? 'text-[#216fc5]' : 'text-curvis-ink',
                              )}
                            >
                              {item.question}
                            </span>
                            <ChevronDown
                              className={cn(
                                'size-5 shrink-0 transition-transform duration-200 motion-reduce:transition-none',
                                isOpen ? 'rotate-180 text-[#216fc5]' : 'text-[#49627e]',
                              )}
                              aria-hidden="true"
                            />
                          </button>
                        </h2>

                        <div
                          id={panelId}
                          role="region"
                          aria-labelledby={triggerId}
                          aria-hidden={!isOpen}
                          className={cn(
                            'grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
                            isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                          )}
                        >
                          <div className="overflow-hidden">
                            <p className="px-5 pb-5 text-sm leading-relaxed text-[#49627e] sm:px-7 sm:pb-6 sm:text-[0.9375rem]">
                              {item.answer}
                            </p>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <div className="px-6 py-10 text-center">
                  <p className="text-base font-extrabold text-curvis-ink">
                    Pertanyaan tidak ditemukan
                  </p>
                  <p className="mt-1.5 text-sm text-[#49627e]">
                    Coba kata kunci lain atau tampilkan semua topik pertanyaan.
                  </p>
                  <div className="mt-5 flex justify-center">
                    <TouchButton type="button" variant="secondary" onClick={resetFilters}>
                      Atur ulang filter
                    </TouchButton>
                  </div>
                </div>
              )}
            </section>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 md:mt-7">
              <TouchButton
                asChild
                variant="primary"
                className="px-4 text-[0.8125rem] sm:px-5 sm:text-sm"
              >
                <Link to="/transparansi">
                  <span>Papan Publik</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </TouchButton>
              <TouchButton
                asChild
                variant="secondary"
                className="px-4 text-[0.8125rem] sm:px-5 sm:text-sm"
              >
                <Link to="/tentang">
                  <Info className="size-4" aria-hidden="true" />
                  <span>Tentang Curvis</span>
                </Link>
              </TouchButton>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
