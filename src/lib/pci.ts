export type TriComponentLevel = 'FULL' | 'MINIMAL' | 'MISSING'
export type ProteinLevel = 'FULL' | 'MINIMAL' | 'MISSING' | 'UPF_SUBSTITUTED'
export type FruitLevel = 'FULL' | 'MISSING' | 'UPF_SUBSTITUTED'

export type PciInput = {
  animalProtein: ProteinLevel
  staple: TriComponentLevel
  vegetable: TriComponentLevel
  plantProtein: TriComponentLevel
  fruit: FruitLevel
  menuMatchesPlan: boolean
  quotaAndLabelComplete: boolean
}

export type PciBand = 'COMPLIANT' | 'NEEDS_REVIEW' | 'DEVIATION_FLAG'

export type PciResult = {
  score: number
  band: PciBand
  label: string
  hasUpfSubstitution: boolean
  breakdown: {
    animalProtein: number
    staple: number
    vegetable: number
    plantProtein: number
    fruit: number
    menuMatch: number
    quotaAndLabel: number
  }
}

export const DEFAULT_PCI_INPUT: PciInput = {
  animalProtein: 'FULL',
  staple: 'FULL',
  vegetable: 'FULL',
  plantProtein: 'FULL',
  fruit: 'FULL',
  menuMatchesPlan: true,
  quotaAndLabelComplete: true,
}

/**
 * Computes the objective 0-100 Portion Compliance Index (PCI) based on
 * BGN's 5-component Isi Piringku standard, Janji-vs-Saji alignment, and SE 16/2026 labeling.
 */
export function computePci(input: PciInput): PciResult {
  const animalProtein =
    input.animalProtein === 'FULL'
      ? 25
      : input.animalProtein === 'MINIMAL'
        ? 12
        : 0

  const staple =
    input.staple === 'FULL' ? 15 : input.staple === 'MINIMAL' ? 7 : 0

  const vegetable =
    input.vegetable === 'FULL' ? 15 : input.vegetable === 'MINIMAL' ? 7 : 0

  const plantProtein =
    input.plantProtein === 'FULL'
      ? 10
      : input.plantProtein === 'MINIMAL'
        ? 5
        : 0

  const fruit = input.fruit === 'FULL' ? 10 : 0
  const menuMatch = input.menuMatchesPlan ? 15 : 0
  const quotaAndLabel = input.quotaAndLabelComplete ? 10 : 0

  const score =
    animalProtein +
    staple +
    vegetable +
    plantProtein +
    fruit +
    menuMatch +
    quotaAndLabel

  const hasUpfSubstitution =
    input.animalProtein === 'UPF_SUBSTITUTED' ||
    input.fruit === 'UPF_SUBSTITUTED'

  let band: PciBand = 'COMPLIANT'
  let label = 'Patuh Standar BGN'

  if (score < 70) {
    band = 'DEVIATION_FLAG'
    label = 'Indikasi Deviasi Porsi'
  } else if (score < 85) {
    band = 'NEEDS_REVIEW'
    label = 'Perlu Evaluasi Porsi'
  }

  return {
    score,
    band,
    label,
    hasUpfSubstitution,
    breakdown: {
      animalProtein,
      staple,
      vegetable,
      plantProtein,
      fruit,
      menuMatch,
      quotaAndLabel,
    },
  }
}
