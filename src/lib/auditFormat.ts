export interface AuditEventDisplayMeta {
  readonly label: string
  readonly category: 'SLHS' | 'BATCH' | 'PRECHECK' | 'HOLD' | 'CLARIFICATION' | 'CITIZEN'
  readonly tone: 'safe' | 'caution' | 'critical' | 'neutral'
}

export const AUDIT_EVENT_META: Record<string, AuditEventDisplayMeta> = {
  SLHS_UPDATED: {
    label: 'Pembaruan Status SLHS & IKL',
    category: 'SLHS',
    tone: 'neutral',
  },
  BATCH_SEALED: {
    label: 'Batch Passport Disegel (Kunci Waktu Server)',
    category: 'BATCH',
    tone: 'safe',
  },
  PRECHECK_SUBMITTED: {
    label: 'Hasil SajiCheck & Skor PCI Sekolah',
    category: 'PRECHECK',
    tone: 'safe',
  },
  LOCAL_HOLD_TRIGGERED: {
    label: 'Penahanan Lokal Sekolah (Tahap 1)',
    category: 'HOLD',
    tone: 'caution',
  },
  PRECAUTIONARY_HOLD_TRIGGERED: {
    label: 'Penundaan Distribusi Lintas Sekolah (Tahap 2)',
    category: 'HOLD',
    tone: 'critical',
  },
  AUTO_HOLD_EXPIRED: {
    label: 'Kunci Otomatis Batas Waktu HACCP',
    category: 'HOLD',
    tone: 'critical',
  },
  OMPRENG_SECURED_ACK: {
    label: 'Konfirmasi Ompreng Diamankan Sekolah',
    category: 'HOLD',
    tone: 'safe',
  },
  OFFICIAL_RECALL_ISSUED: {
    label: 'Penarikan Resmi Kelas I (PerBPOM 22/2025)',
    category: 'HOLD',
    tone: 'critical',
  },
  BATCH_CLEARED: {
    label: 'Berita Acara Klarifikasi & Selesai',
    category: 'HOLD',
    tone: 'safe',
  },
  SPPG_CLARIFIED: {
    label: 'Hak Jawab Resmi SPPG Dipublikasikan',
    category: 'CLARIFICATION',
    tone: 'safe',
  },
  PUBLIC_REPORT_SUBMITTED: {
    label: 'Tiket Observasi Warga Anonim (Zero-PII)',
    category: 'CITIZEN',
    tone: 'caution',
  },
  PUBLIC_REPORT_UPDATED: {
    label: 'Pembaruan Tindak Lanjut Laporan Warga',
    category: 'CITIZEN',
    tone: 'safe',
  },
  DEMO_PHOTO_UPDATED: {
    label: 'Pembaruan foto menu',
    category: 'BATCH',
    tone: 'neutral',
  },
  PHOTO_VERIFIED: {
    label: 'Verifikasi Privasi Foto (Bebas EXIF)',
    category: 'BATCH',
    tone: 'safe',
  },
}

export const ACTOR_ROLE_LABELS: Record<string, string> = {
  sppg_operator: 'Operator SPPG',
  school_pic: 'PIC Sekolah / UKS',
  regulator_auditor: 'Pengawas (BGN/Dinkes/BPOM)',
  system_scheduler: 'Penjadwal Otomatis HACCP',
  public_citizen: 'Warga Anonim (Zero-PII)',
}

export function getAuditEventMeta(eventType: string): AuditEventDisplayMeta {
  return (
    AUDIT_EVENT_META[eventType] ?? {
      label: eventType,
      category: 'BATCH',
      tone: 'neutral',
    }
  )
}

export function getActorRoleLabel(actorRole: string): string {
  return ACTOR_ROLE_LABELS[actorRole] ?? actorRole
}

export function summarizeAuditPayload(payloadJson: string): string {
  try {
    const parsed = JSON.parse(payloadJson) as Record<string, unknown>
    const parts: string[] = []

    if (typeof parsed.batchCode === 'string') parts.push(`Batch ${parsed.batchCode}`)
    if (typeof parsed.kitchenCode === 'string') parts.push(parsed.kitchenCode)
    if (typeof parsed.sppgCode === 'string') parts.push(parsed.sppgCode)
    if (typeof parsed.schoolNpsn === 'string') parts.push(`NPSN ${parsed.schoolNpsn}`)
    if (typeof parsed.nextStatus === 'string') parts.push(`Status → ${parsed.nextStatus}`)
    else if (typeof parsed.slhsStatus === 'string') parts.push(`SLHS ${parsed.slhsStatus}`)
    if (typeof parsed.decision === 'string') parts.push(`Keputusan: ${parsed.decision}`)
    if (typeof parsed.pciScore === 'number') parts.push(`PCI ${parsed.pciScore}/100`)
    if (typeof parsed.dispatchTempC === 'number') parts.push(`Suhu ${parsed.dispatchTempC}°C`)
    if (typeof parsed.affectedSchoolsCount === 'number') {
      parts.push(`${parsed.affectedSchoolsCount} sekolah terdampak`)
    }
    if (typeof parsed.reason === 'string' && parsed.reason.trim()) {
      parts.push(parsed.reason.trim().slice(0, 96))
    } else if (typeof parsed.clearanceNote === 'string' && parsed.clearanceNote.trim()) {
      parts.push(parsed.clearanceNote.trim().slice(0, 96))
    }

    return parts.length > 0 ? parts.join(' · ') : 'Transisi status tercatat pada rantai audit.'
  } catch {
    return 'Transisi status tercatat pada rantai audit.'
  }
}
