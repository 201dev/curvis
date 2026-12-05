/**
 * Extracts a clean delivery QR token from either a full `/scan/:qrToken` URL
 * or a raw token string scanned from a Batch Passport QR card.
 */
export function extractQrToken(rawInput: string): string {
  const trimmed = rawInput.trim()
  if (!trimmed) return ''

  const scanMatch = trimmed.match(/\/scan\/([^/?#]+)/i)
  if (scanMatch?.[1]) {
    try {
      return decodeURIComponent(scanMatch[1]).trim()
    } catch {
      return scanMatch[1].trim()
    }
  }

  return trimmed
}
