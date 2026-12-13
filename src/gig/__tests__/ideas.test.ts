import { describe, expect, it } from 'vitest'
import { BUILT_IN_IDEAS, tokens } from '../ideas'

describe('gig ideas', () => {
  it('has six ready-made ideas with steps', () => {
    expect(BUILT_IN_IDEAS).toHaveLength(6)
    for (const i of BUILT_IN_IDEAS) {
      expect(i.steps.length).toBeGreaterThanOrEqual(4)
      expect([1, 2, 4, 8]).toContain(i.bars)
    }
    expect(new Set(BUILT_IN_IDEAS.map((i) => i.title)).size).toBe(6)
  })

  it('splits markup into bold, italic and keys', () => {
    expect(tokens('Press [Q] and play **Am7** with _Click_ on.')).toEqual([
      { t: 'text', s: 'Press ' },
      { t: 'kbd', s: 'Q' },
      { t: 'text', s: ' and play ' },
      { t: 'b', s: 'Am7' },
      { t: 'text', s: ' with ' },
      { t: 'i', s: 'Click' },
      { t: 'text', s: ' on.' },
    ])
    expect(tokens('plain')).toEqual([{ t: 'text', s: 'plain' }])
  })

  it('uses only tones that exist', async () => {
    const { PRESETS } = await import('../../audio/tone')
    const names = PRESETS.map((p) => p.name)
    for (const i of BUILT_IN_IDEAS) expect(names).toContain(i.tone)
  })
})
