// Auto-trim for the first loop (free mode): the take usually starts with the silence before the first note
// (pressed Record, then got the hands ready) and ends late or early (the closing press is rarely exactly on the
// beat). Plain signal analysis, no AI:
//  1. Start: the first sound clearly above the room's noise, back through any soft swell into it, less a 20 ms
//     run-up so the attack (pick noise, a slow volume swell) stays whole.
//  2. End: if the playing has a steady pulse, the beat is found from the onset pattern (autocorrelation of the
//     onset strength), and the loop is set to the nearest whole number of bars (or beats) from the start; a
//     close a little early is padded with silence up to the beat. With no clear pulse (ambient swells),
//     only a long silence at the end is cut, keeping the ring-out.
// The trimmed loop's seam is smoothed like the looper's own: the take goes on past the loop's end (the tail
// recorded after the close), and that ring-out is folded onto the start so the end never cuts off.
// Pure functions: tests run them on made-up signals.
import { LoopCore } from '../audio/loopCore'

export interface TrimResult {
  start: number // frames dropped from the front
  len: number // the new loop length in frames (may run a little past the take: padded with silence)
  how: 'bars' | 'beats' | 'silence' | 'start' | 'none'
  bpm?: number
  beats?: number
}

const HOP_SEC = 0.01

/** RMS per 10 ms hop. */
export function envelope(x: Float32Array, rate: number): Float32Array {
  const hop = Math.max(1, Math.round(HOP_SEC * rate))
  const n = Math.floor(x.length / hop)
  const e = new Float32Array(n)
  for (let h = 0; h < n; h++) {
    let s = 0
    for (let i = h * hop; i < (h + 1) * hop; i++) s += x[i] * x[i]
    e[h] = Math.sqrt(s / hop)
  }
  return e
}

/**
 * The beat period (seconds) of the onset pattern from `from` (hop index), 50–200 BPM, and how sure (0–1).
 * Onset strength: the rise of log energy hop to hop; its autocorrelation peaks at the beat period.
 */
export function beatPeriod(env: Float32Array, from = 0): { sec: number; conf: number } | null {
  const n = env.length - from
  if (n < 200) return null // under 2 s: too short to tell
  const ons = new Float32Array(n)
  let prev = Math.log(env[from] + 1e-5)
  for (let i = 1; i < n; i++) {
    const l = Math.log(env[from + i] + 1e-5)
    ons[i] = Math.max(0, l - prev)
    prev = l
  }
  let mean = 0
  for (const v of ons) mean += v
  mean /= n
  for (let i = 0; i < n; i++) ons[i] -= mean
  const ac = (lag: number) => {
    let s = 0
    for (let i = 0; i + lag < n; i++) s += ons[i] * ons[i + lag]
    return s / (n - lag)
  }
  const zero = ac(0)
  if (zero <= 0) return null
  const lo = Math.round(0.3 / HOP_SEC) // 200 BPM
  const hi = Math.min(Math.round(1.2 / HOP_SEC), Math.floor(n / 2)) // 50 BPM
  const vals = new Float32Array(hi + 2)
  let best = -1
  for (let lag = lo - 1; lag <= hi + 1; lag++) vals[lag] = ac(lag)
  for (let lag = lo; lag <= hi; lag++) if (best < 0 || vals[lag] > vals[best]) best = lag
  if (best < 0) return null
  // Prefer the faster of two related peaks when the half lag is nearly as strong (counting in quarter notes).
  const half = Math.round(best / 2)
  if (half >= lo && vals[half] > 0.8 * vals[best]) best = half
  // Parabolic interpolation for a period finer than one hop.
  const a = vals[best - 1]
  const b = vals[best]
  const c = vals[best + 1]
  const d = a - 2 * b + c
  const off = d < 0 ? (0.5 * (a - c)) / d : 0
  return { sec: (best + Math.max(-0.5, Math.min(0.5, off))) * HOP_SEC, conf: Math.max(0, b / zero) }
}

export function autoTrim(x: Float32Array, rate: number): TrimResult {
  const env = envelope(x, rate)
  const hop = Math.round(HOP_SEC * rate)
  if (env.length < 10) return { start: 0, len: x.length, how: 'none' }
  const sorted = Float32Array.from(env).sort()
  const floor = sorted[Math.floor(sorted.length * 0.1)]
  const peak = sorted[sorted.length - 1]
  const thr = Math.max(floor * 4, peak * 0.06, 0.002)
  if (peak < 0.003) return { start: 0, len: x.length, how: 'none' } // nothing played

  // 1. Start: the first loud hop; back through a soft swell into it (hops still clearly over the noise, up to
  // 0.5 s); then to the first sample over half the threshold; less a 20 ms run-up.
  let h0 = 0
  while (h0 < env.length && env[h0] < thr) h0++
  let hs = h0
  const soft = Math.max(floor * 3, 0.0005)
  while (hs > 0 && h0 - hs < 50 && env[hs - 1] > soft) hs--
  let s = hs * hop
  if (hs === h0) {
    const back = Math.max(0, s - hop)
    for (let i = back; i < s + hop && i < x.length; i++)
      if (Math.abs(x[i]) > thr * 0.5) {
        s = i
        break
      }
  }
  const start = Math.max(0, s - Math.round(0.02 * rate))
  const avail = x.length - start

  // 2. End, from the pulse.
  const beat = beatPeriod(env, Math.floor(start / hop))
  if (beat && beat.conf > 0.25) {
    const b = beat.sec * rate
    const pad = 0.2 * b // a close up to a fifth of a beat early is fine: pad with silence
    const bars = Math.round(avail / (4 * b))
    if (bars >= 1 && Math.abs(avail - bars * 4 * b) < b && bars * 4 * b <= avail + pad)
      return { start, len: Math.round(bars * 4 * b), how: 'bars', bpm: Math.round(600 / beat.sec) / 10, beats: bars * 4 }
    let beats = Math.round(avail / b)
    if (beats * b > avail + pad) beats--
    if (beats >= 2) return { start, len: Math.round(beats * b), how: 'beats', bpm: Math.round(600 / beat.sec) / 10, beats }
  }

  // No clear pulse: cut only a long silence at the end (over 0.4 s), keeping 0.25 s of ring-out.
  let h1 = env.length - 1
  while (h1 > h0 && env[h1] < Math.max(floor * 2, thr * 0.25)) h1--
  const end = Math.min(x.length, (h1 + 1) * hop + Math.round(0.25 * rate))
  if (x.length - end > 0.4 * rate) return { start, len: end - start, how: 'silence' }
  return { start, len: avail, how: start > 0.05 * rate ? 'start' : 'none' }
}

/**
 * The trimmed loop: the frames from `start`, `len` long. `x` is the whole take, the tail recorded after the close
 * included: what runs past the loop's end (up to 0.3 s) is folded onto its start, with a 2 ms fade-in there. A loop
 * longer than the take is padded with silence, the sound fading out over 5 ms before it.
 */
export function applyTrim(x: Float32Array, t: TrimResult, rate: number): Float32Array {
  const out = new Float32Array(t.len)
  const have = Math.max(0, Math.min(x.length, t.start + t.len) - t.start)
  out.set(x.subarray(t.start, t.start + have))
  if (have < t.len) {
    const f = Math.min(have, Math.round(0.005 * rate))
    for (let i = 0; i < f; i++) out[have - 1 - i] *= i / f
  }
  const end = t.start + t.len
  const tail = end < x.length ? x.subarray(end, Math.min(x.length, end + Math.round(0.3 * rate), end + Math.floor(t.len / 4))) : new Float32Array(0)
  LoopCore.seam(out, tail, Math.round(0.002 * rate))
  return out
}
