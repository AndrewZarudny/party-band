import { describe, expect, it } from 'vitest'
import { COMMON_BPM, parseBpm } from '../bpm'

describe('BPM box', () => {
  it('takes what was typed, kept in range', () => {
    expect(parseBpm('120')).toBe(120)
    expect(parseBpm(' 97.6 ')).toBe(98)
    expect(parseBpm('1')).toBe(40) // only once committed: typing "1" on the way to "120" isn't committed
    expect(parseBpm('999')).toBe(240)
    expect(parseBpm('')).toBeNull()
    expect(parseBpm('abc')).toBeNull()
  })
  it('offers 120 among the common tempos', () => {
    expect(COMMON_BPM).toContain(120)
  })
})
