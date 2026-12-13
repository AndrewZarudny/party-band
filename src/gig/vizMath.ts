// Pure helpers for the Mix visualizer: log-spaced frequency bands and where the loop and the beat are.

/** `n` bands spaced evenly on a log scale from `lo` to `hi` Hz, as [from, to) FFT bin ranges (at least 1 bin). */
export function logBands(n: number, lo: number, hi: number, rate: number, fftSize: number): [number, number][] {
  const binHz = rate / fftSize
  const maxBin = fftSize / 2
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const f0 = lo * Math.pow(hi / lo, i / n)
    const f1 = lo * Math.pow(hi / lo, (i + 1) / n)
    const a = Math.min(maxBin - 1, Math.max(1, Math.floor(f0 / binHz)))
    const b = Math.min(maxBin, Math.max(a + 1, Math.ceil(f1 / binHz)))
    out.push([a, b])
  }
  return out
}

/** Band levels 0–1 from byte frequency data: the loudest bin in each band. */
export function bandLevels(bins: Uint8Array, bands: [number, number][], out: Float32Array): Float32Array {
  for (let i = 0; i < bands.length; i++) {
    let m = 0
    for (let k = bands[i][0]; k < bands[i][1]; k++) if (bins[k] > m) m = bins[k]
    out[i] = m / 255
  }
  return out
}

export interface Clock {
  loop: number | null // 0–1 through the loop, or null with no loop playing
  beat: number | null // 0–3, the beat in the bar, or null
  beatPhase: number // 0–1 through the current beat (for the pulse), 0 with no beat
}

/** Where the loop and the beat are at audio time `t`. The beat counts from the loop's top at `bpm`. */
export function clockAt(t: number, origin: number | null, loopSec: number, bpm: number, playing: boolean): Clock {
  if (!playing || origin === null || !(loopSec > 0)) return { loop: null, beat: null, beatPhase: 0 }
  const since = t - origin
  const loop = (((since % loopSec) + loopSec) % loopSec) / loopSec
  const beatSec = 60 / Math.max(20, bpm)
  const inLoop = loop * loopSec
  const beats = inLoop / beatSec
  return { loop, beat: Math.floor(beats) % 4, beatPhase: beats - Math.floor(beats) }
}

// ---- The goal line: where a balanced mix sits, band by band ------------------------------------------------
// A well-balanced mix (any style, ambient included) falls off gently toward the top: about 4.5 dB per octave on
// an FFT display above 250 Hz, flat-ish below down to 80 Hz, rolling off under 60 Hz and over 10 kHz. The goal
// is that shape, slid up or down to the mix's own level, so it shows balance, not loudness.

/** The goal's shape at `f` Hz, in dB (0 at 250 Hz). */
export function goalShapeDb(f: number): number {
  let d = f > 250 ? -4.5 * Math.log2(f / 250) : 0
  if (f < 60) d -= 12 * Math.log2(60 / f)
  if (f > 10000) d -= 6 * Math.log2(f / 10000)
  return d
}

/** Analyser byte (0–255) to dB, for an analyser set to −90…−15 dB. */
export const byteDb = (v: number) => -90 + (v / 255) * 75

/** Centre frequency of each log band from `lo` to `hi` Hz. */
export const bandFreqs = (n: number, lo: number, hi: number) => Array.from({ length: n }, (_, i) => lo * Math.pow(hi / lo, (i + 0.5) / n))

/** The goal per band (dB), slid to the mix's level over 150 Hz–4 kHz. Null when the mix is too quiet to judge. */
export function goalFor(mixDb: ArrayLike<number>, freqs: number[]): Float32Array | null {
  let sum = 0
  let n = 0
  for (let i = 0; i < freqs.length; i++)
    if (freqs[i] >= 150 && freqs[i] <= 4000) {
      sum += mixDb[i] - goalShapeDb(freqs[i])
      n++
    }
  if (!n) return null
  const off = sum / n
  if (off + goalShapeDb(1000) < -72) return null // near silence
  return Float32Array.from(freqs, (f) => goalShapeDb(f) + off)
}

export const REGIONS = [
  { name: 'Bass', lo: 40, hi: 150 },
  { name: 'Low mids', lo: 150, hi: 500 },
  { name: 'Mids', lo: 500, hi: 2000 },
  { name: 'Presence', lo: 2000, hi: 6000 },
  { name: 'Air', lo: 6000, hi: 14000 },
] as const

export type Source = 'guitar' | 'loops' | 'pads'
const SOURCE_NAME: Record<Source, string> = { guitar: 'the guitar', loops: 'the loops', pads: 'the pads' }

/** How far each region is from the goal, in dB (mix minus goal, averaged over the region's bands). */
export function regionOffsets(mixDb: ArrayLike<number>, goal: ArrayLike<number>, freqs: number[]): number[] {
  return REGIONS.map((r) => {
    let s = 0
    let n = 0
    for (let i = 0; i < freqs.length; i++)
      if (freqs[i] >= r.lo && freqs[i] < r.hi) {
        s += mixDb[i] - goal[i]
        n++
      }
    return n ? s / n : 0
  })
}

/**
 * One line of advice from the region offsets: the region furthest off (over 6 dB), and what to do about it.
 * `loudest[r]`: the source loudest in region r (to name what to turn down), null when nothing plays there.
 */
export function goalAdvice(offsets: number[], loudest: (Source | null)[]): { text: string; ok: boolean } {
  let worst = -1
  for (let r = 0; r < offsets.length; r++) if (Math.abs(offsets[r]) > 6 && (worst < 0 || Math.abs(offsets[r]) > Math.abs(offsets[worst]))) worst = r
  if (worst < 0) return { text: 'On the goal: a balanced mix. Keep it there.', ok: true }
  const d = Math.round(offsets[worst])
  const who = loudest[worst] ? SOURCE_NAME[loudest[worst]!] : null
  const over = d > 0
  const name = REGIONS[worst].name
  const tips: Record<string, [string, string]> = {
    Bass: [`turn ${who ?? 'the loops or pads'} down, or let Auto-mix trim the low end`, 'add a low drone or bass pad, or play a low note'],
    'Low mids': [`muddy: turn ${who ?? 'the loops'} down a little, or play higher up the neck`, 'thin: add a warm pad or strum lower chords'],
    Mids: [`boxy: turn ${who ?? 'the guitar'} down, or switch to a cleaner tone`, 'hollow: bring the guitar up, or play fuller chords'],
    Presence: [`harsh: turn ${who ?? 'the guitar'} down, or less treble or drive on the amp`, 'dull: more treble on the amp, or a brighter pad or bell'],
    Air: [`hissy: turn ${who ?? 'the pads'} down, or less shimmer`, 'closed: add shimmer, a bell or a breathy vocal'],
  }
  return { text: `${name} ${over ? '+' : ''}${d} dB from the goal: ${tips[name][over ? 0 : 1]}.`, ok: false }
}
