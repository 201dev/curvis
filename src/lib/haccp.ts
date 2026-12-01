export type HoldingMethod = 'AMBIENT' | 'AMBIENT_HOT_32C' | 'THERMAL_HOT_HOLD'
export type PortionTier = 'SMALL_13K' | 'LARGE_15K'
export type HaccpZone = 'SAFE' | 'WARNING' | 'EXPIRED'

export const MIN_HOT_DISPATCH_TEMP_C = 60

export const HOLDING_WINDOWS: Record<
  HoldingMethod,
  { warningAfterMinutes: number; maxSafeMinutes: number; label: string }
> = {
  AMBIENT: {
    warningAfterMinutes: 120,
    maxSafeMinutes: 240,
    label: 'Suhu Ruang Standar (Maks 4 Jam - SE BGN 16/2026)',
  },
  AMBIENT_HOT_32C: {
    warningAfterMinutes: 40,
    maxSafeMinutes: 60,
    label: 'Suhu Lingkungan >32°C (Maks 1 Jam - Anjuran BPOM)',
  },
  THERMAL_HOT_HOLD: {
    warningAfterMinutes: 240,
    maxSafeMinutes: 360,
    label: 'Wadah Termal Aktif ≥60°C (Maks 6 Jam)',
  },
}

export const BGN_BUDGET_TIERS: Record<
  PortionTier,
  {
    label: string
    budgetTotalIdr: number
    rawFoodBudgetIdr: number
    operationalBudgetIdr: number
    facilityBudgetIdr: number
  }
> = {
  SMALL_13K: {
    label: 'Porsi Kecil (PAUD / TK / SD Kelas 1-3)',
    budgetTotalIdr: 13_000,
    rawFoodBudgetIdr: 8_000,
    operationalBudgetIdr: 3_000,
    facilityBudgetIdr: 2_000,
  },
  LARGE_15K: {
    label: 'Porsi Besar (SD Kelas 4+ / SMP / SMA / Ibu Hamil)',
    budgetTotalIdr: 15_000,
    rawFoodBudgetIdr: 10_000,
    operationalBudgetIdr: 3_000,
    facilityBudgetIdr: 2_000,
  },
}

export function getHoldingWindow(method: HoldingMethod) {
  return HOLDING_WINDOWS[method]
}

export function computeBatchExpiryMs(
  cookingFinishedAtMs: number,
  method: HoldingMethod,
): number {
  const { maxSafeMinutes } = HOLDING_WINDOWS[method]
  return cookingFinishedAtMs + maxSafeMinutes * 60_000
}

export function evaluateHaccpWindow(input: {
  cookingFinishedAtMs: number
  holdingMethod: HoldingMethod
  nowMs: number
}): {
  zone: HaccpZone
  elapsedMinutes: number
  remainingMs: number
  maxSafeMinutes: number
  warningAfterMinutes: number
} {
  const { warningAfterMinutes, maxSafeMinutes } =
    HOLDING_WINDOWS[input.holdingMethod]
  const elapsedMs = Math.max(0, input.nowMs - input.cookingFinishedAtMs)
  const elapsedMinutes = elapsedMs / 60_000
  const maxSafeMs = maxSafeMinutes * 60_000
  const remainingMs = Math.max(0, maxSafeMs - elapsedMs)

  let zone: HaccpZone = 'SAFE'
  if (elapsedMinutes >= maxSafeMinutes) {
    zone = 'EXPIRED'
  } else if (elapsedMinutes >= warningAfterMinutes) {
    zone = 'WARNING'
  }

  return {
    zone,
    elapsedMinutes,
    remainingMs,
    maxSafeMinutes,
    warningAfterMinutes,
  }
}

export function isValidDispatchTemperature(
  tempC: number,
  holdingMethod: HoldingMethod,
): boolean {
  if (!Number.isFinite(tempC) || tempC < 0 || tempC > 120) return false
  // Permenkes 2/2023 & FDA 3-501.19 TPHC: hot ready-to-eat dishes leave control >= 60°C
  if (
    holdingMethod === 'AMBIENT' ||
    holdingMethod === 'AMBIENT_HOT_32C' ||
    holdingMethod === 'THERMAL_HOT_HOLD'
  ) {
    return tempC >= MIN_HOT_DISPATCH_TEMP_C
  }
  return true
}
