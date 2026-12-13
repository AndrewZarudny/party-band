import { describe, expect, it } from 'vitest'
import { defaultName, isSampleId, searchSamples } from '../samples'

describe('saved loops', () => {
  it('get a time-of-day name, made unique', () => {
    const d = new Date(2026, 11, 13, 9, 5)
    expect(defaultName(d, [])).toBe('Loop, 09:05')
    expect(defaultName(d, ['Loop, 09:05', 'Loop, 09:05 (2)'])).toBe('Loop, 09:05 (3)')
  })
  it('are found by name and by "loop"', () => {
    const all = [
      { id: 'sample:a', name: 'Rainy arpeggio', addedAt: 2, sec: 8 },
      { id: 'sample:b', name: 'Drone in A', addedAt: 1, sec: 4 },
    ]
    expect(searchSamples('rainy', all).map((s) => s.id)).toEqual(['sample:a'])
    expect(searchSamples('loop', all).length).toBe(2)
    expect(isSampleId('sample:a')).toBe(true)
    expect(isSampleId('amb:pad')).toBe(false)
  })
})
