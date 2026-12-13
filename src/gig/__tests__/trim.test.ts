import { describe, expect, it } from 'vitest'
import { applyTrim, autoTrim } from '../trim'

const RATE = 8000

/** Plucks (decaying tone bursts) at the given times, over a faint noise floor. */
function take(sec: number, hits: number[], noise = 0.001): Float32Array {
  const x = new Float32Array(Math.round(sec * RATE))
  let seed = 1
  for (let i = 0; i < x.length; i++) {
    seed = (seed * 16807) % 2147483647
    x[i] = (seed / 2147483647 - 0.5) * 2 * noise
  }
  for (const t of hits) {
    const s = Math.round(t * RATE)
    for (let i = 0; i < 0.25 * RATE && s + i < x.length; i++) x[s + i] += 0.5 * Math.exp(-i / (0.06 * RATE)) * Math.sin((2 * Math.PI * 220 * i) / RATE)
  }
  return x
}

describe('autoTrim', () => {
  it('cuts the silence before the first note', () => {
    // 1.3 s of nothing, then a beat every 0.5 s (120 BPM) for 2 bars, closed exactly.
    const hits = Array.from({ length: 8 }, (_, k) => 1.3 + k * 0.5)
    const t = autoTrim(take(1.3 + 4, hits), RATE)
    expect(t.start / RATE).toBeGreaterThan(1.28)
    expect(t.start / RATE).toBeLessThan(1.3)
  })

  it('fits a late close to whole bars of the beat', () => {
    // 0.8 s late start, 2 bars at 120 BPM (4 s), closed 0.35 s late.
    const hits = Array.from({ length: 8 }, (_, k) => 0.8 + k * 0.5)
    const t = autoTrim(take(0.8 + 4 + 0.35, hits), RATE)
    expect(t.how).toBe('bars')
    expect(t.beats).toBe(8)
    expect(t.bpm).toBeCloseTo(120, 0)
    expect(Math.abs(t.len / RATE - 4)).toBeLessThan(0.03)
  })

  it('pads a slightly early close up to the bar', () => {
    const hits = Array.from({ length: 16 }, (_, k) => 0.5 + k * 0.6) // 100 BPM, 4 bars = 9.6 s
    const t = autoTrim(take(0.5 + 9.6 - 0.08, hits), RATE)
    expect(t.how).toBe('bars')
    expect(t.beats).toBe(16)
    expect(Math.abs(t.len / RATE - 9.6)).toBeLessThan(0.05)
    expect(applyTrim(take(0.5 + 9.6 - 0.08, hits), t, RATE).length).toBe(t.len)
  })

  it('with no pulse, cuts only a long silence at the end', () => {
    // One long swell at 0.6 s, then 2 s of nothing.
    const t = autoTrim(take(4, [0.6]), RATE)
    expect(t.start / RATE).toBeCloseTo(0.6, 1)
    expect(['silence', 'start']).toContain(t.how)
    expect((t.start + t.len) / RATE).toBeLessThan(1.4)
  })

  it('leaves silence alone', () => {
    const x = take(3, [])
    expect(autoTrim(x, RATE)).toEqual({ start: 0, len: x.length, how: 'none' })
  })
})
