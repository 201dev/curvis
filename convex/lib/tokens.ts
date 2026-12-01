import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'

const TOKEN_BYTES = 32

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
