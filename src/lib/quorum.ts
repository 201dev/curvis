export type ReportType = 'ORGANOLEPTIC' | 'SYMPTOMATIC'
export type CosignerRole = 'KEPALA_SEKOLAH' | 'PUSKESMAS'

export type HoldEscalationStage =
  | 'NONE'
  | 'LOCAL_HOLD'
  | 'PRECAUTIONARY_HOLD'

export type HoldTriggerType =
  | 'NONE'
  | 'SINGLE_SCHOOL_LOCAL'
  | 'QUORUM_REACHED'
  | 'CLINICAL_OVERRIDE'

/**
 * Multi-node organoleptic quorum formula:
 * Q(N) = min(N, max(2, ceil(0.25 * N)))
 *
 * - N = 1: returns 1 (caller must also require dual sign-off)
 * - N = 2..8: returns 2 distinct verified recipient schools
 * - N = 9..12: returns 3 distinct verified recipient schools
 */
export function computeRequiredQuorum(recipientCount: number): number {
  if (!Number.isInteger(recipientCount) || recipientCount <= 0) return 1
  return Math.min(recipientCount, Math.max(2, Math.ceil(0.25 * recipientCount)))
}

export function evaluateHoldEscalation(input: {
  recipientCount: number
  distinctAnomalySchools: number
  reportType: ReportType
  affectedCount?: number
  cosignedByRole?: CosignerRole
}): {
  stage: HoldEscalationStage
  triggerType: HoldTriggerType
  requiredQuorum: number
  reason: string
} {
  const requiredQuorum = computeRequiredQuorum(input.recipientCount)

  // Path B: Permenkes No. 2/2013 Clinical Override (>=2 symptomatic students + dual sign-off)
  const hasClinicalThreshold =
    input.reportType === 'SYMPTOMATIC' && (input.affectedCount ?? 0) >= 2
  const hasDualSignoff =
    input.cosignedByRole === 'KEPALA_SEKOLAH' ||
    input.cosignedByRole === 'PUSKESMAS'

  if (hasClinicalThreshold && hasDualSignoff) {
    return {
      stage: 'PRECAUTIONARY_HOLD',
      triggerType: 'CLINICAL_OVERRIDE',
      requiredQuorum,
      reason: `Dugaan insiden klinis pada ${input.affectedCount} penerima dengan verifikasi ganda (${input.cosignedByRole}) sesuai Permenkes No. 2/2013.`,
    }
  }

  // Single-recipient batch (N = 1) requires dual sign-off to prevent single-account sabotage
  if (input.recipientCount === 1 && input.distinctAnomalySchools >= 1) {
    if (hasDualSignoff) {
      return {
        stage: 'PRECAUTIONARY_HOLD',
        triggerType: 'QUORUM_REACHED',
        requiredQuorum,
        reason: `Batch penerima tunggal terkonfirmasi anomali dengan verifikasi ganda (${input.cosignedByRole}).`,
      }
    }
    return {
      stage: 'LOCAL_HOLD',
      triggerType: 'SINGLE_SCHOOL_LOCAL',
      requiredQuorum,
      reason:
        'Anomali tunggal tercatat: penahanan lokal aktif, menunggu konfirmasi Kepala Sekolah/Puskesmas.',
    }
  }

  // Path A: Multi-school independent quorum Q(N)
  if (input.distinctAnomalySchools >= requiredQuorum) {
    return {
      stage: 'PRECAUTIONARY_HOLD',
      triggerType: 'QUORUM_REACHED',
      requiredQuorum,
      reason: `Kuorum ${input.distinctAnomalySchools}/${requiredQuorum} sekolah penerima independen melaporkan indikasi anomali organoleptik pada batch yang sama.`,
    }
  }

  if (input.distinctAnomalySchools >= 1) {
    return {
      stage: 'LOCAL_HOLD',
      triggerType: 'SINGLE_SCHOOL_LOCAL',
      requiredQuorum,
      reason: `Anomali dari ${input.distinctAnomalySchools}/${requiredQuorum} sekolah: penahanan lokal aktif dan notifikasi inspeksi prioritas dikirim internal ke sekolah serumpun.`,
    }
  }

  return {
    stage: 'NONE',
    triggerType: 'NONE',
    requiredQuorum,
    reason: 'Belum ada indikasi anomali yang dilaporkan.',
  }
}
