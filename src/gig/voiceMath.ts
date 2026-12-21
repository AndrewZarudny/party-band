// Pure helpers for recording the voice over the loops: where a take sits in the loop, and its level. No audio
// APIs here, so tests can run them.

/** Where in the loop (0 … loopSec) something heard at audio time `at` falls; null with no loop. */
export function loopOffset(at: number, origin: number | null, loopSec: number): number | null {
  if (origin === null || !(loopSec > 0)) return null
  const p = (((at - origin) % loopSec) + loopSec) % loopSec
  // A hair before the top is the top (rounding), not a whole loop later.
  return loopSec - p < 1e-4 ? 0 : p
}

/** Frames to drop from a take's front so that it starts with what reached the app at `from` (0: keep it all). */
export function leadFrames(startedAt: number, from: number, rate: number): number {
  return Math.max(0, Math.round((from - startedAt) * rate))
}

/** Joins the blocks of a mono take, `skip` frames in. */
export function joinBlocks(blocks: Float32Array[], skip = 0): Float32Array {
  const total = blocks.reduce((n, b) => n + b.length, 0)
  const out = new Float32Array(Math.max(0, total - skip))
  let o = -skip
  for (const b of blocks) {
    if (o + b.length > 0) out.set(o < 0 ? b.subarray(-o) : b, Math.max(0, o))
    o += b.length
  }
  return out
}

/**
 * Makes a take ready to keep, in place: turned down if gain pushed it over full scale (the audio is floating point
 * until the file is written, so nothing is lost), with 5 ms fades so its ends don't click. Returns its peak as sung.
 */
export function finishTake(x: Float32Array, rate: number): number {
  let peak = 0
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]))
  if (peak > 0.98) for (let i = 0; i < x.length; i++) x[i] *= 0.98 / peak
  const f = Math.min(Math.round(0.005 * rate), x.length >> 1)
  for (let i = 0; i < f; i++) {
    x[i] *= i / f
    x[x.length - 1 - i] *= i / f
  }
  return peak
}

/** Bluetooth headset mics switch to a phone-call codec: worth a warning before recording with one. */
export const looksBluetooth = (label: string) => /airpods|bluetooth|beats|buds|hands-?free|headset \(|wh-1000|wf-1000/i.test(label)
