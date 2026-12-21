// The timeline's sounds: getting one from My loops, the drum beats, the built-in sounds, a Songs recording or a file,
// and its audio when it plays. A loop or file is copied into the song ("clip:<song>:<id>" in the library's pads
// store), so deleting it from My loops later never leaves a hole in a song.
import { analyzeBeats } from '../audio/recording'
import { beatById, fitBars } from '../gig/beatPatterns'
import { renderBeat } from '../gig/beats'
import { SOUNDS, soundBuffer } from '../gig/sounds'
import { encodeWav24 } from '../gig/timing'
import { gigLoop } from '../gig/tracks'
import { getPadEntry, getRecording, rawKeys, savePad } from '../music/library'
import { BEATS_PER_BAR, newId, sourceSec } from './model'
import type { Song, Source } from './model'

/** Files over this can't follow the account (its limit is 100 MB a file). */
const MAX_FILE = 100 * 1024 * 1024

/** A sound ready to go in, and what it says about the tempo and where its first beat is. */
export interface Piece {
  source: Source
  loop: boolean
  /** The tempo it was made at, when known. */
  bpm?: number
  /** Seconds to its first downbeat. */
  firstBeat?: number
}

/** A voice recorded in the Gig looper: played once unless told to repeat. */
const isVoiceTake = (id: string) => id.startsWith('sample:voice-')

const store = async (songId: string, name: string, data: ArrayBuffer, sec: number) => {
  const ref = `clip:${songId}:${newId()}`
  await savePad({ id: ref, name, addedAt: Date.now(), data, sec })
  return ref
}

/** `id`: "sample:…" (My loops), "beat:…", "rec:<title|artist>" or a built-in sound's id. */
export async function pieceFor(ctx: BaseAudioContext, song: Song, id: string): Promise<Piece> {
  const known = song.sources.find((s) => s.from === id)
  if (id.startsWith('beat:')) {
    const def = beatById(id.slice(5))
    if (!def) throw new Error('That beat is gone.')
    return { source: known ?? { id: newId(), ref: id, name: def.name, kind: 'beat', bars: def.bars, sec: def.bars * 2, from: id }, loop: true }
  }
  if (id.startsWith('rec:')) {
    const e = await getRecording(id.slice(4))
    if (!e) throw new Error('That recording is gone.')
    const name = id.slice(4).split('|')[0] || e.fileName
    const sec = known?.sec ?? (await ctx.decodeAudioData(e.data.slice(0))).duration
    const beat0 = e.firstBeat + e.offsetMs / 1000 + (e.beatShift * 60) / e.bpm
    return { source: known ?? { id: newId(), ref: id, name, kind: 'audio', sec, from: id }, loop: false, bpm: e.bpm, firstBeat: beat0 }
  }
  if (id.startsWith('sample:')) {
    const loop = !isVoiceTake(id)
    const tempo = (sec: number) => (loop ? fitBars(sec, gigLoop().bpm).bpm : undefined)
    if (known) return { source: known, loop, bpm: tempo(known.sec) }
    const e = await getPadEntry(id)
    if (!e) throw new Error('That loop is gone.')
    const sec = (await ctx.decodeAudioData(e.data.slice(0))).duration
    const ref = await store(song.id, e.name, e.data, sec)
    return { source: { id: newId(), ref, name: e.name, kind: 'audio', sec, from: id }, loop, bpm: tempo(sec) }
  }
  const def = SOUNDS.find((s) => s.id === id)
  const buf = def && (await soundBuffer(ctx, id))
  if (!def || !buf) throw new Error("That sound couldn't be loaded.")
  return { source: known ?? { id: newId(), ref: id, name: def.name, kind: 'audio', sec: buf.duration, from: id }, loop: !!def.loops }
}

/** An audio file, kept as it is (no re-encoding). A long one is listened to for its tempo and first beat. */
export async function pieceFromFile(ctx: BaseAudioContext, song: Song, file: File): Promise<Piece> {
  if (file.size > MAX_FILE) throw new Error('That file is over 100 MB: save it as FLAC, M4A or MP3 first.')
  const data = await file.arrayBuffer()
  let buf: AudioBuffer
  try {
    buf = await ctx.decodeAudioData(data.slice(0))
  } catch {
    throw new Error("That file couldn't be read as audio.")
  }
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 40)
  const ref = await store(song.id, name, data, buf.duration)
  const source: Source = { id: newId(), ref, name, kind: 'audio', sec: buf.duration }
  if (buf.duration < 20) return { source, loop: false }
  const grid = analyzeBeats(buf, song.bpm)
  // Music that starts with the file has no attack for the beat finder to see: it then reports the second beat.
  const beat = 60 / grid.bpm
  const firstBeat = Math.abs(grid.firstBeat - beat) < 0.05 * beat ? grid.firstBeat - beat : grid.firstBeat
  return { source, loop: false, bpm: grid.bpm, firstBeat }
}

/** A recorded take, as a 24-bit WAV. */
export async function sourceFromTake(song: Song, data: Float32Array[], rate: number, name: string): Promise<Source> {
  const sec = data[0].length / rate
  return { id: newId(), ref: await store(song.id, name, encodeWav24(data, rate), sec), name, kind: 'audio', sec }
}

/** The Songs tab's recordings ("title|artist"). */
export const listRecordingIds = () => rawKeys('recordings').then((k) => k.map(String).sort())

// ---- Audio ---------------------------------------------------------------------------------------------------

const buffers = new Map<string, Promise<AudioBuffer | null>>()

const keyOf = (src: Source, bpm: number, rate: number) => (src.kind === 'beat' ? `${src.ref}|${bpm}|${rate}` : `${src.ref}|${rate}`)

async function load(ctx: BaseAudioContext, src: Source, bpm: number): Promise<AudioBuffer | null> {
  if (src.kind === 'beat') {
    const def = beatById(src.ref.slice(5))
    return def ? renderBeat(ctx, def, src.bars ?? def.bars, sourceSec(src, bpm)) : null
  }
  if (src.ref.startsWith('clip:') || src.ref.startsWith('rec:')) {
    const e = src.ref.startsWith('clip:') ? await getPadEntry(src.ref) : await getRecording(src.ref.slice(4))
    return e ? ctx.decodeAudioData(e.data.slice(0)) : null
  }
  return soundBuffer(ctx, src.ref)
}

/** The sound's audio at the context's rate; null when it's missing. */
export function bufferFor(ctx: BaseAudioContext, src: Source, bpm: number): Promise<AudioBuffer | null> {
  const k = keyOf(src, bpm, ctx.sampleRate)
  let p = buffers.get(k)
  if (!p) {
    p = load(ctx, src, bpm).catch(() => null)
    void p.then((b) => b || buffers.delete(k))
    buffers.set(k, p)
  }
  return p
}

/** Lets go of audio the song doesn't use (whole recordings are big). */
export function keepOnly(song: Song, rate: number) {
  const keep = new Set(song.sources.map((s) => keyOf(s, song.bpm, rate)))
  for (const k of buffers.keys()) if (!keep.has(k)) buffers.delete(k)
}

/** The loudest point in each of `n` equal slices of the sound, 0–1, for drawing it. */
export function peaksOf(buf: AudioBuffer, n: number): Float32Array {
  const out = new Float32Array(n)
  for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < n; i++) {
      const z = Math.min(d.length, Math.ceil(((i + 1) * d.length) / n))
      let m = out[i]
      for (let k = Math.floor((i * d.length) / n); k < z; k++) {
        const x = Math.abs(d[k])
        if (x > m) m = x
      }
      out[i] = m
    }
  }
  return out
}

/** Where a piece with a known first downbeat starts so that beat lands on a bar line, in beats from `at`. */
export function downbeatShift(firstBeat: number, bpm: number): number {
  const phase = (firstBeat * bpm) / 60
  const into = ((phase % BEATS_PER_BAR) + BEATS_PER_BAR) % BEATS_PER_BAR
  return into < 1e-6 ? 0 : BEATS_PER_BAR - into
}
