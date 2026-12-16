import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'

export const GENESIS_PREV_HASH = '0'.repeat(64)

export type AuditHashFields = {
  prevHash: string
  eventType: string
  entityType: string
  entityId: string
  actorRole: string
  payloadCanonical: string
  createdAt: number
}

export type AuditChainRecord = AuditHashFields & {
  sha256Hash: string
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep)
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
    return Object.fromEntries(entries.map(([k, v]) => [k, sortKeysDeep(v)]))
  }
  return value
}

export function canonicalizePayload(payload: Record<string, unknown>): string {
  return JSON.stringify(sortKeysDeep(payload))
}

export function computeAuditHash(fields: AuditHashFields): string {
  const preimage = JSON.stringify({
    prevHash: fields.prevHash,
    eventType: fields.eventType,
    entityType: fields.entityType,
    entityId: fields.entityId,
    actorRole: fields.actorRole,
    payloadCanonical: fields.payloadCanonical,
    createdAt: fields.createdAt,
  })
  return bytesToHex(sha256(utf8ToBytes(preimage)))
}

export function verifyAuditChain(
  records: readonly AuditChainRecord[],
  expectedStartPrevHash: string = GENESIS_PREV_HASH,
): {
  valid: boolean
  checkedCount: number
  brokenIndex: number | null
  reason: string | null
} {
  let expectedPrevHash = expectedStartPrevHash

  for (let i = 0; i < records.length; i += 1) {
    const entry = records[i]

    if (entry.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: i + 1,
        brokenIndex: i,
        reason: `Rantai prevHash terputus pada entri ke-${i + 1}.`,
      }
    }

    const recomputed = computeAuditHash({
      prevHash: entry.prevHash,
      eventType: entry.eventType,
      entityType: entry.entityType,
      entityId: entry.entityId,
      actorRole: entry.actorRole,
      payloadCanonical: entry.payloadCanonical,
      createdAt: entry.createdAt,
    })

    if (recomputed !== entry.sha256Hash) {
      return {
        valid: false,
        checkedCount: i + 1,
        brokenIndex: i,
        reason: `Checksum SHA-256 tidak cocok pada entri ke-${i + 1} (indikasi modifikasi data).`,
      }
    }

    expectedPrevHash = entry.sha256Hash
  }

  return {
    valid: true,
    checkedCount: records.length,
    brokenIndex: null,
    reason: null,
  }
}
