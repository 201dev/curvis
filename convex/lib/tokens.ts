import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js'

const TOKEN_BYTES = 32
const SALT_BYTES = 16
const PBKDF2_PREFIX = 'pbkdf2-sha256'
const LEGACY_SHA256_HEX = /^[0-9a-f]{64}$/
// shortcut: 5k PBKDF2-SHA256 iterations keeps 25-user atomic seed/reset well under Convex V8 1s CPU budget; raise to >=100k via Node action outside demo seed
const DEFAULT_PBKDF2_ITERATIONS = 5_000

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1_000
export const NONCE_TTL_MS = 3 * 60 * 1_000

export function generateSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function generateFourDigitNonce(): string {
  const arr = crypto.getRandomValues(new Uint32Array(1))
  return String(1000 + (arr[0] % 9000))
}

export function hashToken(token: string): string {
  return bytesToHex(sha256(utf8ToBytes(token)))
}

async function derivePbkdf2Hex(
  secret: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    256,
  )
  return bytesToHex(new Uint8Array(bits))
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

export async function hashPassword(
  secret: string,
  iterations = DEFAULT_PBKDF2_ITERATIONS,
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const derivedHex = await derivePbkdf2Hex(secret, salt, iterations)
  return `${PBKDF2_PREFIX}$${iterations}$${bytesToHex(salt)}$${derivedHex}`
}

export function isModernPasswordHash(storedHash: string): boolean {
  return storedHash.startsWith(`${PBKDF2_PREFIX}$`)
}

export async function verifyPassword(
  secret: string,
  storedHash: string,
): Promise<boolean> {
  if (LEGACY_SHA256_HEX.test(storedHash)) {
    return timingSafeEqualHex(hashToken(secret), storedHash)
  }

  const parts = storedHash.split('$')
  if (parts.length !== 4 || parts[0] !== PBKDF2_PREFIX) return false

  const iterations = Number(parts[1])
  if (!Number.isInteger(iterations) || iterations < 1_000 || iterations > 500_000) {
    return false
  }

  try {
    const rawSalt = hexToBytes(parts[2])
    const salt = new Uint8Array(rawSalt.byteLength)
    salt.set(rawSalt)
    const derivedHex = await derivePbkdf2Hex(secret, salt, iterations)
    return timingSafeEqualHex(derivedHex, parts[3])
  } catch {
    return false
  }
}
