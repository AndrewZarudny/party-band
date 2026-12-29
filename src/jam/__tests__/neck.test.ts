import { describe, expect, it } from 'vitest'
import { FRETS, SCALE_LEN, fretX, neckGlows, noteX, stringZ } from '../neck'

describe('the 3D neck', () => {
  it('spaces frets like a real neck', () => {
    expect(fretX(0)).toBe(0)
    expect(fretX(12)).toBeCloseTo(SCALE_LEN / 2)
    for (let f = 1; f < FRETS; f++) expect(noteX(f + 1)).toBeGreaterThan(noteX(f))
  })
  it('puts the low E nearest the viewer', () => {
    expect(stringZ(0, 5)).toBeGreaterThan(stringZ(5, 5))
  })
  it('lights the chord: A minor at the 5th fret', () => {
    const g = neckGlows([9, 0, 4], 9, [7, 11, 2], 4, 8)
    const at = (string: number, fret: number) => g.find((n) => n.string === string && n.fret === fret)
    expect(at(0, 5)).toEqual({ string: 0, fret: 5, kind: 'root', a: 1 })
    expect(at(0, 8)?.kind).toBe('tone')
    expect(at(0, 17)?.a).toBeLessThan(1)
    // G is only in the next chord: shown inside the position, not elsewhere.
    expect(at(1, 5)?.kind).toBe('next')
    expect(at(0, 3)).toBeUndefined()
  })
  it('counts a note in both chords as the current one', () => {
    expect(neckGlows([9, 0, 4], 9, [9], 4, 8).some((n) => n.kind === 'next')).toBe(false)
  })
})
