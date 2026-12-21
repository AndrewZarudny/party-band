// The Gig looper: four tracks that share one loop length. The first take sets the length (free: press again to
// close it; bars: a count-in, then exactly that many bars at the tempo). Every later take starts on the loop's
// top and lasts one loop, so the tracks stay locked to the sample. Each track is the same LoopCore as the Jam
// looper, running in its own audio worklet; overdubs, undo and clear work per track, play and stop for all.
import { useSyncExternalStore } from 'react'
import { engine } from '../audio/engine'
import { LoopCore } from '../audio/loopCore'
import type { LoopState } from '../audio/loopCore'
import { defaultOffsetMs, deviceKey, loadLatency } from '../lessons/calibration'
import { gigBus, wake } from './bus'
import { nextBoundary } from './timing'
import { applyTrim, autoTrim } from './trim'
import { openMic, voiceDelayMs, voiceInput } from './voiceMic'

export const TRACKS = 4
const MAX_SEC = 90
const TAIL_SEC = 0.3 // the ring-out after a take's end, folded onto the loop's start (see LoopCore)

const PROCESSOR = `
const Core = (${LoopCore.toString()});
class GigTrack extends AudioWorkletProcessor {
  constructor() {
    super();
    this.c = new Core(Math.round(sampleRate * ${MAX_SEC}));
    this.c.tail = Math.round(sampleRate * ${TAIL_SEC});
    this.wantTake = false;
    this.tick = 0;
    this.port.onmessage = (e) => {
      const m = e.data, c = this.c;
      const at = m.at != null ? Math.round(m.at * sampleRate) : currentFrame;
      if (m.type === 'rt') c.rt = Math.max(0, Math.round((m.ms / 1000) * sampleRate));
      else if (m.type === 'record') c.record(at, m.seconds ? Math.round(m.seconds * sampleRate) : 0);
      else if (m.type === 'close') c.close(at);
      else if (m.type === 'overdub') c.overdub();
      else if (m.type === 'play') c.play(at);
      else if (m.type === 'stop') c.stop();
      else if (m.type === 'undo') c.undo();
      else if (m.type === 'clear') c.clear();
      else if (m.type === 'take') { this.wantTake = true; this.sendTake(); return; }
      else if (m.type === 'mix') { const d = c.mix(); this.port.postMessage({ mix: d }, [d.buffer]); return; }
      else if (m.type === 'set' && m.data && m.data.length) {
        // A trimmed (or restored) first take: it becomes the loop, its top at 'top' (seconds; in the past to
        // carry on mid-loop, in the future to wait silently for it).
        c.layers = [m.data]; c.len = m.data.length; c.playStart = Math.round(m.top * sampleRate);
        if (c.state === 'overdubbing') c.state = 'playing';
        c.dub = null;
      }
      this.report();
    };
  }
  report() {
    const c = this.c;
    this.port.postMessage({ state: c.state, layers: c.layers.length, len: c.len / sampleRate, pos: c.progress(currentFrame) });
  }
  // The first take as recorded (its tail included) and the loop's length in it, once the tail is in.
  sendTake() {
    const c = this.c;
    if (!this.wantTake || c.tailPending()) return;
    this.wantTake = false;
    const d = c.raw ? c.raw.slice() : new Float32Array(0);
    this.port.postMessage({ take: d, takeLen: c.raw ? c.len : 0 }, [d.buffer]);
  }
  process(inputs, outputs) {
    const out = outputs[0] && outputs[0][0];
    if (!out) return true;
    const inp = inputs[0] && inputs[0][0];
    const before = this.c.state;
    this.c.process(inp || null, out, currentFrame);
    if (this.wantTake) this.sendTake();
    for (let ch = 1; ch < outputs[0].length; ch++) outputs[0][ch].set(out);
    if (this.c.state !== before || ++this.tick % 12 === 0) this.report();
    return true;
  }
}
registerProcessor('gig-track', GigTrack);
`

/** What a track records: the guitar through the amp, or the voice mic (voiceMic.ts). */
export type TrackSource = 'guitar' | 'voice'

export interface TrackView {
  source: TrackSource
  state: LoopState
  layers: number
  pos: number
  muted: boolean
  volume: number // 0–1.5
  /** Waiting for the loop's top to start recording. */
  armed: boolean
}

export type LengthMode = 'free' | 'bars'

export interface GigLoopView {
  ready: boolean
  error: string | null
  tracks: TrackView[]
  selected: number
  mode: LengthMode
  bars: number
  bpm: number
  click: boolean
  /** Pad hits go into the loops too (recorded with the guitar), not only to the speakers. */
  loopPads: boolean
  countIn: number | null
  /** The loop length in seconds once the first take is in, else 0. */
  loopSec: number
  /** Audio time of a loop top (any whole number of loops from here is one too); null with no loop. */
  origin: number | null
  playing: boolean
  /** Trim the free first take (silence in front, end on the beat). */
  autoTrim: boolean
  /** What the auto-trim did to the first take, shown under the looper; null when nothing. */
  trimNote: string | null
  /** Audio time the free first take started recording (for its running timer); null otherwise. */
  recStart: number | null
}

const blank = (): TrackView => ({ source: 'guitar', state: 'idle', layers: 0, pos: 0, muted: false, volume: 1, armed: false })

function loadPrefs(): Pick<GigLoopView, 'mode' | 'bars' | 'bpm' | 'click' | 'loopPads' | 'autoTrim'> {
  try {
    const o = JSON.parse(localStorage.getItem('gig-looper') ?? '{}') as Partial<GigLoopView>
    return {
      mode: o.mode === 'bars' ? 'bars' : 'free',
      bars: Number.isFinite(o.bars) ? Math.min(16, Math.max(1, o.bars!)) : 4,
      bpm: Number.isFinite(o.bpm) ? Math.min(240, Math.max(40, o.bpm!)) : 90,
      click: (o as { metro?: boolean }).metro === true,
      loopPads: o.loopPads !== false,
      autoTrim: o.autoTrim !== false,
    }
  } catch {
    return { mode: 'free', bars: 4, bpm: 90, click: false, loopPads: true, autoTrim: true }
  }
}

let view: GigLoopView = { ready: false, error: null, tracks: Array.from({ length: TRACKS }, blank), selected: 0, countIn: null, loopSec: 0, origin: null, playing: false, recStart: null, trimNote: null, ...loadPrefs() }
const ls = new Set<() => void>()
function set(p: Partial<GigLoopView>) {
  view = { ...view, ...p }
  if ('mode' in p || 'bars' in p || 'bpm' in p || 'click' in p || 'loopPads' in p || 'autoTrim' in p) {
    try {
      localStorage.setItem('gig-looper', JSON.stringify({ mode: view.mode, bars: view.bars, bpm: view.bpm, metro: view.click, loopPads: view.loopPads, autoTrim: view.autoTrim }))
    } catch {
      /* storage unavailable */
    }
  }
  ls.forEach((l) => l())
}
const setTrack = (i: number, p: Partial<TrackView>) => set({ tracks: view.tracks.map((t, j) => (j === i ? { ...t, ...p } : t)) })

export const gigLoop = () => view
/** Calls `f` on every change to the looper's view; returns the unsubscribe. */
export function onGigLoop(f: () => void) {
  ls.add(f)
  return () => {
    ls.delete(f)
  }
}
export const useGigLoop = () =>
  useSyncExternalStore(
    (f) => {
      ls.add(f)
      return () => ls.delete(f)
    },
    () => view,
  )

interface Node {
  n: AudioWorkletNode
  guitar: GainNode // the two sources into the track: one open, the other shut
  voice: GainNode
  g: GainNode
  a: AnalyserNode // what the track plays, before its volume (so a muted track still shows its sound)
}
let nodes: Node[] = []
let starting: Promise<Node[] | null> | null = null
let padsIn: GainNode | null = null // the pads, into every track's input (Loop the pads)
let master = -1 // the track whose first take set the length (free mode, while it records)

async function ensure(): Promise<Node[] | null> {
  if (nodes.length) return nodes
  starting ??= (async () => {
    try {
      const b = await gigBus()
      const url = URL.createObjectURL(new Blob([PROCESSOR], { type: 'application/javascript' }))
      await b.ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
      const made: Node[] = []
      padsIn = b.ctx.createGain()
      padsIn.gain.value = view.loopPads ? 1 : 0
      b.pads.connect(padsIn)
      for (let i = 0; i < TRACKS; i++) {
        const n = new AudioWorkletNode(b.ctx, 'gig-track', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 1, channelCountMode: 'explicit' })
        const g = b.ctx.createGain()
        g.gain.value = view.tracks[i].muted ? 0 : view.tracks[i].volume
        n.port.onmessage = (e: MessageEvent<{ state: LoopState; layers: number; len: number; pos: number; take?: Float32Array; takeLen?: number; mix?: Float32Array }>) => {
          if (e.data.mix) {
            mixWaiter[i]?.(e.data.mix)
            mixWaiter[i] = null
          } else if (e.data.take) {
            takeWaiter[i]?.({ data: e.data.take, len: e.data.takeLen ?? e.data.take.length })
            takeWaiter[i] = null
          } else onReport(i, e.data)
        }
        const guitar = b.ctx.createGain()
        const voice = b.ctx.createGain()
        guitar.gain.value = view.tracks[i].source === 'guitar' ? 1 : 0
        voice.gain.value = view.tracks[i].source === 'voice' ? 1 : 0
        engine.output?.connect(guitar).connect(n)
        voiceInput(b.ctx).connect(voice).connect(n)
        padsIn.connect(n)
        n.connect(g).connect(b.loops)
        const a = b.ctx.createAnalyser()
        a.fftSize = 1024
        n.connect(a)
        made.push({ n, guitar, voice, g, a })
      }
      nodes = made
      ;(globalThis as Record<string, unknown>).__gigNodes = made
      set({ ready: true, error: null })
      return nodes
    } catch (err) {
      set({ error: `The looper couldn't start: ${err instanceof Error ? err.message : String(err)}` })
      return null
    } finally {
      starting = null
    }
  })()
  return starting
}

function onReport(i: number, d: { state: LoopState; layers: number; len: number; pos: number }) {
  const t = view.tracks[i]
  const armed = d.state === 'recording' && !!engine.ctx && engine.ctx.currentTime < (armAt[i] ?? 0)
  if (t.state === d.state && t.layers === d.layers && Math.abs(t.pos - d.pos) < 0.004 && t.armed === armed) return
  const patch: Partial<GigLoopView> = {}
  // The free first take just closed: its length is the loop's.
  if (i === master && t.state === 'recording' && d.state === 'playing' && d.len > 0) {
    patch.loopSec = d.len
    master = -1
  }
  view = { ...view, ...patch, tracks: view.tracks.map((x, j) => (j === i ? { ...x, state: d.state, layers: d.layers, pos: d.pos, armed } : x)) }
  if (patch.loopSec) startClicks()
  ls.forEach((l) => l())
}

const armAt: number[] = []
const mixWaiter: (((d: Float32Array) => void) | null)[] = []

/** Track i's loop as one sound (every layer summed), for saving it as a sample. Empty with no loop. */
export function getTrackMix(i: number): Promise<Float32Array> {
  return new Promise((resolve) => {
    if (!nodes[i]) return resolve(new Float32Array(0))
    mixWaiter[i] = resolve
    send(i, { type: 'mix' })
    window.setTimeout(() => {
      if (mixWaiter[i] === resolve) {
        mixWaiter[i] = null
        resolve(new Float32Array(0))
      }
    }, 2000)
  })
}

interface Take {
  data: Float32Array // as recorded, the tail after the loop's end included
  len: number // the loop's length in it
}
const takeWaiter: (((d: Take) => void) | null)[] = []

/** The track's first take, from the worklet, once its tail is in. */
function getTake(i: number): Promise<Take> {
  return new Promise((resolve) => {
    takeWaiter[i] = resolve
    send(i, { type: 'take' })
    window.setTimeout(() => {
      if (takeWaiter[i] === resolve) {
        takeWaiter[i] = null
        resolve({ data: new Float32Array(0), len: 0 })
      }
    }, 2000)
  })
}

// The untrimmed first take, kept so a trim can be undone while it's the only track.
let untrimmed: { track: number; take: Take; start: number } | null = null

/**
 * Puts `data` in as track i's loop. `shift`: where the new loop's first frame was in the playing one, so the
 * sound carries on where it is (no restart from the top): a trim that cut 1 s from the front has shift 1 s.
 * If playback hasn't reached the new start yet, the track stays silent until it does.
 */
function setLoopData(i: number, data: Float32Array, shift: number) {
  const ctx = engine.ctx
  if (!ctx || !data.length) return
  const rate = ctx.sampleRate
  const at = ctx.currentTime + 0.03
  const curLen = Math.round(view.loopSec * rate)
  const p = view.origin !== null && curLen > 0 ? ((Math.round((at - view.origin) * rate) % curLen) + curLen) % curLen : 0
  const q = p - shift
  const top = q < 0 ? at - q / rate : at - (q % data.length) / rate
  const copy = data.slice()
  nodes[i]?.n.port.postMessage({ type: 'set', data: copy, top }, [copy.buffer])
  set({ origin: Math.round(top * rate) / rate, loopSec: data.length / rate, playing: true })
}

/** Free first take just closed: trim the silence in front and fit the end to the beat. */
async function trimFirst(i: number) {
  const ctx = engine.ctx
  if (!ctx) return
  const take = await getTake(i)
  if (take.len < ctx.sampleRate * 0.3 || view.tracks.some((t, k) => k !== i && t.state !== 'idle')) return
  const t = autoTrim(take.data.subarray(0, take.len), ctx.sampleRate)
  if (t.how === 'none') return set({ trimNote: null })
  untrimmed = { track: i, take, start: t.start }
  setLoopData(i, applyTrim(take.data, t, ctx.sampleRate), t.start)
  const cut = t.start / ctx.sampleRate
  const parts = [cut > 0.05 ? `cut ${cut.toFixed(2)} s of silence before the first note` : '']
  if ((t.how === 'bars' || t.how === 'beats') && t.bpm) {
    parts.push(`fitted to ${t.how === 'bars' ? `${t.beats! / 4} bar${t.beats! > 4 ? 's' : ''}` : `${t.beats} beats`} at ${Math.round(t.bpm)} BPM`)
    set({ bpm: Math.round(t.bpm) })
    metroStart = view.origin ?? metroStart
    grid = ''
  } else if (t.how === 'silence') parts.push('cut the silence at the end')
  set({ trimNote: `Auto-trim: ${parts.filter(Boolean).join(', ')}.` })
}

/** Puts the first take back as it was recorded. */
export function undoTrim() {
  if (!untrimmed) return
  if (view.tracks.some((t, k) => k !== untrimmed!.track && t.state !== 'idle')) return
  const { take, start } = untrimmed
  setLoopData(untrimmed.track, applyTrim(take.data, { start: 0, len: take.len, how: 'none' }, engine.ctx?.sampleRate ?? 48000), -start)
  untrimmed = null
  set({ trimNote: null })
}
export const canUndoTrim = () => !!untrimmed
const send = (i: number, m: Record<string, unknown>) => nodes[i]?.n.port.postMessage(m)
const roundTripMs = (i: number) => (view.tracks[i].source === 'voice' ? voiceDelayMs() : (loadLatency(deviceKey())?.offsetMs ?? defaultOffsetMs()))
const beat = () => 60 / view.bpm
const anyLoop = () => view.loopSec > 0 || view.tracks.some((t) => t.state !== 'idle')

let countTimer: number | null = null
function countDown(at: number) {
  const ctx = engine.ctx!
  if (countTimer) window.clearInterval(countTimer)
  set({ countIn: Math.ceil((at - ctx.currentTime) / beat()) })
  countTimer = window.setInterval(() => {
    const left = Math.ceil((at - ctx.currentTime) / beat())
    if (left <= 0) {
      if (countTimer) window.clearInterval(countTimer)
      countTimer = null
      set({ countIn: null })
    } else if (left !== view.countIn) set({ countIn: left })
  }, 40)
}

// ---- The click: a metronome at the tempo while ticked. With a bars loop it follows the loop's beats (silent
// during the count-in, which clicks on its own); otherwise it keeps its own time from when it was switched on.

let clickTimer: number | null = null
let nextBeat = 0
let grid = '' // the grid being clicked: changes reset the beat count
let metroStart = 0 // audio time of the free metronome's first beat
function stopClicks() {
  /* the scheduler stays; it only clicks while ticked */
}
function startClicks() {
  const ctx = engine.ctx
  if (ctx && !(view.mode === 'bars' && view.origin !== null)) metroStart = ctx.currentTime + 0.05
  grid = ''
  if (clickTimer) return
  clickTimer = window.setInterval(() => {
    const c = engine.ctx
    if (!c || c.state !== 'running' || !view.click || view.countIn !== null) return
    const b = beat()
    const locked = view.mode === 'bars' && view.origin !== null && view.loopSec > 0
    if (locked && !view.playing) return
    const origin = locked ? view.origin! : metroStart
    const key = `${origin}:${b}`
    if (key !== grid) {
      grid = key
      nextBeat = Math.max(0, Math.ceil((c.currentTime - origin) / b))
    }
    while (origin + nextBeat * b < c.currentTime + 0.12) {
      const t = origin + nextBeat * b
      if (t >= c.currentTime - 0.01) engine.click(t, nextBeat % 4 === 0, 0.35)
      nextBeat++
    }
  }, 25)
}

/** The track's big button (also Q W E R and the main pedal): record, close the loop, overdub on and off, play. */
export async function trackMain(i: number) {
  wake()
  const ns = await ensure()
  const ctx = engine.ctx
  if (!ns || !ctx) return
  set({ selected: i })
  // About to record the voice: the mic must be on (stopping never waits for it).
  const before = view.tracks[i]
  if (before.source === 'voice' && (before.state === 'idle' || before.state === 'playing') && !(await openMic())) return
  for (let k = 0; k < TRACKS; k++) send(k, { type: 'rt', ms: roundTripMs(k) })
  const s = view.tracks[i].state
  if (s === 'idle') {
    if (!anyLoop()) {
      // The first take sets the loop.
      if (view.mode === 'free') {
        master = i
        armAt[i] = 0
        set({ origin: null, playing: true, recStart: ctx.currentTime })
        send(i, { type: 'record' })
        setTrack(i, { armed: false })
        return
      }
      const b = beat()
      const at = ctx.currentTime + 0.15 + 4 * b
      for (let k = 0; k < 4; k++) engine.click(at - (4 - k) * b, k === 0, 0.5)
      const frames = Math.round(view.bars * 4 * b * ctx.sampleRate)
      const sec = frames / ctx.sampleRate
      armAt[i] = 0
      send(i, { type: 'record', at, seconds: sec })
      set({ loopSec: sec, origin: at, playing: true })
      countDown(at)
      startClicks()
      return
    }
    if (!view.loopSec || view.origin === null) return // the first take is still being recorded
    if (!view.playing) playAll()
    // Later takes: from the next top of the loop, one loop long.
    const at = nextBoundary(ctx.currentTime, view.origin, view.loopSec, 0.03)
    armAt[i] = at
    send(i, { type: 'record', at, seconds: view.loopSec })
    setTrack(i, { armed: true })
    return
  }
  if (s === 'recording') {
    if (i === master && view.mode === 'free') {
      const at = ctx.currentTime
      send(i, { type: 'close', at })
      set({ origin: Math.round(at * ctx.sampleRate) / ctx.sampleRate, recStart: null })
      if (view.autoTrim) void trimFirst(i)
    }
    return
  }
  if (s === 'playing') send(i, { type: 'overdub' })
  else if (s === 'overdubbing') send(i, { type: 'play' })
  else if (s === 'stopped') playAll()
}

/** Plays every track from the top together, after a stop. */
export function playAll() {
  wake()
  const ctx = engine.ctx
  if (!ctx || !view.loopSec) return
  const at = ctx.currentTime + 0.05
  for (let k = 0; k < TRACKS; k++) if (view.tracks[k].state === 'stopped') send(k, { type: 'play', at })
  set({ origin: Math.round(at * ctx.sampleRate) / ctx.sampleRate, playing: true })
  startClicks()
}

/** Stops every track (a free first take still recording is thrown away). */
export function stopAll() {
  // A take still being recorded is dropped; everything else stops and keeps its layers.
  for (let k = 0; k < TRACKS; k++) {
    if (view.tracks[k].state === 'recording') {
      send(k, { type: 'clear' })
      armAt[k] = 0
      view.tracks[k] = { ...view.tracks[k], armed: false }
    } else send(k, { type: 'stop' })
  }
  if (master >= 0) master = -1
  set({ playing: false, countIn: null, recStart: null })
  if (countTimer) window.clearInterval(countTimer)
  countTimer = null
  stopClicks()
  // A stop during the free first take clears it: no loop yet.
  window.setTimeout(() => {
    if (!view.tracks.some((t) => t.layers > 0)) set({ loopSec: 0, origin: null })
  }, 100)
}

/** Space and the second pedal: play everything after a stop, else stop. */
export function togglePlay() {
  if (view.playing) stopAll()
  else playAll()
}

export const undoTrack = (i: number) => send(i, { type: 'undo' })

export function clearTrack(i: number) {
  send(i, { type: 'clear' })
  armAt[i] = 0
  setTrack(i, { armed: false })
  if (i === master) master = -1
  // The last track cleared: the loop length is free again.
  window.setTimeout(() => {
    if (view.tracks.every((t) => t.state === 'idle')) {
      stopClicks()
      untrimmed = null
      set({ loopSec: 0, origin: null, playing: false, countIn: null, recStart: null, trimNote: null })
    }
  }, 100)
}

export function clearAll() {
  for (let k = 0; k < TRACKS; k++) clearTrack(k)
}

export function setTrackMix(i: number, p: { muted?: boolean; volume?: number }) {
  const t = { ...view.tracks[i], ...p }
  setTrack(i, p)
  const ctx = engine.ctx
  if (nodes[i] && ctx) nodes[i].g.gain.setTargetAtTime(t.muted ? 0 : t.volume, ctx.currentTime, 0.015)
}

/** Switches what a track records next (not while it is recording). Layers already there stay. */
export function setTrackSource(i: number, source: TrackSource) {
  const t = view.tracks[i]
  if (t.source === source || t.state === 'recording' || t.state === 'overdubbing') return
  setTrack(i, { source })
  const ctx = engine.ctx
  if (nodes[i] && ctx) {
    nodes[i].guitar.gain.setTargetAtTime(source === 'guitar' ? 1 : 0, ctx.currentTime, 0.01)
    nodes[i].voice.gain.setTargetAtTime(source === 'voice' ? 1 : 0, ctx.currentTime, 0.01)
  }
  if (source === 'voice') void openMic()
}

export const selectTrack = (i: number) => set({ selected: ((i % TRACKS) + TRACKS) % TRACKS })

export function setLoopPrefs(p: Partial<Pick<GigLoopView, 'mode' | 'bars' | 'bpm' | 'click' | 'loopPads' | 'autoTrim'>>) {
  // Length and tempo are fixed once a loop exists.
  if (anyLoop()) {
    delete p.mode
    delete p.bars
    delete p.bpm
  }
  set(p)
  if (p.click || p.bpm !== undefined) {
    if (p.click) void engine.ensureContext(false)
    startClicks()
  }
  if (p.loopPads !== undefined && padsIn && engine.ctx) padsIn.gain.setTargetAtTime(p.loopPads ? 1 : 0, engine.ctx.currentTime, 0.01)
}

const meterBuf = new Float32Array(1024)
/** Peak level (0–1) each track is playing right now, for its meter. */
export function trackPeaks(): number[] {
  return Array.from({ length: TRACKS }, (_, i) => {
    const a = nodes[i]?.a
    if (!a) return 0
    a.getFloatTimeDomainData(meterBuf)
    let m = 0
    for (let k = 0; k < meterBuf.length; k++) m = Math.max(m, Math.abs(meterBuf[k]))
    return m
  })
}

/** What each track plays before its fader (null before the looper starts), for the auto-mix to listen to. */
export const trackSources = (): (AudioNode | null)[] => Array.from({ length: TRACKS }, (_, i) => nodes[i]?.n ?? null)

/** Start the worklets early (when the tab opens), so the first press records at once. */
export const warmUp = () => void ensure()
