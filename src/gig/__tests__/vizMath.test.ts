import { describe, expect, it } from 'vitest'
import { bandLevels, clockAt, logBands } from '../vizMath'

describe('the visualizer helpers', () => {
  it('log bands cover the range in order, each at least one bin', () => {
    const b = logBands(48, 40, 16000, 48000, 2048)
    expect(b.length).toBe(48)
    for (let i = 0; i < b.length; i++) {
      expect(b[i][1]).toBeGreaterThan(b[i][0])
      if (i) expect(b[i][0]).toBeGreaterThanOrEqual(b[i - 1][0])
    }
    expect(b[47][1]).toBeLessThanOrEqual(1024)
  })

  it('band level is the loudest bin in the band', () => {
    const bins = new Uint8Array(16)
    bins[5] = 255
    bins[6] = 51
    const l = bandLevels(bins, [[4, 6], [6, 8]], new Float32Array(2))
    expect(l[0]).toBe(1)
    expect(l[1]).toBeCloseTo(0.2)
  })

  it('knows where the loop and the beat are', () => {
    // A 4 s loop (2 bars at 120 BPM) from t = 10.
    const c = clockAt(15.25, 10, 4, 120, true)
    expect(c.loop).toBeCloseTo(0.3125)
    expect(c.beat).toBe(2)
    expect(c.beatPhase).toBeCloseTo(0.5)
    expect(clockAt(15, null, 0, 120, true)).toEqual({ loop: null, beat: null, beatPhase: 0 })
    expect(clockAt(15, 10, 4, 120, false).loop).toBeNull()
  })
})

describe('the goal line', () => {
  it('falls about 4.5 dB an octave above 250 Hz and rolls off at the ends', async () => {
    const { goalShapeDb } = await import('../vizMath')
    expect(goalShapeDb(250)).toBe(0)
    expect(goalShapeDb(1000)).toBeCloseTo(-9)
    expect(goalShapeDb(30)).toBeCloseTo(-12)
    expect(goalShapeDb(20000)).toBeLessThan(goalShapeDb(10000) - 4.5)
  })

  it('a mix shaped like the goal is on it, at any level; a muddy one is told what to do', async () => {
    const { bandFreqs, goalFor, goalShapeDb, regionOffsets, goalAdvice } = await import('../vizMath')
    const f = bandFreqs(96, 30, 16000)
    const flat = f.map((x) => goalShapeDb(x) - 30)
    const g = goalFor(flat, f)!
    expect(regionOffsets(flat, g, f).every((o) => Math.abs(o) < 0.01)).toBe(true)
    expect(goalAdvice(regionOffsets(flat, g, f), [null, null, null, null, null]).ok).toBe(true)
    const muddy = f.map((x, i) => flat[i] + (x >= 150 && x < 500 ? 12 : 0))
    const off = regionOffsets(muddy, goalFor(muddy, f)!, f)
    const a = goalAdvice(off, [null, 'loops', null, null, null])
    expect(a.ok).toBe(false)
    expect(a.text).toMatch(/^Low mids \+\d+ dB/)
    expect(a.text).toContain('the loops')
    expect(goalFor(f.map(() => -90), f)).toBeNull()
  })
})
