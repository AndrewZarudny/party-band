// The 3D neck behind the Jam tab: where things sit on it and which notes glow. No drawing here (see neckWorker.ts).
import { STANDARD_TUNING, pc } from '../music/theory'

/** Nut to bridge, in scene units. The nut is at x = 0 and the body is at positive x. */
export const SCALE_LEN = 24
export const FRETS = 22
/** Half the board's width at the nut and at the last fret. */
const HALF_NUT = 1.12
const HALF_END = 1.42

/** Real fret spacing: the 12th fret is halfway to the bridge. */
export const fretX = (f: number) => SCALE_LEN * (1 - Math.pow(2, -f / 12))
/** Where a finger goes: just behind the fret, in the middle of its space. */
export const noteX = (f: number) => (f === 0 ? -0.18 : (fretX(f - 1) + fretX(f)) / 2)
export const halfWidth = (x: number) => HALF_NUT + (HALF_END - HALF_NUT) * (x / fretX(FRETS))
/** Across the neck: the low E (string 0) is nearest the viewer, as in the tab. */
export const stringZ = (s: number, x: number) => (halfWidth(x) - 0.16) * (1 - (2 * s) / 5)

export type GlowKind = 'root' | 'tone' | 'next'
export interface Glow {
  string: number
  fret: number
  kind: GlowKind
  /** How bright, 0 to 1: full in the position you play in, faint along the rest of the neck. */
  a: number
}

/** The chord's notes along the neck, and inside your position the notes that only the next chord has. */
export function neckGlows(tones: number[], root: number, next: number[], lo: number, hi: number): Glow[] {
  const out: Glow[] = []
  STANDARD_TUNING.forEach((open, string) => {
    for (let fret = 0; fret <= FRETS; fret++) {
      const p = pc(open + fret)
      const inBox = fret >= lo && fret <= hi
      if (tones.includes(p)) out.push({ string, fret, kind: p === pc(root) ? 'root' : 'tone', a: inBox ? 1 : 0.34 })
      else if (inBox && next.includes(p)) out.push({ string, fret, kind: 'next', a: 0.5 })
    }
  })
  return out
}

export type NeckMsg =
  | { type: 'init'; canvas: OffscreenCanvas; w: number; h: number; dpr: number; still: boolean; light: boolean }
  | { type: 'size'; w: number; h: number; dpr: number }
  | { type: 'theme'; light: boolean }
  /** Where the stage's middle is in the window, 0 (top) to 1 (bottom): the neck follows it. */
  | { type: 'focus'; y: number }
  | { type: 'chord'; tones: number[]; root: number; next: number[]; lo: number; hi: number }
  | { type: 'beat'; strong: boolean }
  | { type: 'note'; string: number; fret: number }
  | { type: 'level'; v: number }
  | { type: 'pause'; on: boolean }
