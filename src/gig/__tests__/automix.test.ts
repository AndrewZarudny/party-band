import { describe, expect, it } from 'vitest'
import { BANDS, gatedLoudness, octaveBands, planMix, type Measure } from '../automix'

const flat = (lufs: number, tilt: number[] = []): Measure => ({ lufs, bands: BANDS.map((_, i) => lufs + (tilt[i] ?? 0)) })
const db = (g: number) => 20 * Math.log10(g)
const cur = { tracks: [1, 1, 1, 1], loops: 1, pads: 1 }

describe('gatedLoudness', () => {
  it('a steady block reads its own level', () => {
    // A full-scale sine has mean square 0.5: −0.691 + 10·log10(0.5) ≈ −3.70 LUFS.
    expect(gatedLoudness([0.5, 0.5, 0.5])).toBeCloseTo(-3.7, 1)
  })
  it('silence and very quiet gaps do not pull it down', () => {
    const loud = Array(10).fill(0.01)
    expect(gatedLoudness([...loud, ...Array(10).fill(0)])).toBeCloseTo(gatedLoudness(loud), 5)
    expect(gatedLoudness([...loud, ...Array(10).fill(1e-6)])).toBeCloseTo(gatedLoudness(loud), 5)
  })
  it('all silent is −Infinity', () => {
    expect(gatedLoudness([0, 0])).toBe(-Infinity)
  })
})

describe('octaveBands', () => {
  it('puts a tone in its octave', () => {
    const hz = 48000 / 4096
    const spec = new Float32Array(2048).fill(-200)
    spec[Math.round(1000 / hz)] = -20
    const b = octaveBands(spec, hz)
    expect(b[BANDS.indexOf(1000)]).toBeCloseTo(-20, 3)
    expect(b[BANDS.indexOf(250)]).toBeLessThan(-150)
  })
})

describe('planMix', () => {
  it('returns nothing when nothing played', () => {
    expect(planMix({ guitar: null, tracks: [null, null, null, null], pads: null }, cur)).toBeNull()
  })

  it('evens out the loops and sits them 3 dB under the guitar', () => {
    const plan = planMix({ guitar: flat(-18), tracks: [flat(-18), flat(-24), null, null], pads: null }, cur)!
    // Two layers, each 3 dB under the share: −18 − 3 − 3 = −24 LUFS each.
    expect(db(plan.tracks[0]! * plan.loops)).toBeCloseTo(-6, 1)
    expect(db(plan.tracks[1]! * plan.loops)).toBeCloseTo(0, 1)
    expect(plan.tracks[2]).toBeNull()
    expect(plan.pads).toBeNull()
  })

  it('uses the Loops fader when a track needs more than its own fader gives', () => {
    const plan = planMix({ guitar: flat(-12), tracks: [flat(-30), null, null, null], pads: null }, cur)!
    expect(plan.loops).toBeGreaterThan(1)
    expect(plan.loops).toBeLessThanOrEqual(1.5)
    expect(plan.tracks[0]).toBeLessThanOrEqual(1.5)
  })

  it('sets the pads 6 dB under the guitar, allowing for the Pads fader', () => {
    const plan = planMix({ guitar: flat(-18), tracks: [flat(-21), null, null, null], pads: flat(-20) }, { ...cur, pads: 0.5 })!
    // Pads were −20 with the fader at −6 dB, so −14 before it; target −24 → −10 dB.
    expect(db(plan.pads!)).toBeCloseTo(-10, 0)
  })

  it('without a guitar keeps the loudest loop where it is', () => {
    const plan = planMix({ guitar: null, tracks: [flat(-16), flat(-22), null, null], pads: null }, cur)!
    expect(db(plan.tracks[0]! * plan.loops)).toBeCloseTo(-3, 1)
    expect(db(plan.tracks[1]! * plan.loops)).toBeCloseTo(3, 1)
  })

  it('cuts mud in the loops and makes a pocket where the guitar speaks', () => {
    const muddy = [0, 2, 8, 3, -2, -6, -10, -16]
    const bright = [-12, -8, -4, 0, 3, 8, 2, -6]
    const plan = planMix({ guitar: flat(-18, bright), tracks: [flat(-20, muddy), flat(-20, muddy), null, null], pads: null }, cur)!
    expect(plan.polish.mudHz).toBe(250)
    expect(plan.polish.mudDb).toBeLessThan(0)
    expect(plan.polish.mudDb).toBeGreaterThanOrEqual(-4)
    expect(plan.polish.pocketHz).toBe(2000)
    expect(plan.polish.pocketDb).toBeLessThan(0)
    expect(plan.polish.glue).toBe(true)
  })

  it('leaves a balanced, flat mix alone', () => {
    const plan = planMix({ guitar: flat(-18), tracks: [flat(-24), flat(-24), null, null], pads: null }, cur)!
    expect(plan.tracks[0]).toBeCloseTo(1, 2)
    expect(plan.polish.mudDb).toBe(0)
  })
})
