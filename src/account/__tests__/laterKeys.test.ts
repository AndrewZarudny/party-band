import { describe, expect, it } from 'vitest'
import { isMergeKey, mergeValues } from '../merge'
import { isSyncedKey } from '../keys'

describe('practice history and the Gig tab follow the account', () => {
  it('syncs Learn a song runs, Jam history and the Gig setup', () => {
    for (const k of ['song-runs:abc', 'jam-history', 'gig-pads', 'gig-mix', 'gig-looper']) expect(isSyncedKey(k)).toBe(true)
  })

  it('combines song runs from two browsers by time, oldest first', () => {
    expect(isMergeKey('song-runs:abc')).toBe(true)
    const a = [{ at: 1, pct: 50 }, { at: 3, pct: 70 }]
    const b = [{ at: 2, pct: 60 }, { at: 3, pct: 99 }]
    const m = JSON.parse(mergeValues('song-runs:abc', JSON.stringify(a), JSON.stringify(b))!) as { at: number; pct: number }[]
    expect(m.map((r) => r.at)).toEqual([1, 2, 3])
    expect(m[2].pct).toBe(70) // the winner's copy of the same run
  })

  it('keeps the newest 300 runs and 60 jams', () => {
    const runs = Array.from({ length: 400 }, (_, i) => ({ at: i }))
    const m = JSON.parse(mergeValues('song-runs:x', JSON.stringify(runs.slice(0, 200)), JSON.stringify(runs.slice(200)))!) as { at: number }[]
    expect(m).toHaveLength(300)
    expect(m[0].at).toBe(100)
    const jams = JSON.parse(mergeValues('jam-history', JSON.stringify(runs.slice(0, 50)), JSON.stringify(runs.slice(50, 100)))!) as unknown[]
    expect(jams).toHaveLength(60)
  })

  it('Gig settings are not merged: the newer copy wins', () => {
    expect(isMergeKey('gig-pads')).toBe(false)
  })
})
