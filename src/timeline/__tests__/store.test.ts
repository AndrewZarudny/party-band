import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isSyncedKey } from '../../account/keys'

vi.stubGlobal('window', globalThis)
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('document', { addEventListener: () => {} })

let S: typeof import('../store')
beforeEach(async () => {
  localStorage.clear()
  vi.resetModules()
  S = await import('../store')
})
const rename = (name: string) => (s: import('../model').Song) => ({ ...s, name })

describe('the timeline store', () => {
  it('saves songs under a key that follows the account', () => {
    S.edit(rename('Rain'))
    S.saveNow()
    const { id } = S.timeline().song
    expect(isSyncedKey(S.KEY + id)).toBe(true)
    expect(S.listTimelines().map((s) => s.name)).toEqual(['Rain'])
  })
  it('undoes and redoes; a drag is one step', () => {
    const first = S.timeline().song.name
    S.edit(rename('a'), 'k')
    S.edit(rename('ab'), 'k')
    S.endMerge()
    S.edit(rename('abc'), 'k')
    S.undo()
    expect(S.timeline().song.name).toBe('ab')
    S.undo()
    expect(S.timeline().song.name).toBe(first)
    expect(S.timeline().canUndo).toBe(false)
    S.redo()
    S.redo()
    expect(S.timeline().song.name).toBe('abc')
    expect(S.timeline().canRedo).toBe(false)
  })
  it('keeps each song when switching', () => {
    S.edit(rename('One'))
    const one = S.timeline().song.id
    S.createTimeline()
    S.edit(rename('Two'))
    S.openTimeline(one)
    expect(S.timeline().song.name).toBe('One')
    expect(S.timeline().songs.map((s) => s.name)).toEqual(['One', 'Two'])
    expect(S.timeline().canUndo).toBe(false)
  })
})
