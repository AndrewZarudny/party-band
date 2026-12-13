import { describe, expect, it } from 'vitest'
import { gateThreshold } from '../gate'

describe('gate threshold', () => {
  it('is off at 0 and rises with the knob, as before', () => {
    expect(gateThreshold(0)).toBe(0)
    expect(gateThreshold(1)).toBeCloseTo(0.00096)
    expect(gateThreshold(10)).toBeGreaterThan(gateThreshold(5))
  })
})
