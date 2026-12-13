// Pure helpers for the Gig tab: where the next loop top or beat is, tap tempo, trimming a recorded pad,
// and a 24-bit WAV writer. No audio APIs here, so tests can run them.

/** The first time ≥ now + lead that is `origin` plus a whole number of `period`s (never before `origin`). */
export function nextBoundary(now: number, origin: number, period: number, lead = 0.05): number {
  if (!(period > 0)) return Math.max(now + lead, origin)
  const n = Math.ceil((now + lead - origin) / period - 1e-9)
  return origin + Math.max(0, n) * period
}

/** Tempo from tap times (seconds): the median gap of the last few taps, 40–240 BPM; null until two taps. */
export function tapBpm(taps: number[]): number | null {
  const recent = taps.slice(-6)
  if (recent.length < 2) return null
  const gaps = recent.slice(1).map((t, i) => t - recent[i]).filter((g) => g > 0.2 && g < 2)
  if (!gaps.length) return null
  gaps.sort((a, b) => a - b)
  const mid = gaps[Math.floor(gaps.length / 2)]
  return Math.round(Math.min(240, Math.max(40, 60 / mid)))
}

/**
 * Trims a recorded pad: drops the silence before the first sound (keeping a 3 ms run-up so the attack stays
 * whole) and after the last, and fades the very end so it never clicks. Channels are trimmed together.
 */
export function trimPad(channels: Float32Array[], rate: number, threshold = 0.02): Float32Array[] {
  const n = channels[0]?.length ?? 0
  const loud = (i: number) => channels.some((c) => Math.abs(c[i]) >= threshold)
  let a = 0
  while (a < n && !loud(a)) a++
  if (a >= n) return channels.map(() => new Float32Array(0))
  let b = n - 1
  while (b > a && !loud(b)) b--
  const start = Math.max(0, a - Math.round(0.003 * rate))
  const end = Math.min(n, b + Math.round(0.08 * rate)) // let the tail ring a little
  const fade = Math.min(end - start, Math.round(0.01 * rate))
  return channels.map((c) => {
    const out = c.slice(start, end)
    for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade
    return out
  })
}

/** Interleaved 24-bit PCM bytes for a block of channels (−1…1, clipped). */
export function pcm24(channels: Float32Array[]): Uint8Array {
  const ch = channels.length
  const n = channels[0]?.length ?? 0
  const out = new Uint8Array(n * ch * 3)
  let o = 0
  for (let i = 0; i < n; i++)
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]))
      const v = Math.round(s < 0 ? s * 0x800000 : s * 0x7fffff)
      out[o++] = v & 0xff
      out[o++] = (v >> 8) & 0xff
      out[o++] = (v >> 16) & 0xff
    }
  return out
}

/** A WAV header for `bytes` of 24-bit PCM data. */
export function wav24Header(bytes: number, rate: number, channels: number): Uint8Array {
  const buf = new ArrayBuffer(44)
  const v = new DataView(buf)
  const str = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + bytes, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, channels, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * channels * 3, true)
  v.setUint16(32, channels * 3, true)
  v.setUint16(34, 24, true)
  str(36, 'data')
  v.setUint32(40, bytes, true)
  return new Uint8Array(buf)
}

/** "2:05" for seconds. */
export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
