import { LandingCta } from '@/components/landing/LandingCta'
import { LandingHero } from '@/components/landing/LandingHero'
import { LandingSteps } from '@/components/landing/LandingSteps'

export function LandingPage() {
  return (
    <main className="overflow-x-clip bg-curvis-surface">
      <LandingHero />
      <LandingSteps />
      <LandingCta />
    </main>
  )
}
