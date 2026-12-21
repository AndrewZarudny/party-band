// The song timeline's data and every edit to it, as pure functions (no audio, no browser), so tests can run them.
//
// Positions and lengths on the timeline are in beats (4 to a bar), so pieces stay on their bars when the tempo
// changes. Places inside a sound are in seconds. Nothing is ever time-stretched: a loop repeats on the grid.

export const BEATS_PER_BAR = 4
/** A repeat may be this much off a whole number of beats and still be put on the grid. */
const FIT = 0.03
/** Up to here a loop is played a hair faster or slower to fit exactly (0.3% is 5 cents: not heard). */
const RATE_FIT = 0.003
const EPS = 1e-6

export type SourceKind = 'audio' | 'beat'

/** A sound the song uses. */
export interface Source {
  id: string
  /** Where its audio is: "clip:…" (the song's own copy), "rec:…" (a Songs recording), "beat:…" or a built-in sound. */
  ref: string
  name: string
  kind: SourceKind
  /** Its length in seconds (a drum beat's follows the tempo: see `sourceSec`). */
  sec: number
  /** A drum beat's length in bars. */
  bars?: number
  /** What it was copied from, so the same loop added twice is stored once. */
  from?: string
}

export interface Track {
  id: string
  name: string
  vol: number // 0–1.5
  mute: boolean
  solo: boolean
}

export interface Clip {
  id: string
  track: string
  src: string
  start: number // beats
  len: number // beats
  offset: number // seconds into the sound
  loop: boolean
  gain: number // 0–2
  fadeIn: number // seconds
  fadeOut: number // seconds
}

/** A part of the song (Verse, Chorus…). Sections follow each other from bar 1. */
export interface Section {
  id: string
  name: string
  len: number // beats
}

export interface Song {
  v: 1
  id: string
  name: string
  bpm: number
  updatedAt: number
  tracks: Track[]
  clips: Clip[]
  sections: Section[]
  sources: Source[]
}

export const newId = () => Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 6)

export const newTrack = (n: number): Track => ({ id: newId(), name: `Track ${n}`, vol: 1, mute: false, solo: false })

export const newSong = (name: string, now = Date.now()): Song => ({
  v: 1,
  id: newId(),
  name,
  bpm: 90,
  updatedAt: now,
  tracks: [1, 2, 3, 4].map(newTrack),
  clips: [],
  sections: [],
  sources: [],
})

// ---- Reading ------------------------------------------------------------------------------------------------

const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
const str = (v: unknown, d: string, max = 60) => (typeof v === 'string' && v ? v.slice(0, max) : d)
const objs = (v: unknown) => (Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as Record<string, unknown>[]) : [])

/** A stored song read back safely; null when it isn't one. Clips whose track or sound is gone are dropped. */
export function cleanSong(o: unknown): Song | null {
  const s = o as Partial<Song> | null
  if (!s || typeof s !== 'object' || typeof s.id !== 'string') return null
  const sources = objs(s.sources)
    .filter((x) => typeof x.id === 'string' && typeof x.ref === 'string')
    .map((x): Source => ({
      id: x.id as string,
      ref: x.ref as string,
      name: str(x.name, 'Sound'),
      kind: x.kind === 'beat' ? 'beat' : 'audio',
      sec: num(x.sec, 1, 0.001, 36000),
      ...(typeof x.bars === 'number' ? { bars: num(x.bars, 1, 1, 64) } : {}),
      ...(typeof x.from === 'string' ? { from: x.from } : {}),
    }))
  let tracks = objs(s.tracks)
    .filter((x) => typeof x.id === 'string')
    .map((x, i): Track => ({ id: x.id as string, name: str(x.name, `Track ${i + 1}`, 24), vol: num(x.vol, 1, 0, 1.5), mute: x.mute === true, solo: x.solo === true }))
  if (!tracks.length) tracks = [newTrack(1)]
  const clips = objs(s.clips)
    .filter((x) => typeof x.id === 'string' && tracks.some((t) => t.id === x.track) && sources.some((r) => r.id === x.src))
    .map((x): Clip => ({
      id: x.id as string,
      track: x.track as string,
      src: x.src as string,
      start: num(x.start, 0, 0, 1e5),
      len: num(x.len, 4, 0.01, 1e5),
      offset: num(x.offset, 0, 0, 36000),
      loop: x.loop === true,
      gain: num(x.gain, 1, 0, 2),
      fadeIn: num(x.fadeIn, 0, 0, 60),
      fadeOut: num(x.fadeOut, 0, 0, 60),
    }))
  const sections = objs(s.sections)
    .filter((x) => typeof x.id === 'string')
    .map((x): Section => ({ id: x.id as string, name: str(x.name, 'Section', 24), len: num(x.len, 16, 1, 4096) }))
  return { v: 1, id: s.id, name: str(s.name, 'Song'), bpm: num(s.bpm, 90, 40, 240), updatedAt: num(s.updatedAt, 0, 0, 1e15), tracks, clips, sections, sources }
}

export const beatSec = (bpm: number) => 60 / bpm
export const sourceOf = (s: Song, c: Clip) => s.sources.find((x) => x.id === c.src)
export const sourceSec = (src: Source, bpm: number) => (src.kind === 'beat' ? (src.bars ?? 1) * BEATS_PER_BAR * beatSec(bpm) : src.sec)

/** One repeat's length in seconds: a whole number of beats when the sound nearly is one, else its own length. */
export function periodSec(src: Source, bpm: number): number {
  const sec = sourceSec(src, bpm)
  const b = beatSec(bpm)
  const n = Math.round(sec / b)
  return n >= 1 && Math.abs(n * b - sec) / sec <= FIT ? n * b : sec
}

/** A loop that doesn't come out on the beat at this tempo, so its repeats would drift against the bars. */
export function offGrid(src: Source, bpm: number): boolean {
  const n = periodSec(src, bpm) / beatSec(bpm)
  return Math.abs(n - Math.round(n)) > 1e-3
}

export const sectionsEnd = (s: Song) => s.sections.reduce((n, x) => n + x.len, 0)
export const clipsEnd = (s: Song) => s.clips.reduce((n, c) => Math.max(n, c.start + c.len), 0)
/** The song's end in beats. */
export const songEnd = (s: Song) => Math.max(sectionsEnd(s), clipsEnd(s))
export const sectionStart = (s: Song, i: number) => s.sections.slice(0, i).reduce((n, x) => n + x.len, 0)
export const sectionAt = (s: Song, beat: number) => {
  let at = 0
  for (let i = 0; i < s.sections.length; i++) {
    if (beat >= at - EPS && beat < at + s.sections[i].len - EPS) return i
    at += s.sections[i].len
  }
  return -1
}

export type Snap = 'bar' | 'beat' | 'off'
export function snapTo(beat: number, snap: Snap): number {
  if (snap === 'off') return Math.max(0, beat)
  const g = snap === 'bar' ? BEATS_PER_BAR : 1
  return Math.max(0, Math.round(beat / g) * g)
}

/** The tracks that sound: the soloed ones when any is, else all that aren't muted. */
export const audible = (s: Song, t: Track) => (s.tracks.some((x) => x.solo) ? t.solo && !t.mute : !t.mute)

// ---- Clips ---------------------------------------------------------------------------------------------------

const wrap = (x: number, p: number) => {
  const r = ((x % p) + p) % p
  return p - r < 1e-7 ? 0 : r
}

/** How long a clip can be from its offset, in beats (a repeating one has no end). */
export function maxLen(c: Clip, src: Source, bpm: number): number {
  return c.loop ? Infinity : Math.max(0.01, (sourceSec(src, bpm) - c.offset) / beatSec(bpm))
}

const patch = (s: Song, id: string, p: Partial<Clip>): Song => ({ ...s, clips: s.clips.map((c) => (c.id === id ? { ...c, ...p } : c)) })

export const setClip = patch

export const moveClip = (s: Song, id: string, start: number, track: string): Song => patch(s, id, { start: Math.max(0, start), track })

/** Drags the right edge to `end` (beats). */
export function trimEnd(s: Song, id: string, end: number): Song {
  const c = s.clips.find((x) => x.id === id)
  const src = c && sourceOf(s, c)
  if (!c || !src) return s
  return patch(s, id, { len: Math.min(maxLen(c, src, s.bpm), Math.max(0.25, end - c.start)) })
}

/** Drags the left edge to `start` (beats): the sound stays where it is, less (or more) of its front is heard. */
export function trimStart(s: Song, id: string, start: number): Song {
  const c = s.clips.find((x) => x.id === id)
  const src = c && sourceOf(s, c)
  if (!c || !src) return s
  const b = beatSec(s.bpm)
  let to = Math.min(c.start + c.len - 0.25, Math.max(0, start))
  if (!c.loop) to = Math.max(to, c.start - c.offset / b)
  const d = to - c.start
  const offset = c.loop ? wrap(c.offset + d * b, periodSec(src, s.bpm)) : Math.max(0, c.offset + d * b)
  return patch(s, id, { start: to, len: c.len - d, offset })
}

/** Turns repeating on or off; off, the clip is no longer than what's left of its sound. */
export function setLoop(s: Song, id: string, loop: boolean): Song {
  const c = s.clips.find((x) => x.id === id)
  const src = c && sourceOf(s, c)
  if (!c || !src) return s
  const n = { ...c, loop, offset: loop ? wrap(c.offset, periodSec(src, s.bpm)) : c.offset }
  return patch(s, id, { ...n, len: Math.min(c.len, maxLen(n, src, s.bpm)) })
}

/** The two halves of a clip cut at `beat`, which must be inside it. */
function halves(s: Song, c: Clip, beat: number): [Clip, Clip] {
  const src = sourceOf(s, c)!
  const d = beat - c.start
  const off = c.offset + d * beatSec(s.bpm)
  return [
    { ...c, len: d, fadeOut: 0 },
    { ...c, id: newId(), start: beat, len: c.len - d, offset: c.loop ? wrap(off, periodSec(src, s.bpm)) : off, fadeIn: 0 },
  ]
}
const inside = (c: Clip, beat: number) => beat > c.start + EPS && beat < c.start + c.len - EPS

/** Cuts every clip (or just `only`) that crosses `beat`. */
export function splitAt(s: Song, beat: number, only?: string): Song {
  if (!s.clips.some((c) => inside(c, beat) && (!only || c.id === only))) return s
  return { ...s, clips: s.clips.flatMap((c) => (inside(c, beat) && (!only || c.id === only) ? halves(s, c, beat) : [c])) }
}

export function duplicateClip(s: Song, id: string): { song: Song; id: string } {
  const c = s.clips.find((x) => x.id === id)
  if (!c) return { song: s, id }
  const copy = { ...c, id: newId(), start: c.start + c.len }
  return { song: { ...s, clips: [...s.clips, copy] }, id: copy.id }
}

export const removeClip = (s: Song, id: string): Song => ({ ...s, clips: s.clips.filter((c) => c.id !== id) })

const free = (s: Song, track: string, start: number, len: number) => !s.clips.some((c) => c.track === track && c.start < start + len - EPS && c.start + c.len > start + EPS)

/**
 * Puts a sound on the timeline at `start`: on `track` when there's room, else on the first track with room, else on
 * a new one. A loop goes in as one repeat (drag its edge for more); it repeats.
 */
export function addClip(s: Song, source: Source, start: number, track: string, loop: boolean): { song: Song; id: string } {
  const known = s.sources.find((x) => x.id === source.id)
  const base = known ? s : { ...s, sources: [...s.sources, source] }
  const len = Math.max(0.05, (loop ? periodSec(source, s.bpm) : sourceSec(source, s.bpm)) / beatSec(s.bpm))
  let tracks = base.tracks
  let to = [track, ...tracks.map((t) => t.id)].find((t) => tracks.some((x) => x.id === t) && free(s, t, start, len))
  if (!to) {
    const t = newTrack(tracks.length + 1)
    tracks = [...tracks, t]
    to = t.id
  }
  const clip: Clip = { id: newId(), track: to, src: source.id, start: Math.max(0, start), len, offset: 0, loop, gain: 1, fadeIn: 0, fadeOut: 0 }
  return { song: { ...base, tracks, clips: [...base.clips, clip] }, id: clip.id }
}

// ---- Tempo and tracks ------------------------------------------------------------------------------------------

/**
 * Changes the tempo. Everything keeps its bar. Repeating clips keep their length in bars; a clip played once keeps
 * its length in seconds (it's the same piece of sound), so a cut recording is never clipped or run on.
 */
export function setBpm(s: Song, bpm: number): Song {
  const to = Math.min(240, Math.max(40, bpm))
  if (to === s.bpm) return s
  const clips = s.clips.map((c) => {
    const src = sourceOf(s, c)
    if (src?.kind === 'beat') return { ...c, offset: (c.offset * s.bpm) / to }
    return c.loop ? c : { ...c, len: (c.len * to) / s.bpm }
  })
  return { ...s, bpm: to, clips }
}

export const setTrack = (s: Song, id: string, p: Partial<Track>): Song => ({ ...s, tracks: s.tracks.map((t) => (t.id === id ? { ...t, ...p } : t)) })
export const addTrack = (s: Song): Song => ({ ...s, tracks: [...s.tracks, newTrack(s.tracks.length + 1)] })
export const removeTrack = (s: Song, id: string): Song =>
  s.tracks.length < 2 ? s : { ...s, tracks: s.tracks.filter((t) => t.id !== id), clips: s.clips.filter((c) => c.track !== id) }

// ---- Sections: the song in pieces ------------------------------------------------------------------------------

export const SECTION_NAMES = ['Intro', 'Verse', 'Pre-chorus', 'Chorus', 'Bridge', 'Solo', 'Break', 'Outro']

export function addSection(s: Song, name: string, bars = 8): Song {
  return { ...s, sections: [...s.sections, { id: newId(), name, len: bars * BEATS_PER_BAR }] }
}

/** A common song form, to fill in. */
export const FORM: [string, number][] = [['Intro', 4], ['Verse', 8], ['Chorus', 8], ['Verse', 8], ['Chorus', 8], ['Outro', 4]]
export const addForm = (s: Song): Song => FORM.reduce((x, [n, bars]) => addSection(x, n, bars), s)

export const renameSection = (s: Song, id: string, name: string): Song => ({ ...s, sections: s.sections.map((x) => (x.id === id ? { ...x, name: name.slice(0, 24) } : x)) })

/** Cuts a section in two at `beat`; past the last section, makes one that reaches from its end to `beat`. */
export function splitSection(s: Song, beat: number): Song {
  const i = sectionAt(s, beat)
  if (i < 0) {
    const len = beat - sectionsEnd(s)
    return len > EPS ? { ...s, sections: [...s.sections, { id: newId(), name: `Part ${s.sections.length + 1}`, len }] } : s
  }
  const x = s.sections[i]
  const d = beat - sectionStart(s, i)
  if (d < EPS) return s
  const sections = [...s.sections]
  sections.splice(i, 1, { ...x, len: d }, { id: newId(), name: `${x.name} (2)`.slice(0, 24), len: x.len - d })
  return { ...s, sections }
}

const shiftFrom = (clips: Clip[], from: number, by: number) => clips.map((c) => (c.start >= from - EPS ? { ...c, start: Math.max(0, c.start + by) } : c))
const within = (c: Clip, a: number, b: number) => c.start >= a - EPS && c.start < b - EPS

/** The section's place, with every clip cut at its two edges. */
function lift(s: Song, id: string) {
  const i = s.sections.findIndex((x) => x.id === id)
  if (i < 0) return null
  const a = sectionStart(s, i)
  const b = a + s.sections[i].len
  return { i, a, b, song: splitAt(splitAt(s, a), b) }
}

/** Copies a section, with everything in it, right after itself. */
export function duplicateSection(s: Song, id: string): Song {
  const l = lift(s, id)
  if (!l) return s
  const len = l.b - l.a
  const copies = l.song.clips.filter((c) => within(c, l.a, l.b)).map((c) => ({ ...c, id: newId(), start: c.start + len }))
  const sections = [...l.song.sections]
  sections.splice(l.i + 1, 0, { ...sections[l.i], id: newId() })
  return { ...l.song, sections, clips: [...shiftFrom(l.song.clips, l.b, len), ...copies] }
}

/** Takes a section out, with everything in it; what follows moves up. */
export function removeSection(s: Song, id: string): Song {
  const l = lift(s, id)
  if (!l) return s
  return { ...l.song, sections: l.song.sections.filter((x) => x.id !== id), clips: shiftFrom(l.song.clips.filter((c) => !within(c, l.a, l.b)), l.b, l.a - l.b) }
}

/** Swaps a section, with everything in it, with the one before (−1) or after (+1) it. */
export function moveSection(s: Song, id: string, dir: -1 | 1): Song {
  const i = s.sections.findIndex((x) => x.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= s.sections.length) return s
  const first = Math.min(i, j)
  const a = sectionStart(s, first)
  const m = a + s.sections[first].len
  const b = m + s.sections[first + 1].len
  const cut = splitAt(splitAt(splitAt(s, a), m), b)
  const clips = cut.clips.map((c) => (within(c, a, m) ? { ...c, start: c.start + (b - m) } : within(c, m, b) ? { ...c, start: c.start - (m - a) } : c))
  const sections = [...cut.sections]
  ;[sections[first], sections[first + 1]] = [sections[first + 1], sections[first]]
  return { ...cut, sections, clips }
}

/** Makes a section longer (empty bars at its end) or shorter (its last bars go); what follows moves along. */
export function resizeSection(s: Song, id: string, len: number): Song {
  const l = lift(s, id)
  if (!l) return s
  const to = Math.max(1, len)
  const by = to - (l.b - l.a)
  if (Math.abs(by) < EPS) return s
  let song = l.song
  if (by < 0) {
    song = splitAt(song, l.a + to)
    song = { ...song, clips: song.clips.filter((c) => !within(c, l.a + to, l.b)) }
  }
  return { ...song, sections: song.sections.map((x) => (x.id === id ? { ...x, len: to } : x)), clips: shiftFrom(song.clips, l.b, by) }
}

// ---- What to play -----------------------------------------------------------------------------------------------

/** One stretch of a sound to play. Times are seconds from the song's start. */
export interface Voice {
  at: number
  offset: number // into the sound
  dur: number // on the timeline
  rate: number
  /** The sound itself loops (seamless); `offset` is where it starts in it. */
  loop: boolean
}

/**
 * The stretches that play a clip from `from` seconds on. A loop that fits the grid is one looping voice (at a rate
 * up to 0.3% off, to stay exact); one that nearly fits starts again on each repeat's beat.
 */
export function voicesFor(c: Clip, src: Source, bpm: number, from = 0): Voice[] {
  const b = beatSec(bpm)
  const at = c.start * b
  const end = at + c.len * b
  const t0 = Math.max(at, from)
  if (t0 >= end - 1e-4) return []
  const sec = sourceSec(src, bpm)
  if (!c.loop) {
    const offset = c.offset + (t0 - at)
    const dur = Math.min(end - t0, sec - offset)
    return dur > 1e-4 ? [{ at: t0, offset, dur, rate: 1, loop: false }] : []
  }
  const p = periodSec(src, bpm)
  const phase = wrap(c.offset + (t0 - at), p)
  const rate = sec / p
  if (Math.abs(rate - 1) <= RATE_FIT) return [{ at: t0, offset: phase * rate, dur: end - t0, rate, loop: true }]
  const out: Voice[] = []
  let t = t0
  let off = phase
  while (t < end - 1e-4) {
    const dur = Math.min(p - off, end - t, sec - off)
    if (dur > 1e-4) out.push({ at: t, offset: off, dur, rate: 1, loop: false })
    t += p - off
    off = 0
  }
  return out
}

/** Whether a clip carries straight on from another on its track (a cut that changes nothing), at each end. */
export function joins(s: Song, c: Clip): { left: boolean; right: boolean } {
  const src = sourceOf(s, c)
  if (!src) return { left: false, right: false }
  const b = beatSec(s.bpm)
  const p = periodSec(src, s.bpm)
  const follows = (x: Clip, y: Clip) => {
    if (x.track !== y.track || x.src !== y.src || x.loop !== y.loop || x.gain !== y.gain || Math.abs(x.start + x.len - y.start) > 1e-4) return false
    const d = x.offset + x.len * b - y.offset
    const r = x.loop ? Math.min(wrap(d, p), p - wrap(d, p)) : Math.abs(d)
    return r < 1e-3
  }
  return { left: s.clips.some((x) => x.id !== c.id && follows(x, c)), right: s.clips.some((x) => x.id !== c.id && follows(c, x)) }
}

/** The part of a recorded take between two audio frames, from the blocks it arrived in (gaps are silence). */
export function cutTake(blocks: { frame: number; ch: Float32Array[] }[], from: number, to: number): Float32Array[] {
  const n = Math.max(0, to - from)
  const out = [new Float32Array(n), new Float32Array(n)]
  for (const bl of blocks) {
    const len = bl.ch[0].length
    const a = Math.max(from, bl.frame)
    const z = Math.min(to, bl.frame + len)
    if (z <= a) continue
    for (let k = 0; k < 2; k++) out[k].set((bl.ch[k] ?? bl.ch[0]).subarray(a - bl.frame, z - bl.frame), a - from)
  }
  // Both sides the same (a dry guitar): one channel is enough.
  for (let i = 0; i < n; i++) if (Math.abs(out[0][i] - out[1][i]) > 1e-5) return out
  return [out[0]]
}
