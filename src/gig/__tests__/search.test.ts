import { describe, expect, it } from 'vitest'
import { SOUNDS, searchSounds } from '../sounds'

describe('sample browser search', () => {
  it('finds by name, description and kind, with every word', () => {
    expect(searchSounds('bell', 'All').map((s) => s.id)).toEqual(expect.arrayContaining(['amb:bell', 'xmas:chimes', 'xmas:jingle']))
    expect(searchSounds('c major', 'All').map((s) => s.id)).toEqual(expect.arrayContaining(['xmas:choir', 'vox:oohmaj']))
    expect(searchSounds('choir loop', 'Christmas').map((s) => s.id)).toEqual(['xmas:choir'])
    expect(searchSounds('', 'Drums')).toHaveLength(SOUNDS.filter((s) => s.group === 'Drums').length)
    expect(searchSounds('zzzz', 'All')).toHaveLength(0)
  })
  it('every sound has a description', () => {
    for (const s of SOUNDS) expect(s.desc?.length).toBeGreaterThan(5)
  })
})

describe('favorite sounds', () => {
  it('lists starred sounds first, and alone under Favorites', () => {
    const favs = ['vox:angel', 'amb:bell']
    const all = searchSounds('', 'All', favs).map((s) => s.id)
    expect(all.slice(0, 2).sort()).toEqual([...favs].sort())
    expect(searchSounds('', 'Favorites', favs).map((s) => s.id).sort()).toEqual([...favs].sort())
    expect(searchSounds('', 'Favorites', [])).toHaveLength(0)
    expect(searchSounds('', 'Vocals', favs)[0].id).toBe('vox:angel')
  })
  it('has at least 12 vocal sounds', () => {
    expect(SOUNDS.filter((s) => s.group === 'Vocals').length).toBeGreaterThanOrEqual(12)
  })
})
