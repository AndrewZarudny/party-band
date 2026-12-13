import { describe, expect, it } from 'vitest'
import { MAX_PADS, THEMES } from '../themes'
import { SOUNDS } from '../sounds'
import { XMAS_IDEAS, ideasFor } from '../ideas'
import { PRESETS } from '../../audio/tone'

describe('gig themes', () => {
  it('every theme fills all 16 pads with sounds that exist', () => {
    for (const t of THEMES) {
      expect(t.pads).toHaveLength(MAX_PADS)
      for (const p of t.pads) expect(SOUNDS.some((s) => s.id === p.sound)).toBe(true)
    }
  })

  it('the Christmas theme has its own ideas, with tones that exist and only pads 1-8', () => {
    expect(ideasFor('xmas')).toBe(XMAS_IDEAS)
    expect(XMAS_IDEAS.length).toBe(5)
    for (const i of XMAS_IDEAS) {
      expect(PRESETS.map((p) => p.name)).toContain(i.tone)
      for (const s of i.steps) for (const m of s.text.matchAll(/\[(\d+)\]/g)) expect(Number(m[1])).toBeLessThanOrEqual(8)
    }
  })
})
