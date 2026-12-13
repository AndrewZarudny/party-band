import { describe, expect, it } from 'vitest'
import { PRESETS, isOn, liveTone, presetByName, withBlock } from '../tone'

describe('tone builder blocks', () => {
  const lead = presetByName('Blues lead (drive pedal)')

  it('a block switched off plays as turned down but keeps its knobs', () => {
    const off = withBlock(lead, 'drive', false)
    expect(isOn(off, 'drive')).toBe(false)
    expect(off.drive).toBe(6)
    expect(liveTone(off).drive).toBe(0)
    expect(liveTone(off).reverb).toBe(lead.reverb)
  })

  it('switching back on brings the same setting back, and leaves no empty list behind', () => {
    const back = withBlock(withBlock(lead, 'drive', false), 'drive', true)
    expect(back.off).toBeUndefined()
    expect(liveTone(back)).toEqual(lead)
  })

  it('the cab switch turns the built-in cabinet off', () => {
    expect(liveTone(withBlock(PRESETS[0], 'cab', false)).cab).toBe(false)
  })

  it('starting points have unique names', () => {
    expect(new Set(PRESETS.map((p) => p.name)).size).toBe(PRESETS.length)
  })
})
