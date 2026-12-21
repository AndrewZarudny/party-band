// Plays the timeline, records the guitar onto it and exports it. Every clip is scheduled ahead on the audio clock, so
// timing never depends on the page; an edit while it plays swaps only the clips it changed. The export runs the same
// scheduling in an offline context.
import { useSyncExternalStore } from 'react'
import { engine } from '../audio/engine'
import { holdReload } from '../account/activity'
import { encodeWav24 } from '../gig/timing'
import { defaultOffsetMs, deviceKey, loadLatency } from '../lessons/calibration'
import { BEATS_PER_BAR, addClip, audible, beatSec, cutTake, joins, songEnd, sourceOf, voicesFor } from './model'
import type { Clip, Song } from './model'
import { bufferFor, keepOnly, sourceFromTake } from './sources'
import { edit, onTimeline, setError, timeline } from './store'

const LEAD = 0.08 // seconds from pressing Play to the first sound
const DECLICK = 0.004 // the shortest fade at a clip's edges, unless it carries straight on from the last one
/** A take's longest length: past it, a stereo 24-bit WAV no longer fits the account (100 MB a file). */
export const MAX_TAKE_SEC = 330

export interface PlayerView {
  playing: boolean
  loading: boolean
  /** Counting in, or recording the guitar onto `track`. */
  recording: { track: string; from: number } | null
  click: boolean
  exporting: boolean
  /** Sounds whose audio couldn't be found. */
  missing: string[]
}

let view: PlayerView = { playing: false, loading: false, recording: null, click: false, exporting: false, missing: [] }
const ls = new Set<() => void>()
function set(p: Partial<PlayerView>) {
  view = { ...view, ...p }
  holdReload('timeline', view.playing || view.recording !== null)
  ls.forEach((l) => l())
}
export const usePlayer = () =>
  useSyncExternalStore(
    (f) => {
      ls.add(f)
      return () => ls.delete(f)
    },
    () => view,
  )
export const player = () => view
export const setClick = (click: boolean) => set({ click })

// ---- Scheduling, live and offline ------------------------------------------------------------------------------

interface Playing {
  sig: string
  g: GainNode
  srcs: AudioBufferSourceNode[]
}

/** Schedules a clip into `dest`: `zero` is the context time of the song's start, `from` the first second to play. */
function schedule(ctx: BaseAudioContext, dest: AudioNode, song: Song, c: Clip, buf: AudioBuffer, zero: number, from: number): Playing | null {
  const src = sourceOf(song, c)
  if (!src) return null
  const voices = voicesFor(c, src, song.bpm, from)
  if (!voices.length) return null
  const frame = (t: number) => Math.max(0, Math.round(t * ctx.sampleRate) / ctx.sampleRate)
  const b = beatSec(song.bpm)
  const at = c.start * b
  const last = voices[voices.length - 1]
  const end = last.at + last.dur
  const j = joins(song, c)
  const len = end - at
  const fi = Math.min(Math.max(c.fadeIn, j.left ? 0 : DECLICK), len / 2)
  const fo = Math.min(Math.max(c.fadeOut, j.right ? 0 : DECLICK), len / 2)
  const g = ctx.createGain()
  const start = voices[0].at
  const level = (t: number) => c.gain * Math.min(1, fi > 0 ? (t - at) / fi : 1, fo > 0 ? (end - t) / fo : 1)
  // Started in the middle, the clip still comes in over a few ms.
  const inEnd = start > at + 1e-6 ? Math.min(start + DECLICK, end) : start
  g.gain.setValueAtTime(inEnd > start ? 0 : level(start), frame(zero + start))
  if (inEnd > start) g.gain.linearRampToValueAtTime(level(inEnd), frame(zero + inEnd))
  if (at + fi > inEnd) g.gain.linearRampToValueAtTime(c.gain, frame(zero + at + fi))
  if (fo > 0 && end > inEnd) {
    if (end - fo > Math.max(at + fi, inEnd)) g.gain.setValueAtTime(c.gain, frame(zero + end - fo))
    g.gain.linearRampToValueAtTime(0, frame(zero + end))
  }
  g.connect(dest)
  const srcs = voices.map((v, i) => {
    const n = ctx.createBufferSource()
    n.buffer = buf
    n.playbackRate.value = v.rate
    // Repeats that start again on the beat get their own tiny edges, so cutting the sound short never clicks.
    let out: AudioNode = g
    if (voices.length > 1) {
      const e = ctx.createGain()
      const t = frame(zero + v.at)
      const z = frame(zero + v.at + v.dur)
      const d = Math.min(DECLICK, v.dur / 2)
      if (i > 0) {
        e.gain.setValueAtTime(0, t)
        e.gain.linearRampToValueAtTime(1, t + d)
      }
      if (i < voices.length - 1) {
        e.gain.setValueAtTime(1, z - d)
        e.gain.linearRampToValueAtTime(0, z)
      }
      e.connect(g)
      out = e
    }
    n.connect(out)
    // Whole frames, rounded the same way on both sides of a cut (the sound's lag behind the song is the same there),
    // so the halves of a split clip meet to the sample.
    const r = ctx.sampleRate
    const offset = Math.max(0, (Math.round((v.offset - v.at) * r) + Math.round(v.at * r)) / r)
    if (v.loop) n.loop = true
    n.start(frame(zero + v.at), v.loop ? offset % buf.duration : offset)
    n.stop(frame(zero + v.at + v.dur))
    return n
  })
  return { sig: '', g, srcs }
}

const sigOf = (s: Song, c: Clip) => {
  const j = joins(s, c)
  return JSON.stringify([c.src, c.start, c.len, c.offset, c.loop, c.gain, c.fadeIn, c.fadeOut, s.bpm, j.left, j.right, c.track])
}

// ---- Live --------------------------------------------------------------------------------------------------------

interface Out {
  ctx: AudioContext
  master: GainNode
  tracks: Map<string, GainNode>
}
let out: Out | null = null
const live = new Map<string, Playing>()
let zero = 0 // context time of the song's start
let cursor = 0 // where Play starts, in beats
let run = 0 // goes up on every start and stop, so a slow load never starts a stopped song
let endTimer = 0

const wholeFrame = (ctx: BaseAudioContext, t: number) => Math.round(t * ctx.sampleRate) / ctx.sampleRate

async function output(): Promise<Out> {
  if (out) return out
  const ctx = await engine.ensureContext(false)
  const master = ctx.createGain()
  // A safety limiter for the speakers only (the export is scaled instead). The compressor adds make-up gain of its
  // own (Web Audio spec): `trim` takes it back out.
  const lim = new DynamicsCompressorNode(ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.12 })
  const trim = ctx.createGain()
  trim.gain.value = Math.pow(10, (-3 * (1 - 1 / 20) * 0.6) / 20)
  master.connect(lim).connect(trim).connect(engine.mainOut ?? ctx.destination)
  out = { ctx, master, tracks: new Map() }
  return out
}

function trackNode(o: Out, id: string): GainNode {
  let g = o.tracks.get(id)
  if (!g) {
    g = o.ctx.createGain()
    const t = timeline().song.tracks.find((x) => x.id === id)
    g.gain.value = t && audible(timeline().song, t) ? t.vol : 0
    g.connect(o.master)
    o.tracks.set(id, g)
  }
  return g
}

function drop(id: string) {
  const p = live.get(id)
  if (!p || !out) return
  live.delete(id)
  const t = out.ctx.currentTime
  p.g.gain.cancelScheduledValues(t)
  p.g.gain.setTargetAtTime(0, t, 0.005)
  for (const s of p.srcs) {
    try {
      s.stop(t + 0.04)
    } catch {
      /* already stopped */
    }
  }
  window.setTimeout(() => p.g.disconnect(), 200)
}

/** Where the song is now, in beats. */
export function position(): number {
  if (!view.playing || !out) return cursor
  return Math.max(0, (out.ctx.currentTime - zero) / beatSec(timeline().song.bpm))
}

/** Every sound's audio, loaded; the names of those that are missing are shown. */
async function loadAll(ctx: BaseAudioContext, song: Song) {
  const used = song.sources.filter((s) => song.clips.some((c) => c.src === s.id))
  const got = new Map<string, AudioBuffer>()
  const missing: string[] = []
  await Promise.all(
    used.map(async (s) => {
      const b = await bufferFor(ctx, s, song.bpm)
      if (b) got.set(s.id, b)
      else missing.push(s.name)
    }),
  )
  if (missing.join() !== view.missing.join()) set({ missing })
  return got
}

/** Brings what's scheduled in line with the song: called at the start and after every edit. */
async function sync(n: number) {
  const o = await output()
  const bufs = await loadAll(o.ctx, timeline().song)
  if (n !== run) return
  const song = timeline().song
  for (const t of song.tracks) trackNode(o, t.id).gain.setTargetAtTime(audible(song, t) ? t.vol : 0, o.ctx.currentTime, 0.015)
  for (const [id, p] of live) {
    const c = song.clips.find((x) => x.id === id)
    if (!c || sigOf(song, c) !== p.sig) drop(id)
  }
  const from = Math.max(0, o.ctx.currentTime + 0.02 - zero, cursor * beatSec(song.bpm))
  for (const c of song.clips) {
    const buf = bufs.get(c.src)
    if (live.has(c.id) || !buf) continue
    const p = schedule(o.ctx, trackNode(o, c.track), song, c, buf, zero, from)
    if (p) live.set(c.id, { ...p, sig: sigOf(song, c) })
  }
}

let bpmNow = 0
onTimeline(() => {
  const song = timeline().song
  if (!view.playing || !out) return
  // A new tempo: carry on from the same beat.
  if (song.bpm !== bpmNow) {
    const beat = Math.max(0, (out.ctx.currentTime - zero) / beatSec(bpmNow))
    zero = wholeFrame(out.ctx, out.ctx.currentTime - beat * beatSec(song.bpm))
    cursor = Math.min(cursor, beat)
    bpmNow = song.bpm
    nextClick = Math.ceil(beat)
  }
  void sync(run)
})

let nextClick = 0
/** The metronome (looked ahead a little) and the stop at the song's end. */
function tick() {
  if (!out || !view.playing) return
  const song = timeline().song
  const b = beatSec(song.bpm)
  const now = out.ctx.currentTime
  while (zero + nextClick * b < now + 0.15) {
    const t = zero + nextClick * b
    if (t >= now - 0.01 && (view.click || nextClick * b < cursor * b - 1e-6)) engine.click(t, ((nextClick % BEATS_PER_BAR) + BEATS_PER_BAR) % BEATS_PER_BAR === 0, 0.35)
    nextClick++
  }
  if (view.recording) {
    if (now - zero - view.recording.from * b > MAX_TAKE_SEC) void stop()
  } else if ((now - zero) / b > songEnd(song) + 0.1) void stop(true)
}

/** Plays from the playhead (from the top when it's at the end); `countIn` beats of clicks come first. */
export async function play(countIn = 0) {
  if (view.playing || view.loading) return
  if (engine.ctx?.state !== 'running') void engine.ensureContext(false)
  const n = ++run
  const song = timeline().song
  if (!countIn && cursor >= songEnd(song) - 1e-6) cursor = 0
  set({ loading: true })
  try {
    const o = await output()
    keepOnly(song, o.ctx.sampleRate)
    await loadAll(o.ctx, song)
    if (n !== run) return
    const b = beatSec(timeline().song.bpm)
    bpmNow = timeline().song.bpm
    zero = wholeFrame(o.ctx, o.ctx.currentTime + LEAD + (countIn - cursor) * b)
    nextClick = Math.ceil(cursor - countIn - 1e-6)
    set({ playing: true, loading: false })
    window.clearInterval(endTimer)
    endTimer = window.setInterval(tick, 30)
    tick()
    await sync(n)
  } catch (err) {
    if (n === run) set({ playing: false, loading: false })
    setError(`Couldn't play the song: ${err instanceof Error ? err.message : String(err)}`)
  }
}

/** Stops (keeping a take that was being recorded). The playhead stays where it was, or goes back to where Play began. */
export async function stop(back = false) {
  const at = position()
  const rec = view.recording
  run++
  window.clearInterval(endTimer)
  for (const id of [...live.keys()]) drop(id)
  if (!back && !rec) cursor = at
  set({ playing: false, loading: false, recording: null })
  if (rec) await finishTake(rec.track, rec.from)
}

export const toggle = () => (view.playing || view.loading ? stop() : play())

/** Moves the playhead (playing carries on from there). */
export function seek(beat: number) {
  if (view.recording) return
  const was = view.playing
  if (was) void stop()
  cursor = Math.max(0, beat)
  ls.forEach((l) => l())
  if (was) void play()
}

// ---- Recording the guitar ------------------------------------------------------------------------------------------

// Copies the guitar (after the amp and effects) to the page in blocks stamped with their audio frame, so a take can be
// put on the grid to the sample.
const TAP = `
class TimelineTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = false; this.fill = 0; this.at = 0;
    this.buf = [new Float32Array(4096), new Float32Array(4096)];
    this.port.onmessage = (e) => { if (!e.data.on) this.flush(); this.on = e.data.on; if (!this.on) this.port.postMessage({ end: true }); };
  }
  flush() {
    if (!this.fill) return;
    const ch = this.buf.map((b) => b.slice(0, this.fill));
    this.port.postMessage({ frame: this.at, ch }, ch.map((b) => b.buffer));
    this.fill = 0;
  }
  process(inputs) {
    if (!this.on) return true;
    const inp = inputs[0] || [];
    if (!this.fill) this.at = currentFrame;
    for (let c = 0; c < 2; c++) {
      const s = inp[c] || inp[0];
      if (s) this.buf[c].set(s, this.fill); else this.buf[c].fill(0, this.fill, this.fill + 128);
    }
    this.fill += 128;
    if (this.fill >= 4096) this.flush();
    return true;
  }
}
registerProcessor('timeline-tap', TimelineTap);
`
let tap: AudioWorkletNode | null = null
let blocks: { frame: number; ch: Float32Array[] }[] = []
let ended: (() => void) | null = null

async function ensureTap(): Promise<AudioWorkletNode> {
  if (tap) return tap
  const { ctx } = await output()
  const url = URL.createObjectURL(new Blob([TAP], { type: 'application/javascript' }))
  await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
  const n = new AudioWorkletNode(ctx, 'timeline-tap', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' })
  n.port.onmessage = (e: MessageEvent<{ frame: number; ch: Float32Array[]; end?: boolean }>) => {
    if (e.data.end) ended?.()
    else blocks.push(e.data)
  }
  engine.output?.connect(n)
  tap = n
  return n
}

/** Records the guitar onto `track` from the playhead, after a bar of clicks, with the song playing. */
export async function record(track: string) {
  if (view.recording) return stop()
  if (view.playing) await stop()
  try {
    const t = await ensureTap()
    blocks = []
    t.port.postMessage({ on: true })
    set({ recording: { track, from: cursor } })
    await play(BEATS_PER_BAR)
    if (!view.playing) {
      t.port.postMessage({ on: false })
      set({ recording: null })
    }
  } catch (err) {
    set({ recording: null })
    setError(`Couldn't record: ${err instanceof Error ? err.message : String(err)}`)
  }
}

async function finishTake(track: string, from: number) {
  const o = out
  if (!o || !tap) return
  const song = timeline().song
  const rate = o.ctx.sampleRate
  // What was played at a moment arrives a round trip later: take it from there, so the take sits on the beat.
  const late = (loadLatency(deviceKey())?.offsetMs ?? defaultOffsetMs()) / 1000
  const a = Math.round((zero + from * beatSec(song.bpm) + late) * rate)
  const z = Math.round((o.ctx.currentTime + late) * rate)
  await new Promise((r) => setTimeout(r, late * 1000 + 60))
  const done = new Promise<void>((r) => {
    ended = r
    window.setTimeout(r, 1000)
  })
  tap.port.postMessage({ on: false })
  await done
  const got = blocks
  blocks = []
  if (z - a < rate * 0.2) return // stopped during the count-in
  const data = cutTake(got, a, z)
  if (!data.some((c) => c.some((x) => Math.abs(x) > 0.001))) return setError('The take was silent, so it was not kept. Check that the guitar is connected and its meter moves.')
  try {
    const n = song.sources.filter((s) => s.name.startsWith('Guitar take')).length + 1
    const source = await sourceFromTake(song, data, rate, `Guitar take ${n}`)
    if (timeline().song.id !== song.id) return
    edit((s) => addClip(s, source, from, track, false).song)
  } catch {
    setError("Couldn't save the take: this browser is out of space.")
  }
}

// ---- Export ----------------------------------------------------------------------------------------------------

/** The most a mix may be (−1 dBFS), so players and converters never clip it. */
const CEILING = Math.pow(10, -1 / 20)

/** The whole song as stereo audio at the app's rate. Louder than −1 dBFS, it is turned down whole, never squashed. */
export async function renderSong(song: Song): Promise<{ data: Float32Array[]; rate: number } | null> {
  const ctx = await engine.ensureContext(false)
  const sec = songEnd(song) * beatSec(song.bpm)
  if (!song.clips.length || sec <= 0) return null
  const bufs = await loadAll(ctx, song)
  const off = new OfflineAudioContext(2, Math.ceil(sec * ctx.sampleRate), ctx.sampleRate)
  for (const t of song.tracks) {
    if (!audible(song, t)) continue
    const g = off.createGain()
    g.gain.value = t.vol
    g.connect(off.destination)
    for (const c of song.clips) {
      const buf = c.track === t.id ? bufs.get(c.src) : undefined
      if (buf) schedule(off, g, song, c, buf, 0, 0)
    }
  }
  const r = await off.startRendering()
  const data = [r.getChannelData(0), r.getChannelData(1)]
  let peak = 0
  for (const d of data) for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak) peak = Math.abs(d[i])
  if (peak > CEILING) for (const d of data) for (let i = 0; i < d.length; i++) d[i] *= CEILING / peak
  return { data, rate: ctx.sampleRate }
}

/** Downloads the song as a 24-bit stereo WAV. */
export async function exportSong() {
  if (view.exporting) return
  set({ exporting: true })
  try {
    const song = timeline().song
    const r = await renderSong(song)
    if (!r) return setError('There is nothing on the timeline to export yet.')
    const url = URL.createObjectURL(new Blob([encodeWav24(r.data, r.rate)], { type: 'audio/wav' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${song.name.replace(/[/\\:*?"<>|]/g, '-')}.wav`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (err) {
    setError(`Couldn't export the song: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    set({ exporting: false })
  }
}
