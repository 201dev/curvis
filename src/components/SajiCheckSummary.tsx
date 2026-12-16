import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export function DeliverySummary({ code, origin, deadline, cooked, slhs }: {
  code: string
  origin: string
  deadline: string
  cooked: string
  slhs: string
}) {
  const valid = slhs === 'VALID'
  return (
    <section aria-label="Ringkasan pengiriman" className="portal-panel grid grid-cols-[1fr_auto] items-center gap-y-3 p-3.5 font-bold text-curvis-ink lg:grid-cols-[2fr_2fr_1.15fr] lg:p-6">
      <div className="col-span-2 flex items-center gap-3 border-b border-[#d6e6f5] pb-3.5 lg:col-span-1 lg:gap-4 lg:border-0 lg:pr-4 lg:pb-0">
        <img src="/icons/sajicheck-delivery.svg" alt="" className="size-11 shrink-0 lg:size-[60px]" />
        <div className="min-w-0 text-sm wrap-anywhere lg:text-lg">
          Pengiriman {code}
          <p className="text-[12.5px] text-[#49627e] lg:text-[14.5px]">{origin}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 pr-1 lg:gap-4 lg:border-x lg:border-[#d6e6f5] lg:px-6">
        <img src="/icons/sajicheck-clock.svg" alt="" className="size-11 shrink-0 lg:size-[60px]" />
        <div className="text-[12.8px] lg:text-lg">
          Batas konsumsi {deadline}
          <p className="text-xs text-[#49627e] lg:text-[14.5px]">Selesai masak {cooked}</p>
        </div>
      </div>
      <div className={cn('flex max-w-24 items-center justify-center gap-1 rounded-full p-1.5 text-[11px] lg:max-w-none lg:gap-3 lg:bg-transparent lg:p-0 lg:text-lg',
        valid ? 'bg-[#e3f9f0] text-[#08664d]' : 'bg-[#fff1f1] text-[#ac292f]')}>
        <img src={valid ? '/icons/sajicheck-slhs.svg' : '/icons/sajicheck-alert.svg'} alt="" className="size-4 shrink-0 lg:size-[60px]" />
        {valid ? 'SLHS valid' : slhs === 'SUSPENDED' ? 'SLHS ditangguhkan' : slhs === 'EXPIRED' ? 'SLHS kedaluwarsa' : 'Belum terverifikasi'}
      </div>
    </section>
  )
}

export function ReferenceMenu({ allergens, children }: { allergens: string[]; children: ReactNode }) {
  return (
    <details className="portal-panel group">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 font-bold text-curvis-ink lg:gap-4 lg:px-7 lg:py-3 [&::-webkit-details-marker]:hidden">
        <img src="/icons/sajicheck-menu.svg" alt="" className="size-11 lg:size-[52px]" />
        <span className="mr-auto shrink-0 text-[15px] lg:text-[17px]">Menu acuan</span>
        {allergens.length > 0 && <span className="text-right text-xs text-[#87501b] lg:text-sm">Alergen {allergens.join(', ').toLowerCase()}</span>}
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-[#49627e] group-open:rotate-180" />
      </summary>
      {children}
    </details>
  )
}

export function CheckResult({ hold, title, children }: { hold: boolean; title: string; children: ReactNode }) {
  return (
    <section role="status" className={cn('grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 rounded-[18px] border p-3.5 lg:gap-x-5 lg:p-6',
      hold ? 'border-[#ffcaca] bg-[#fff1f1] text-[#ac292f]' : 'border-[#a3ecd5] bg-[#e8faf3] text-[#08664d]')}>
      <img src={hold ? '/icons/sajicheck-hold.svg' : '/icons/sajicheck-pass.svg'} alt="" className="size-12 lg:row-span-2 lg:size-[72px]" />
      <div className="font-bold">
        <p className="text-[12.5px] lg:text-sm">Hasil pemeriksaan</p>
        <h2 className="text-lg leading-tight lg:text-[28px]">{title}</h2>
      </div>
      <p className="text-[13.3px] text-curvis-ink max-lg:col-span-2 lg:text-[15px]">{children}</p>
    </section>
  )
}

export function ServingAlert({ children }: { children: ReactNode }) {
  return (
    <section role="alert" className="flex items-start gap-3 rounded-[18px] border border-[#ffcaca] bg-[#fff1f1] p-3.5 font-bold lg:items-center lg:gap-4 lg:px-6 lg:py-4">
      <img src="/icons/sajicheck-alert.svg" alt="" className="size-11 shrink-0 lg:size-[60px]" />
      <div>
        <h3 className="text-[17px] text-[#ac292f] lg:text-[23px]">Tahan penyajian di sekolah</h3>
        <p className="mt-1 text-[13px] text-curvis-ink lg:text-[15px]">{children}</p>
      </div>
    </section>
  )
}
