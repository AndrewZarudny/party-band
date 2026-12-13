// Chord names in text: which words are chords, and how to hold each one on the guitar.
// Shared by every chord name the app shows (Gig ideas, Theory, Learn a song, the jam, lesson tips).
import type { Chord } from './theory'
import { STANDARD_TUNING, parseChord, pc } from './theory'
import { guitarShape } from './parts'
import { chordFingering } from '../lessons/fingering'
import type { Finger } from '../lessons/types'

const X = -1

/** Slash chords that have a well-known open shape of their own, keyed by the symbol with sharps. */
const SLASH: Record<string, number[]> = {
  'G/B': [X, 2, 0, 0, 0, 3],
  'C/G': [3, 3, 2, 0, 1, 0],
  'C/E': [0, 3, 2, 0, 1, 0],
  'C/B': [X, 2, 2, 0, 1, 0],
  'D/F#': [2, X, 0, 2, 3, 2],
  'D/A': [X, 0, 0, 2, 3, 2],
  'D/C': [X, 3, 0, 2, 3, 2],
  'G/F': [1, X, 0, 0, 0, 3],
  'G/D': [X, X, 0, 0, 0, 3],
  'Am/G': [3, 0, 2, 2, 1, 0],
  'Am/E': [0, 0, 2, 2, 1, 0],
  'Am/F#': [2, 0, 2, 2, 1, 0],
  'Em/D': [X, X, 0, 0, 0, 0],
  'F/C': [X, 3, 3, 2, 1, 1],
  'F/A': [X, 0, 3, 2, 1, 1],
  'E/G#': [4, 2, 2, 1, 0, 0],
  'A/C#': [X, 4, 2, 2, 2, 0],
  'A/E': [0, 0, 2, 2, 2, 0],
  'Fmaj7/C': [X, 3, 3, 2, 1, 0],
}

/** A few open shapes guitarShape doesn't have, keyed by the symbol as usually written. */
const EXTRA: Record<string, number[]> = {
  Asus2: [X, 0, 2, 2, 0, 0],
  Dsus2: [X, X, 0, 2, 3, 0],
  Esus2: [0, 2, 4, 4, 0, 0],
  Cadd9: [X, 3, 2, 0, 3, 0],
  Gadd9: [3, 0, 0, 2, 0, 3],
  Fmaj7: [X, X, 3, 2, 1, 0],
  Cmaj7: [X, 3, 2, 0, 0, 0],
  Am7: [X, 0, 2, 0, 1, 0],
  Em7: [0, 2, 0, 0, 0, 0],
  Dm7: [X, X, 0, 2, 1, 1],
  A6: [X, 0, 2, 2, 2, 2],
  C6: [X, 3, 2, 2, 1, 0],
  G6: [3, 2, 0, 0, 0, 0],
  E9: [0, 2, 0, 1, 0, 2],
  A9: [X, 0, 2, 4, 2, 3],
  Am9: [X, 0, 2, 4, 1, 3],
  Dsus4: [X, X, 0, 2, 3, 3],
  G5: [3, 5, 5, X, X, X],
  C5: [X, 3, 5, 5, X, X],
  D5: [X, X, 0, 2, 3, X],
  F5: [1, 3, 3, X, X, X],
}

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const NAME_RE = /^([A-G])([#b]?)([^/\s]*)(?:\/([A-G][#b]?))?$/

/** "B♭m7" → "Bbm7", "Amin" stays as written (theory.ts knows "min"). */
export function tidySymbol(s: string): string {
  return s.trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[Δ△]/g, 'maj7')
}

/** The chord, or for an extension the app has no shape for ("G7#9", "Cm11") the nearest simpler one ("G7", "Cm"). */
function parseLoose(head: string): { chord: Chord; simpler: boolean } | null {
  const exact = parseChord(head)
  if (exact) return { chord: exact, simpler: false }
  const m = /^([A-G][#b]?)(.*)$/.exec(head)
  if (!m) return null
  for (let n = m[2].length - 1; n >= 0; n--) {
    const c = parseChord(m[1] + m[2].slice(0, n))
    if (c) return { chord: c, simpler: true }
  }
  return null
}

/** True when the word is written like a chord symbol (C, F#m7, Bb, G/B, Asus2, E5). Says nothing about context. */
export function isChordSymbol(word: string): boolean {
  const s = tidySymbol(word)
  const m = NAME_RE.exec(s)
  if (!m) return false
  // The quality must be one we know, or start like one (so "G7#9" counts and "Cat" doesn't).
  if (m[3] && !parseChord(m[1] + m[2] + m[3]) && !/^(m|maj|min|dim|aug|sus|add|M|°|ø|\+|5|6|7|9|11|13)/.test(m[3])) return false
  return parseLoose(m[1] + m[2] + m[3]) !== null
}

export interface HeldChord {
  /** As written, tidied ("Bbm7"). */
  name: string
  /** Frets low E → high e, -1 = don't play. */
  frets: number[]
  fingers: (Finger | null)[]
  barre?: { fret: number; from: number; to: number }
  /** The shape plays a simpler chord than written ("G7#9" → G7); the name of that chord. */
  simplified?: string
  /** A slash chord shown without its bass note: the note to add if you can. */
  bass?: string
  /** MIDI notes of the strum, low string first. */
  midis: number[]
}

const cache = new Map<string, HeldChord | null>()

/** How to hold a chord name on the guitar, or null when it isn't one. */
export function holdChord(symbol: string): HeldChord | null {
  const name = tidySymbol(symbol)
  if (cache.has(name)) return cache.get(name) ?? null
  const out = build(name)
  cache.set(name, out)
  return out
}

function build(name: string): HeldChord | null {
  const m = NAME_RE.exec(name)
  if (!m) return null
  const head = m[1] + m[2] + m[3]
  const loose = parseLoose(head)
  if (!loose) return null
  const sharpRoot = SHARP[loose.chord.root]
  const sharpHead = sharpRoot + (loose.simpler ? loose.chord.quality : m[3])
  let frets: number[] | undefined
  let bass: string | undefined
  if (m[4]) {
    const b = parseChord(m[4])
    const key = `${sharpHead}/${b ? SHARP[b.root] : m[4]}`
    frets = SLASH[key] ?? SLASH[`${head}/${m[4]}`]
    if (!frets && b) {
      frets = withBass(EXTRA[head] ?? guitarShape(loose.chord).frets, b.root)
      if (!frets) bass = m[4]
    }
  }
  frets ??= (!loose.simpler && EXTRA[head]) || guitarShape(loose.chord).frets
  const f = chordFingering(frets)
  const midis = frets.flatMap((fr, s) => (fr < 0 ? [] : [STANDARD_TUNING[s] + fr]))
  const out: HeldChord = { name, frets: [...frets], fingers: f.fingers, midis }
  if (f.barre) out.barre = f.barre
  if (loose.simpler) out.simplified = m[1] + m[2] + loose.chord.quality
  if (bass) out.bass = bass
  return out
}

/** The shape with its lowest note moved to `bassPc` on a free low string, when that's easy; else undefined. */
function withBass(frets: number[], bassPc: number): number[] | undefined {
  const lowest = frets.findIndex((f) => f >= 0)
  if (lowest < 0) return undefined
  if (pc(STANDARD_TUNING[lowest] + frets[lowest]) === bassPc) return frets
  const played = frets.filter((f) => f > 0)
  const top = played.length ? Math.max(...played) : 0
  const bottom = played.length ? Math.min(...played) : 0
  for (let s = lowest - 1; s >= 0; s--) {
    const f = pc(bassPc - STANDARD_TUNING[s])
    // Must sit within the hand's reach of the shape, or be open.
    if (f === 0 || (f <= Math.max(top, 4) && f >= bottom - 1 && f <= 5)) {
      const next = frets.map((x, i) => (i < s ? X : i === s ? f : x))
      return next
    }
  }
  return undefined
}

// ---- Finding chord names in text ----------------------------------------------------------

export interface TextPart {
  s: string
  /** Set when this part is a chord name. */
  chord?: string
}

const WORD_RE = /[A-G][#b♯♭]?[A-Za-z0-9#+°ø♯♭]*(?:\/[A-G][#b♯♭]?)?/g
/** Words after a bare letter that make it a note, a key or a string, not a chord. */
const NOT_AFTER = /^\s*(major|minor|maj\b|min\b|string|note|notes|scale|pentatonic|blues|dorian|lydian|mixolydian|phrygian|aeolian|ionian|locrian|on top|open string|root|bass|natural|flat|sharp)/i

/**
 * Splits prose into text and chord names. A word with a chord quality (Am, G7, Bdim, Fmaj7, A5, G/B) is a chord
 * anywhere unless a key or scale word follows it. A bare letter (C, F#) is a chord only in a comma, arrow or dot
 * list that has a chord with a quality in it ("C, Dm, Em, F"), or when `bare` says the context is about chords.
 */
export function splitChords(text: string, opts: { bare?: boolean } = {}): TextPart[] {
  type Hit = { at: number; end: number; word: string; quality: boolean }
  const hits: Hit[] = []
  for (const m of text.matchAll(WORD_RE)) {
    const word = m[0]
    const at = m.index ?? 0
    const before = text[at - 1]
    if (before && /[A-Za-z0-9#_/]/.test(before)) continue // inside a longer word
    const after = text[at + word.length]
    if (after && /[A-Za-z0-9]/.test(after)) continue
    if (!isChordSymbol(word)) continue
    if (NOT_AFTER.test(text.slice(at + word.length))) continue
    const bareLetter = /^[A-G][#b♯♭]?$/.test(word)
    hits.push({ at, end: at + word.length, word, quality: !bareLetter })
  }
  // Group hits into lists: neighbours separated only by a list separator.
  const keep = new Set<Hit>()
  let group: Hit[] = []
  const flush = () => {
    const anyQuality = group.some((h) => h.quality)
    const bareOk = opts.bare || (anyQuality && group.length >= 2)
    for (const h of group) if (h.quality || bareOk) keep.add(h)
    group = []
  }
  hits.forEach((h, i) => {
    const prev = hits[i - 1]
    if (prev && /^\s*(,|·|→|–|-|\|)\s*$/.test(text.slice(prev.end, h.at))) group.push(h)
    else {
      flush()
      group = [h]
    }
  })
  flush()
  // A lone capital "A" at a sentence start is the article.
  const out: TextPart[] = []
  let last = 0
  for (const h of hits) {
    if (!keep.has(h)) continue
    if (h.word === 'A' && /(^|[.!?:]\s+)$/.test(text.slice(0, h.at)) && !opts.bare) continue
    if (h.at > last) out.push({ s: text.slice(last, h.at) })
    out.push({ s: h.word, chord: tidySymbol(h.word) })
    last = h.end
  }
  if (last < text.length) out.push({ s: text.slice(last) })
  return out
}

/**
 * For a bold word in a Gig idea step: is it a chord? Words with a quality are; a bare letter is when its sentence
 * talks about strumming or chords and not about notes, a bass line, a melody or a string.
 */
export function boldIsChord(word: string, sentence: string): boolean {
  const w = word.trim()
  if (/\s/.test(w) || !isChordSymbol(w)) return false
  if (!/^[A-G][#b♯♭]?$/.test(w)) return true
  if (/\b(bass|root|roots|note|notes|melody|tune|string|strings|scale|pentatonic|walk|arpeggio)\b/i.test(sentence)) return /\bchords?\b/i.test(sentence) && !/\b(bass|root|roots|walk)\b/i.test(sentence)
  return /\b(strum|strums|strumming|chords?)\b/i.test(sentence)
}

/** The sentence of `text` around position `at` (split at ". ", "! ", "? "). */
export function sentenceAt(text: string, at: number): string {
  const start = Math.max(text.lastIndexOf('. ', at), text.lastIndexOf('! ', at), text.lastIndexOf('? ', at))
  const ends = ['. ', '! ', '? '].map((p) => text.indexOf(p, at)).filter((i) => i >= 0)
  const end = ends.length ? Math.min(...ends) : text.length
  return text.slice(start < 0 ? 0 : start + 2, end)
}
