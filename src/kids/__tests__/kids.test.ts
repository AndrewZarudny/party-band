import { describe, expect, it } from 'vitest'
import { isSyncedKey } from '../../account/keys'
import { isMergeKey, mergeValues } from '../../account/merge'
import { pickKind } from '../../practice/kind'
import { STANDARD_TUNING, noteName } from '../../music/theory'
import { beatWindow, kidChordOk, matchBeat, midiOf, noteOk } from '../judge'
import type { KidChord } from '../lessons'
import { HOT_CROSS_BUNS, JINGLE, KID_CHORDS, KID_LESSONS, MARY, ODE, PLANETS, TWINKLE } from '../lessons'
import { KIDS_KEY, addKidSeconds, cleanName, emptyKids, hasSticker, isOpen, kidWeek, mergeKidsRaw, nextKidLesson, parseKids, recordKid, starsFor, waitScore } from '../progress'

const T0 = 1_700_000_000_000

describe('kids lessons', () => {
  it('has unique ids, and every lesson has something to play or tap', () => {
    const ids = KID_LESSONS.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const l of KID_LESSONS) expect(l.steps.some((s) => s.k !== 'say')).toBe(true)
  })
  it('keeps the words short enough for an 8-year-old', () => {
    for (const l of KID_LESSONS) for (const s of l.steps) expect(s.text.split(/\s+/).length, s.text).toBeLessThanOrEqual(24)
  })
  it('never asks for more than the first three frets', () => {
    for (const l of KID_LESSONS) for (const s of l.steps) if (s.k === 'notes') for (const n of s.notes) expect(n.f).toBeLessThanOrEqual(3)
  })
  it('fits every hit inside its beats', () => {
    for (const l of KID_LESSONS)
      for (const s of l.steps)
        if (s.k === 'beat') {
          expect(Math.max(...s.hits)).toBeLessThan(s.beats)
          if (s.words) expect(s.words.length).toBe(s.beats)
        }
  })
  it('has whole bars and a word for every note in the songs', () => {
    for (const song of [HOT_CROSS_BUNS, MARY, ODE, TWINKLE, JINGLE]) expect(song.reduce((n, x) => n + (x.b ?? 1), 0) % 4).toBe(0)
    for (const song of [HOT_CROSS_BUNS, MARY, TWINKLE, JINGLE]) expect(song.every((n) => n.w)).toBe(true)
  })
  it('plays the right pitches', () => {
    expect(MARY.slice(0, 7).map((n) => noteName(midiOf(n))).join(' ')).toBe('B A G A B B B')
    expect(TWINKLE.slice(0, 7).map(midiOf)).toEqual([55, 55, 62, 62, 64, 64, 62])
  })
})

describe('kids ears', () => {
  it('takes the note or its octave, nothing else', () => {
    const g = { s: 3, f: 0 }
    expect([55, 43, 67].every((m) => noteOk(g, m))).toBe(true)
    expect([56, 54, 79, 62].some((m) => noteOk(g, m))).toBe(false)
  })
  it('matches a strum to the nearest free beat', () => {
    const hits = [0, 1, 2, 2.5, 3]
    expect(matchBeat(0.1, 60, hits, new Set())).toBe(0)
    expect(matchBeat(2.4, 60, hits, new Set())).toBe(3)
    expect(matchBeat(0.1, 60, hits, new Set([0]))).toBe(-1)
    expect(matchBeat(0.5, 60, [0, 1], new Set())).toBe(-1)
    expect(beatWindow(60, hits)).toBeLessThanOrEqual(0.25)
  })
  const chroma = (midis: number[]) => {
    const v = new Float32Array(12)
    for (const m of midis) for (const [semis, g] of [[0, 1], [12, 0.5], [19, 0.35], [24, 0.25], [28, 0.12]]) v[(m + semis) % 12] += g
    return v
  }
  const ring = (c: KidChord, finger = true) => chroma(KID_CHORDS[c].frets.flatMap((f, s) => (f < 0 ? [] : [STANDARD_TUNING[s] + (finger ? f : 0)])))
  it('hears each one-finger chord, and that the finger is missing', () => {
    for (const c of ['C', 'G', 'Em'] as KidChord[]) {
      expect(kidChordOk(ring(c), c), c).toBe(true)
      expect(kidChordOk(ring(c, false), c), `${c} open`).toBe(false)
    }
    expect(kidChordOk(ring('C'), 'G')).toBe(false)
    expect(kidChordOk(ring('G'), 'C')).toBe(false)
  })
})

describe('kids progress', () => {
  it('always gives a star, and more for cleaner playing', () => {
    expect(starsFor([0.3, 0.3])).toBe(1)
    expect(starsFor([0.6, 0.7])).toBe(2)
    expect(starsFor([1, 0.9])).toBe(3)
    expect(waitScore(6, 0)).toBe(1)
    expect(waitScore(6, 40)).toBe(0.4)
  })
  it('opens lessons in order, or all of them for a grown-up', () => {
    let p = emptyKids()
    expect(nextKidLesson(p)).toBe('hello')
    expect(isOpen(p, 'strings')).toBe(false)
    p = recordKid(p, 'hello', 2, T0)
    expect(isOpen(p, 'strings')).toBe(true)
    expect(isOpen({ ...p, openAll: true }, 'row')).toBe(true)
  })
  it('keeps the best stars and gives the sticker when a planet is done', () => {
    let p = recordKid(recordKid(emptyKids(), 'hello', 3, T0), 'hello', 1, T0 + 1)
    expect(p.lessons.hello).toEqual({ stars: 3, tries: 2, firstAt: T0, lastAt: T0 + 1 })
    expect(hasSticker(p, 'launch')).toBe(false)
    for (const l of PLANETS[0].lessons) p = recordKid(p, l.id, 1, T0)
    expect(hasSticker(p, 'launch')).toBe(true)
  })
  it('counts time per day', () => {
    const d = new Date(2026, 11, 21, 18)
    const p = addKidSeconds(addKidSeconds(emptyKids(), 5, d), 5, d)
    expect(kidWeek(p, d).map((x) => x.sec)).toEqual([0, 0, 0, 0, 0, 0, 10])
  })
  it('merges two copies without losing anything, in either order', () => {
    const a = { ...recordKid(emptyKids(), 'hello', 3, T0), name: 'Sam', setAt: 5, days: { '2026-12-20': 60 } }
    const b = { ...recordKid(recordKid(emptyKids(), 'hello', 1, T0 + 9), 'strings', 2, T0 + 9), openAll: true, setAt: 9, days: { '2026-12-20': 30, '2026-12-21': 5 } }
    const m = parseKids(mergeKidsRaw(JSON.stringify(a), JSON.stringify(b)))
    expect(m).toEqual(parseKids(mergeKidsRaw(JSON.stringify(b), JSON.stringify(a))))
    expect(m).toMatchObject({ name: 'Sam', openAll: true, days: { '2026-12-20': 60, '2026-12-21': 5 } })
    expect(m.lessons.hello.stars).toBe(3)
    expect(m.lessons.strings.stars).toBe(2)
  })
  it('survives unreadable data', () => {
    expect(parseKids('{oops')).toEqual(emptyKids())
    expect(parseKids('null')).toEqual(emptyKids())
    expect(cleanName('  a   b ')).toBe('a b')
  })
  it('follows the account under its own key', () => {
    expect(isSyncedKey(KIDS_KEY)).toBe(true)
    expect(isMergeKey(KIDS_KEY)).toBe(true)
    expect(JSON.parse(mergeValues(KIDS_KEY, null, null)!).v).toBe(1)
  })
  it("never counts as the grown-up's practice", () => {
    expect(pickKind({ visible: true, held: new Set(['songs', 'lessons']), tab: 'kids', playing: true, activeRecently: true })).toBeNull()
  })
})
