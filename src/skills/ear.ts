// Ear training: short phrases on the open strings, then in the A minor pentatonic box at the 5th fret.
import type { FretPos } from '../music/theory'
import { STANDARD_TUNING, pc } from '../music/theory'

export const OPEN: FretPos[] = STANDARD_TUNING.map((m, s) => ({
  string: s,
  fret: 0,
  midi: m,
}))

// A minor pentatonic, box 1 (frets 5–8), low to high.
export const BOX1: FretPos[] = [
  [0, 5],
  [0, 8],
  [1, 5],
  [1, 7],
  [2, 5],
  [2, 7],
  [3, 5],
  [3, 7],
  [4, 5],
  [4, 8],
  [5, 5],
  [5, 8],
].map(([s, f]) => ({ string: s, fret: f, midi: STANDARD_TUNING[s] + f }))

export const MIN_LEN = 2
export const MAX_LEN = 6

/** Two-note phrases use the open strings; longer ones the pentatonic box. */
export const poolFor = (len: number) => (len <= 2 ? OPEN : BOX1)

/** A phrase that moves by small steps through the pool, so it sounds like a lick rather than random notes. */
export function makePhrase(len: number, rand = Math.random): FretPos[] {
  const pool = poolFor(len)
  const out: FretPos[] = []
  let i = Math.floor(rand() * Math.max(1, pool.length - 3))
  for (let n = 0; n < len; n++) {
    out.push(pool[i])
    let step = 0
    while (step === 0) step = Math.floor(rand() * 5) - 2 // -2..2, never the same note twice
    i = Math.max(0, Math.min(pool.length - 1, i + step))
    if (pool[i] === out[out.length - 1]) i = i > 0 ? i - 1 : i + 1
  }
  return out
}

export type Mark = 'ok' | 'octave' | 'miss'

export interface Grade {
  marks: Mark[] // per note of the phrase
  pass: boolean
  orderOnly: boolean // the right notes, in the wrong order
}

export function gradePhrase(target: number[], played: number[]): Grade {
  const marks: Mark[] = target.map((m, i) => (played[i] === m ? 'ok' : played[i] !== undefined && pc(played[i]) === pc(m) ? 'octave' : 'miss'))
  const pass = marks.every((m) => m === 'ok') && played.length >= target.length
  const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b).join(',')
  const orderOnly = !pass && played.length === target.length && sorted(played) === sorted(target)
  return { marks, pass, orderOnly }
}

/** Phrase length after a result: two passes in a row → one longer, two misses in a row → one shorter. */
export function nextLength(len: number, streak: number): { len: number; streak: number } {
  if (streak >= 2) return { len: Math.min(MAX_LEN, len + 1), streak: 0 }
  if (streak <= -2) return { len: Math.max(MIN_LEN, len - 1), streak: 0 }
  return { len, streak }
}

// ---- Phrases from the player's own songs -------------------------------------------------------------

/** A run of single notes from a song part's chart: string, fret, sounding pitch (standard tuning), beat. */
export interface SongNote {
  string: number
  fret: number
  midi: number
  beat: number
}

const MAX_GAP_BEATS = 1.5 // a longer pause ends the phrase
const MAX_SPAN = 5 // frets: one hand position

/**
 * Licks of `len` notes from a song part: single notes in a row, close in time, in one hand position, not all the
 * same note. `skipLowString`: a drop-tuned part, so its low string is left out (the game listens in standard).
 */
export function licksFrom(notes: SongNote[], len: number, skipLowString = false): FretPos[][] {
  const ns = [...notes].sort((a, b) => a.beat - b.beat)
  const out: FretPos[][] = []
  const seen = new Set<string>()
  for (let i = 0; i + len <= ns.length; i++) {
    const w = ns.slice(i, i + len)
    if (skipLowString && w.some((n) => n.string === 0)) continue
    if (w.some((n, k) => k > 0 && n.beat - w[k - 1].beat > MAX_GAP_BEATS)) continue
    const frets = w.map((n) => n.fret)
    if (Math.max(...frets) - Math.min(...frets) > MAX_SPAN || Math.max(...frets) > 15) continue
    if (new Set(w.map((n) => n.midi)).size < 2) continue
    const key = w.map((n) => n.midi).join(',')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(
      w.map((n) => ({
        string: n.string,
        fret: n.fret,
        midi: STANDARD_TUNING[n.string] + n.fret,
      })),
    )
  }
  return out
}

// ---- Words for the screen: strings and frets, not octave numbers -------------------------------------

const STRING_NAME = ['low E', 'A', 'D', 'G', 'B', 'high E'] // index 0 = low E
const STRING_NO = ['6th', '5th', '4th', '3rd', '2nd', '1st']

/** "open D" or "D string, fret 7": where the note is, in a player's words. */
export function placeName(p: FretPos): string {
  return p.fret === 0 ? `open ${STRING_NAME[p.string]}` : `${STRING_NAME[p.string]} string, fret ${p.fret}`
}

/** "open D string (4th)": the longer form, for the first note. */
export function placeLong(p: FretPos): string {
  return p.fret === 0 ? `open ${STRING_NAME[p.string]} string (${STRING_NO[p.string]})` : placeName(p)
}

/** Short enough for an answer slot: "open D", "D 7". */
export function placeShort(p: FretPos): string {
  return p.fret === 0 ? `open ${STRING_NAME[p.string]}` : `${STRING_NAME[p.string]} ${p.fret}`
}

export const allOpen = (ps: FretPos[]) => ps.length > 0 && ps.every((p) => p.fret === 0)

/** What the player has to do, in one line. */
export function taskLine(phrase: FretPos[]): string {
  if (!phrase.length) return ''
  const n = phrase.length
  const first = placeLong(phrase[0])
  if (allOpen(phrase)) return `Play ${n} open strings, no fretting: start on the ${first}, then the ${n === 2 ? 'one' : 'ones'} you heard next.`
  return `Play ${n} notes: start on the ${first}, then the ${n === 2 ? 'one' : 'ones'} you heard next.`
}

/** Up or down from one note to the next. */
export function direction(a: number, b: number): 'higher' | 'lower' | 'same' {
  return b > a ? 'higher' : b < a ? 'lower' : 'same'
}

/** How the answer moved, e.g. "open D, then open A (one string lower)". */
export function describeAnswer(phrase: FretPos[]): string {
  return phrase
    .map((p, i) => {
      if (i === 0) return placeName(p)
      const prev = phrase[i - 1]
      const dir = direction(prev.midi, p.midi)
      let how: string = dir
      if (p.fret === 0 && prev.fret === 0) {
        const d = Math.abs(p.string - prev.string)
        how = `${d === 1 ? 'one string' : `${d} strings`} ${dir}`
      }
      return `then ${placeName(p)} (${how})`
    })
    .join(', ')
}
