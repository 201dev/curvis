import type { Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import {
  canonicalizePayload,
  computeAuditHash,
  GENESIS_PREV_HASH,
} from '../../src/lib/hashChain'

export type AuditEventType =
  | 'SLHS_UPDATED'
  | 'BATCH_SEALED'
  | 'PRECHECK_SUBMITTED'
  | 'LOCAL_HOLD_TRIGGERED'
  | 'PRECAUTIONARY_HOLD_TRIGGERED'
  | 'AUTO_HOLD_EXPIRED'
  | 'OFFICIAL_RECALL_ISSUED'
  | 'BATCH_CLEARED'
  | 'OMPRENG_SECURED_ACK'
  | 'PUBLIC_REPORT_SUBMITTED'
  | 'PUBLIC_REPORT_UPDATED'
  | 'SPPG_CLARIFIED'
  | 'PHOTO_VERIFIED'
  | 'DEMO_PHOTO_UPDATED'

export interface AuditEventInput {
  readonly entityType: string
  readonly entityId: string
  readonly eventType: AuditEventType
  readonly actorRole: string
  readonly payload: Record<string, unknown>
  readonly isSandbox: boolean
  readonly createdAt?: number
}

/**
 * Appends a tamper-evident SHA-256 hash-chained audit entry in the SAME Convex
 * mutation transaction. Never call from an action or from the client.
 */
export async function recordAuditEvent(
  ctx: MutationCtx,
  input: AuditEventInput,
): Promise<Id<'auditLogs'>> {
  const latest = await ctx.db
    .query('auditLogs')
    .withIndex('by_sandbox_created', (q) => q.eq('isSandbox', input.isSandbox))
    .order('desc')
    .first()

  const prevHash = latest?.sha256Hash ?? GENESIS_PREV_HASH
  // Keep timestamps strictly monotonic so index order always matches hash-chain order.
  const requestedAt = input.createdAt ?? Date.now()
  const createdAt = latest ? Math.max(requestedAt, latest.createdAt + 1) : requestedAt
  const payloadCanonical = canonicalizePayload(input.payload)
  const sha256Hash = computeAuditHash({
    prevHash,
    eventType: input.eventType,
    entityType: input.entityType,
    entityId: input.entityId,
    actorRole: input.actorRole,
    payloadCanonical,
    createdAt,
  })

  return ctx.db.insert('auditLogs', {
    entityType: input.entityType,
    entityId: input.entityId,
    eventType: input.eventType,
    actorRole: input.actorRole,
    payloadJson: payloadCanonical,
    prevHash,
    sha256Hash,
    createdAt,
    isSandbox: input.isSandbox,
  })
}
