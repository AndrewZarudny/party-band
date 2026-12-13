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
    expect(t.start / RATE).toBeGreaterThan(1.27) // a 20 ms run-up before the attack
    expect(t.start / RATE).toBeLessThan(1.29)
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

describe('the trimmed seam', () => {
  it('keeps a slow swell whole: the start goes back to where it rises out of the noise', () => {
    const x = take(4, [])
    const s0 = Math.round(1 * RATE)
    // A volume swell over 0.3 s from 1 s, then held.
    for (let i = 0; i < 2 * RATE; i++) x[s0 + i] += Math.min(1, i / (0.3 * RATE)) * 0.4 * Math.sin((2 * Math.PI * 220 * i) / RATE)
    const t = autoTrim(x, RATE)
    expect(t.start / RATE).toBeLessThan(1.05)
    expect(t.start / RATE).toBeGreaterThan(0.9)
  })

  it('folds what was played past the loop end onto its start, so a held note does not cut off', () => {
    const x = new Float32Array(RATE * 2)
    for (let i = 0; i < x.length; i++) x[i] = i >= 0.9 * RATE ? 0.5 : 0 // a note from 0.9 s, still on at 1.0 s
    const out = applyTrim(x, { start: 0, len: RATE, how: 'start' }, RATE)
    expect(out.length).toBe(RATE)
    expect(out[out.length - 1]).toBeCloseTo(0.5) // no fade-out at the end any more
    expect(out[0]).toBeCloseTo(0.5) // the seam: the end runs straight on into the carried tail
    expect(out[Math.round(0.125 * RATE)]).toBeCloseTo(0.25, 1) // fading out (the tail is a quarter of this 1 s loop)

    expect(out[Math.round(0.31 * RATE)]).toBe(0)
  })
})
