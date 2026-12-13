import { describe, expect, it } from 'vitest'
import { SOUNDS, searchSounds } from '../sounds'

describe('sample browser search', () => {
  it('finds by name, description and kind, with every word', () => {
    expect(searchSounds('bell', 'All').map((s) => s.id)).toEqual(expect.arrayContaining(['amb:bell', 'xmas:chimes', 'xmas:jingle']))
    expect(searchSounds('c major', 'All').every((s) => s.id.startsWith('xmas:'))).toBe(true)
    expect(searchSounds('choir loop', 'Christmas').map((s) => s.id)).toEqual(['xmas:choir'])
    expect(searchSounds('', 'Drums')).toHaveLength(SOUNDS.filter((s) => s.group === 'Drums').length)
    expect(searchSounds('zzzz', 'All')).toHaveLength(0)
  })
  it('every sound has a description', () => {
    for (const s of SOUNDS) expect(s.desc?.length).toBeGreaterThan(5)
  })
})
