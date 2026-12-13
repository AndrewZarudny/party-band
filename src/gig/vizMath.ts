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
