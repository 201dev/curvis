/**
 * Pure 0..1 progress for scroll-linked vertical elements.
 * Starts drawing as the element enters the lower viewport (88%) and finishes
 * once its bottom reaches the upper-mid viewport (44%).
 */
export function computeScrollProgress(
  rectTop: number,
  rectHeight: number,
  viewportHeight: number,
): number {
  if (viewportHeight <= 0) return 1
  const startY = viewportHeight * 0.88
  const endY = viewportHeight * 0.44 - rectHeight
  const span = startY - endY
  if (span <= 0) return rectTop <= startY ? 1 : 0
  const raw = (startY - rectTop) / span
  return Math.max(0, Math.min(1, raw))
}
