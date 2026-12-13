// The Gig fretboard's key: picked by hand, or read from the current idea's text ("in A minor", "in F lydian").
import { SCALES } from '../music/theory'
import type { ScaleDef } from '../music/theory'

export const FB_SCALES: Record<string, ScaleDef> = {
  ...SCALES,
  lydian: { label: 'Lydian', intervals: [0, 2, 4, 6, 7, 9, 11], minor: false },
}

const ROOTS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

export interface FbKey {
  root: number // pitch class
  scale: string // a key of FB_SCALES
}

/** The key an idea is in, from its text, or null when it doesn't say. Minor ideas get the minor pentatonic. */
export function keyFromText(text: string): FbKey | null {
  const m = /\b([A-G])([#b♯♭]?)\s+(major|minor|lydian|dorian|mixolydian)\b/i.exec(text) ?? /\b(?:in|on) ([A-G])([#b♯♭]?)(?=[\s.,:;)]|$)/.exec(text)
  if (!m) return null
  const root = (ROOTS[m[1].toUpperCase()] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0) + 12) % 12
  const mode = (m[3] ?? 'major').toLowerCase()
  const scale = mode === 'minor' ? 'minorPent' : mode === 'major' ? 'majorPent' : mode
  return { root, scale }
}
