// Music theory facts for the Theory path: note spelling, intervals, keys, scales and chords. Pure functions.
import { STANDARD_TUNING, pc } from '../music/theory'
import type { FretPos } from '../music/theory'

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11]

/** The 12 notes as a guitarist names them: sharps, except Bb and Eb (the usual names on a chart). */
export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
export const NATURALS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']

/** Pitch class of a spelled note ("F#", "Bb", "E"), or null. */
export function pcOf(name: string): number | null {
  const m = /^([A-G])(#{1,2}|b{1,2})?$/.exec(name)
  if (!m) return null
  const acc = m[2] ?? ''
  const shift = acc.startsWith('#') ? acc.length : -acc.length
  return pc(LETTER_PC[LETTERS.indexOf(m[1])] + shift)
}

/** Spells a pitch class on a given letter ("F#" for pc 6 on F, "Gb" on G). */
export function spell(p: number, letter: string): string {
  const base = LETTER_PC[LETTERS.indexOf(letter)]
  let d = pc(p - base)
  if (d > 6) d -= 12
  return letter + (d > 0 ? '#'.repeat(d) : 'b'.repeat(-d))
}

export interface Interval {
  semis: number
  name: string
  short: string
  steps: number // letters apart (a third is 2)
}

export const INTERVALS: Interval[] = [
  { semis: 0, name: 'unison', short: 'P1', steps: 0 },
  { semis: 1, name: 'minor 2nd', short: 'm2', steps: 1 },
  { semis: 2, name: 'major 2nd', short: 'M2', steps: 1 },
  { semis: 3, name: 'minor 3rd', short: 'm3', steps: 2 },
  { semis: 4, name: 'major 3rd', short: 'M3', steps: 2 },
  { semis: 5, name: 'perfect 4th', short: 'P4', steps: 3 },
  { semis: 6, name: 'tritone', short: 'TT', steps: 3 },
  { semis: 7, name: 'perfect 5th', short: 'P5', steps: 4 },
  { semis: 8, name: 'minor 6th', short: 'm6', steps: 5 },
  { semis: 9, name: 'major 6th', short: 'M6', steps: 5 },
  { semis: 10, name: 'minor 7th', short: 'm7', steps: 6 },
  { semis: 11, name: 'major 7th', short: 'M7', steps: 6 },
  { semis: 12, name: 'octave', short: 'P8', steps: 7 },
]
export const intervalOf = (semis: number): Interval => INTERVALS[Math.max(0, Math.min(12, semis))]

/** The note an interval above a spelled note, spelled by letter ("C" + major 3rd = "E", "A" + minor 3rd = "C"). */
export function above(name: string, semis: number): string {
  const root = pcOf(name)
  if (root === null) return name
  const letter = LETTERS[(LETTERS.indexOf(name[0]) + intervalOf(semis).steps) % 7]
  return spell(root + semis, letter)
}

/** Major keys the path uses (no more than 5 sharps or flats), in circle-of-fifths order from C. */
export const MAJOR_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F', 'Bb', 'Eb', 'Ab', 'Db']
export const CIRCLE = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F']

export const MAJOR_STEPS = [2, 2, 1, 2, 2, 2, 1] // W W H W W W H
export const MAJOR = [0, 2, 4, 5, 7, 9, 11]
export const NATURAL_MINOR = [0, 2, 3, 5, 7, 8, 10]

/** A scale spelled from a root, one letter per degree (works for seven-note scales). */
export function spellScale(root: string, intervals: number[]): string[] {
  const r = pcOf(root) ?? 0
  const i0 = LETTERS.indexOf(root[0])
  return intervals.map((iv, i) => spell(r + iv, LETTERS[(i0 + i) % 7]))
}

export const majorScale = (key: string) => spellScale(key, MAJOR)
export const minorScale = (key: string) => spellScale(key, NATURAL_MINOR)

/** Sharps (positive) or flats (negative) in a major key's signature. */
export function signature(key: string): number {
  return majorScale(key).reduce((n, s) => n + (s.includes('#') ? 1 : 0) - (s.includes('b') ? 1 : 0), 0)
}

export type TriadQuality = 'major' | 'minor' | 'dim'
export const TRIAD: Record<TriadQuality, number[]> = { major: [0, 4, 7], minor: [0, 3, 7], dim: [0, 3, 6] }
const SUFFIX: Record<TriadQuality, string> = { major: '', minor: 'm', dim: 'dim' }

export const NUMERALS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']
const DIATONIC_QUALITY: TriadQuality[] = ['major', 'minor', 'minor', 'major', 'major', 'minor', 'dim']

/** The seven chords of a major key ("G", "Am", ... "F#dim"). */
export function keyChords(key: string): string[] {
  return majorScale(key).map((n, i) => n + SUFFIX[DIATONIC_QUALITY[i]])
}

/** A chord's notes, spelled in thirds. Supports the qualities the path teaches. */
export const CHORD_FORMULAS: Record<string, { semis: number[]; steps: number[]; name: string }> = {
  '': { semis: [0, 4, 7], steps: [0, 2, 4], name: 'major' },
  m: { semis: [0, 3, 7], steps: [0, 2, 4], name: 'minor' },
  dim: { semis: [0, 3, 6], steps: [0, 2, 4], name: 'diminished' },
  sus2: { semis: [0, 2, 7], steps: [0, 1, 4], name: 'sus2' },
  sus4: { semis: [0, 5, 7], steps: [0, 3, 4], name: 'sus4' },
  add9: { semis: [0, 4, 7, 2], steps: [0, 2, 4, 1], name: 'add9' },
  maj7: { semis: [0, 4, 7, 11], steps: [0, 2, 4, 6], name: 'major 7th' },
  m7: { semis: [0, 3, 7, 10], steps: [0, 2, 4, 6], name: 'minor 7th' },
  '7': { semis: [0, 4, 7, 10], steps: [0, 2, 4, 6], name: 'dominant 7th' },
}

export function chordNotes(root: string, quality: string): string[] {
  const f = CHORD_FORMULAS[quality]
  const r = pcOf(root)
  if (!f || r === null) return []
  const i0 = LETTERS.indexOf(root[0])
  return f.semis.map((s, i) => spell(r + s, LETTERS[(i0 + f.steps[i]) % 7]))
}

/** Splits "F#m7" into root and quality. */
export function splitChord(sym: string): { root: string; quality: string } {
  const m = /^([A-G][#b]?)(.*)$/.exec(sym)
  return m ? { root: m[1], quality: m[2] } : { root: sym, quality: '' }
}

export interface Mode {
  id: string
  name: string
  intervals: number[]
  color: number // the degree index (0-based) that gives the mode its sound
  colorName: string
  feel: string
}

export const MODES: Mode[] = [
  { id: 'lydian', name: 'Lydian', intervals: [0, 2, 4, 6, 7, 9, 11], color: 3, colorName: 'raised 4th (#4)', feel: 'floating, bright, unresolved' },
  { id: 'ionian', name: 'Ionian (major)', intervals: MAJOR, color: 3, colorName: '4th', feel: 'settled, happy' },
  { id: 'mixolydian', name: 'Mixolydian', intervals: [0, 2, 4, 5, 7, 9, 10], color: 6, colorName: 'flat 7th (b7)', feel: 'warm, open, a little bluesy' },
  { id: 'dorian', name: 'Dorian', intervals: [0, 2, 3, 5, 7, 9, 10], color: 5, colorName: 'major 6th', feel: 'minor but hopeful' },
  { id: 'aeolian', name: 'Aeolian (natural minor)', intervals: NATURAL_MINOR, color: 5, colorName: 'flat 6th (b6)', feel: 'sad, dark' },
]
export const modeById = (id: string) => MODES.find((m) => m.id === id) ?? MODES[0]

export const MINOR_PENT = [0, 3, 5, 7, 10]
export const MAJOR_PENT = [0, 2, 4, 7, 9]

/** Every spot of a pitch class from fret `from` to `to`, low string first. */
export function spotsOf(p: number, from = 0, to = 12, strings = [0, 1, 2, 3, 4, 5]): FretPos[] {
  const out: FretPos[] = []
  for (const s of strings)
    for (let f = from; f <= to; f++) {
      const midi = STANDARD_TUNING[s] + f
      if (pc(midi) === pc(p)) out.push({ string: s, fret: f, midi })
    }
  return out
}

export const midiAt = (string: number, fret: number) => STANDARD_TUNING[string] + fret
export const STRING_LABEL = ['low E', 'A', 'D', 'G', 'B', 'high e']

/** Same pitch class, ignoring spelling ("F#" and "Gb"). */
export const sameNote = (a: string, b: string) => pcOf(a) !== null && pcOf(a) === pcOf(b)
