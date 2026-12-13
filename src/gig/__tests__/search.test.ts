import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { SOUNDS, searchSounds } from '../sounds'
import { PACK } from '../vocalPack'

describe('sample browser search', () => {
  it('finds by name, description and kind, with every word', () => {
    expect(searchSounds('bell', 'All').map((s) => s.id)).toEqual(expect.arrayContaining(['amb:bell', 'xmas:chimes', 'xmas:jingle']))
    expect(searchSounds('c major', 'All').map((s) => s.id)).toEqual(expect.arrayContaining(['xmas:choir', 'vox:oohmaj']))
    expect(searchSounds('choir loop', 'Christmas')[0].id).toBe('xmas:choir')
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

describe('CC0 vocal pack', () => {
  const ids = (q: string, g: Parameters<typeof searchSounds>[1] = 'All') => searchSounds(q, g).map((s) => s.id)

  it('ships every file, each from Freesound under CC0, with a unique id', () => {
    expect(PACK.length).toBeGreaterThanOrEqual(100)
    expect(new Set(PACK.map((p) => p.id)).size).toBe(PACK.length)
    expect(new Set(PACK.map((p) => p.file.toLowerCase())).size).toBe(PACK.length)
    for (const p of PACK) {
      expect(existsSync(`public/samples/vocals/${p.file}`), p.file).toBe(true)
      expect(p.src.license).toBe('CC0-1.0')
      expect(p.src.licenseUrl).toMatch(/creativecommons\.org\/publicdomain\/zero\/1\.0/)
      expect(p.src.url).toMatch(/^https:\/\/freesound\.org\/people\/[^/]+\/sounds\/\d+\/$/)
      expect(p.file).toMatch(/^[a-z0-9-]+\.ogg$/)
    }
    const credits = readFileSync('public/samples/vocals/CREDITS.md', 'utf8')
    for (const p of PACK) expect(credits).toContain(p.src.url)
  })

  it('lists the pack under its own group, and under Vocals and Christmas', () => {
    expect(searchSounds('', 'Vocal pack')).toHaveLength(PACK.length)
    expect(ids('', 'Vocals')).toEqual(expect.arrayContaining(['vox:choir', PACK[0].id]))
    const xmas = PACK.filter((p) => p.cat === 'Christmas').map((p) => p.id)
    expect(ids('', 'Christmas')).toEqual(expect.arrayContaining(['xmas:jingle', ...xmas]))
  })

  it('finds by name, tag, mood, stand-in words and kind', () => {
    expect(ids('ho ho ho')[0]).toMatch(/^cc0:/)
    expect(searchSounds('ho ho ho', 'All')[0].name.toLowerCase()).toContain('ho ho')
    expect(ids('xmas', 'Vocal pack').length).toBeGreaterThanOrEqual(10)
    expect(ids('whisper', 'Vocal pack').length).toBeGreaterThanOrEqual(4)
    expect(ids('aah')).toEqual(expect.arrayContaining(['cc0:47183', 'vox:choir']))
    expect(ids('breath')).toEqual(expect.arrayContaining(['cc0:252225', 'cc0:65619']))
    expect(ids('dreamy choir').length).toBeGreaterThanOrEqual(5)
    expect(ids('heavenly')).toEqual(expect.arrayContaining(['cc0:880764']))
    expect(ids('freesound').length).toBe(PACK.length)
  })

  it('reads keys and tempos the way musicians type them', () => {
    for (const q of ['Am', 'a minor', 'A min']) expect(ids(q)).toEqual(expect.arrayContaining(['cc0:685679', 'amb:pad']))
    for (const q of ['F#m', 'f sharp minor', 'F# minor']) expect(ids(q)).toContain('cc0:685680')
    expect(ids('Dm7')).toEqual(expect.arrayContaining(['cc0:625157', 'cc0:511081']))
    expect(ids('Bb')).toContain('cc0:699926')
    expect(ids('a', 'Vocal pack')).not.toContain('cc0:47183') // a lone note name is the note, not every word with an a
    expect(ids('140 bpm')).toEqual(expect.arrayContaining(['cc0:884303', 'cc0:859897']))
    expect(ids('140bpm')).toEqual(expect.arrayContaining(['cc0:884303']))
  })
})
