/**
 * Plays a short, unmistakable 2-tone Web Audio API chime + mobile vibration
 * when a school device receives a real-time HOLD & INSPECT alert.
 * Fails silently if browser autoplay policy blocks unprompted audio.
 */
export function playHoldAlertChime(): void {
  if (typeof window === 'undefined') return

  try {
    if ('vibrate' in navigator && typeof navigator.vibrate === 'function') {
      navigator.vibrate([220, 100, 220, 100, 320])
    }
  } catch {
    // Ignore unsupported vibration
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return

    const ctx = new AudioCtx()
    const now = ctx.currentTime

    const tones = [
      { freq: 880, start: 0, duration: 0.18 },
      { freq: 660, start: 0.22, duration: 0.18 },
      { freq: 880, start: 0.44, duration: 0.28 },
    ]

    for (const tone of tones) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(tone.freq, now + tone.start)
      gain.gain.setValueAtTime(0.001, now + tone.start)
      gain.gain.exponentialRampToValueAtTime(0.22, now + tone.start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + tone.start + tone.duration)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + tone.start)
      osc.stop(now + tone.start + tone.duration + 0.02)
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {})
    }, 900)
  } catch {
    // Autoplay policy or missing Web Audio API
  }
}
