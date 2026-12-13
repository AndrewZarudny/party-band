import { describe, expect, it } from 'vitest'
import { BEATS, BEAT_STYLES, VEL, beatHits, fitBars, steps } from '../beatPatterns'
import { SOUNDS } from '../sounds'

describe('drum beats', () => {
  it('every pattern has exactly grid × bars steps of known letters, and fills are one bar', () => {
    for (const b of BEATS) {
      for (const p of Object.values(b.parts)) {
        expect(steps(p!)).toHaveLength(b.grid * b.bars)
        expect(steps(p!)).toMatch(/^[Xxog-]+$/)
      }
      for (const p of Object.values(b.fill ?? {})) expect(steps(p!)).toHaveLength(b.grid)
      expect(BEAT_STYLES).toContain(b.style)
    }
  })

  it('covers the asked-for styles', () => {
    const ids = BEATS.map((b) => b.id)
    for (const id of ['ambient-pulse', 'downtempo', 'lofi', 'pop', 'rock', 'shuffle', 'six-eight', 'sleigh-ride', 'scifi-pulse']) expect(ids).toContain(id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('repeats the pattern over the loop, crashes only on bar 1 and fills the last bar', () => {
    const rock = BEATS.find((b) => b.id === 'rock')!
    const h = beatHits(rock, 4)
    expect(h.filter((x) => x.voice === 'crash').map((x) => x.step)).toEqual([0])
    expect(h.some((x) => x.voice === 'tomH' && x.step >= 48)).toBe(true)
    expect(h.some((x) => x.voice === 'tomH' && x.step < 48)).toBe(false)
    expect(Math.max(...h.map((x) => x.step))).toBeLessThan(64)
    // One bar: no fill.
    expect(beatHits(rock, 1).some((x) => x.voice === 'tomH')).toBe(false)
    expect(h.every((x) => Object.values(VEL).includes(x.vel))).toBe(true)
  })

  it('fits whole bars into a loop, nudging the tempo', () => {
    expect(fitBars(8, 120)).toEqual({ bars: 4, bpm: 120 })
    const f = fitBars(7.7, 120) // a free loop a little short of 4 bars
    expect(f.bars).toBe(4)
    expect(f.bpm).toBeCloseTo(124.68, 1)
    expect(fitBars(0.5, 60).bars).toBe(1)
  })

  it('every beat is a looping pad sound in Drums', () => {
    for (const b of BEATS) expect(SOUNDS.find((s) => s.id === `beat:${b.id}`)).toMatchObject({ group: 'Drums', loops: true })
  })
})
