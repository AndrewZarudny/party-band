// Kids mode: kind ears. Pure checks of notes, beats and one-finger chords.
import { checkChord } from '../lessons/chroma'
import { STANDARD_TUNING, pc } from '../music/theory'
import type { KidChord, KidNote } from './lessons'
import { KID_CHORDS } from './lessons'

export const midiOf = (n: KidNote) => STANDARD_TUNING[n.s] + n.f

/** The right note, or the same one an octave away (small guitars fool the pitch tracker by an octave). */
export const noteOk = (target: KidNote, midi: number) => Math.abs(midi - midiOf(target)) % 12 === 0 && Math.abs(midi - midiOf(target)) <= 12

/** How far from the beat a strum still counts, in seconds: wide, but never more than half way to the next one. */
export const beatWindow = (bpm: number, hits: number[]) => {
  const gaps = hits.slice(1).map((h, i) => h - hits[i])
  return Math.min(0.22, (Math.min(1, ...gaps) * 60) / bpm / 2)
}

/** Which hits a strum at beat time `t` (seconds from beat 1) takes: the nearest free one inside the window, or -1. */
export function matchBeat(t: number, bpm: number, hits: number[], taken: ReadonlySet<number>): number {
  const win = beatWindow(bpm, hits)
  let best = -1
  let gap = win
  hits.forEach((h, i) => {
    const d = Math.abs(t - (h * 60) / bpm)
    if (!taken.has(i) && d <= gap) {
      best = i
      gap = d
    }
  })
  return best
}

const KID_MATCH = 0.68 // below the lessons' 0.72: small hands, small guitars
const OPEN_SHARE = 0.7 // the open string's own note this loud means the finger isn't down

/** Is this ringing sound the one-finger chord? `chroma`: 12 pitch classes, any scale. */
export function kidChordOk(chroma: Float32Array, chord: KidChord): boolean {
  const c = checkChord(chroma, chord)
  if (!c.ok && !(c.match >= KID_MATCH && c.rank <= 3)) return false
  const { frets } = KID_CHORDS[chord]
  const s = frets.findIndex((f) => f > 0)
  return chroma[pc(STANDARD_TUNING[s])] < OPEN_SHARE * Math.max(...chroma)
}
