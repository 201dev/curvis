/** Accept a single WebP image without metadata or animation chunks. */
export function isMetadataFreeWebp(bytes: Uint8Array): boolean {
  if (bytes.length < 20) return false
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (i: number) => String.fromCharCode(...bytes.subarray(i, i + 4))
  if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP' || view.getUint32(4, true) + 8 !== bytes.length) return false
  let offset = 12
  let imageCount = 0
  let extended = false
  let alpha = false
  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) return false
    const type = tag(offset)
    const size = view.getUint32(offset + 4, true)
    const end = offset + 8 + size + (size % 2)
    if (end > bytes.length) return false
    if (type === 'VP8X') {
      if (extended || offset !== 12 || size !== 10 || (bytes[offset + 8]! & 0x2e) !== 0) return false
      extended = true
    } else if (type === 'ALPH') {
      if (!extended || alpha || imageCount || size < 1) return false
      alpha = true
    } else if (type === 'VP8 ' || type === 'VP8L') {
      if (++imageCount !== 1 || size < (type === 'VP8 ' ? 10 : 5)) return false
    } else return false
    offset = end
  }
  return offset === bytes.length && imageCount === 1
}
