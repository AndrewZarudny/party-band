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
