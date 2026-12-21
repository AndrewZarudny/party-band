// Voice takes: sing for as long as you like over the loops (or with nothing playing). A take is kept as a 24-bit
// WAV beside the saved loops (samples.ts, id "sample:voice-…"), so it follows the account and its backups, and can
// go on a pad. It remembers its place in the loop: played back over the same loop it starts where it was sung,
// with the round-trip delay taken out.
import { useSyncExternalStore } from 'react'
import { engine } from '../audio/engine'
import { gigBus, wake } from './bus'
import { deleteSample, sampleAudio, saveSample, voiceName } from './samples'
import { encodeWav24, nextBoundary } from './timing'
import { gigLoop, onGigLoop, playAll } from './tracks'
import { mic, onMic, openMic, voiceDelayMs, voiceInput } from './voiceMic'
import { finishTake, joinBlocks, leadFrames, loopOffset } from './voiceMath'

/** A 10-minute mono take is 86 MB: under the account's 100 MB a file. */
export const MAX_TAKE_SEC = 600

const PROCESSOR = `
class VoiceTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = false;
    this.buf = new Float32Array(4096);
    this.fill = 0;
    this.at = 0;
    this.port.onmessage = (e) => {
      if (e.data.on) { this.fill = 0; this.on = true; return; }
      this.on = false;
      this.flush();
      this.port.postMessage({ done: true });
    };
  }
  flush() {
    if (!this.fill) return;
    const data = this.buf.slice(0, this.fill);
    this.port.postMessage({ at: this.at, data }, [data.buffer]);
    this.fill = 0;
  }
  process(inputs) {
    if (!this.on) return true;
    const x = inputs[0] && inputs[0][0];
    if (!this.fill) this.at = currentTime;
    if (x) this.buf.set(x, this.fill);
    else this.buf.fill(0, this.fill, this.fill + 128);
    this.fill += 128;
    if (this.fill >= this.buf.length) this.flush();
    return true;
  }
}
registerProcessor('gig-voice-tap', VoiceTap);
`

export interface VoiceView {
  recording: boolean
  saving: boolean
  sec: number
  /** Takes sounding, or waiting for their place in the loop. */
  playing: Record<string, 'waiting' | 'playing'>
  volume: number // 0–1.5
  error: string | null
  /** A take that couldn't be stored, to download instead. */
  rescue: { url: string; name: string } | null
}

function loadVolume() {
  try {
    const v = localStorage.getItem('gig-voice-vol')
    return v !== null && Number.isFinite(Number(v)) ? Math.max(0, Math.min(1.5, Number(v))) : 1
  } catch {
    return 1
  }
}

let view: VoiceView = { recording: false, saving: false, sec: 0, playing: {}, volume: loadVolume(), error: null, rescue: null }
const ls = new Set<() => void>()
const set = (p: Partial<VoiceView>) => {
  view = { ...view, ...p }
  ls.forEach((l) => l())
}
export const useVoice = () =>
  useSyncExternalStore(
    (f) => {
      ls.add(f)
      return () => {
        ls.delete(f)
      }
    },
    () => view,
  )

/** Where a take sits: `offset` seconds into a loop `loopSec` long. This session's takes only (loops aren't kept). */
const places = new Map<string, { offset: number; loopSec: number }>()
/** The take was sung over the loop that is there now, so it plays in time with it. */
export function fitsLoop(id: string): boolean {
  const p = places.get(id)
  const now = gigLoop().loopSec
  return !!p && now > 0 && Math.abs(p.loopSec - now) < 1e-3
}

let tap: Promise<AudioWorkletNode> | null = null
let flushed: (() => void) | null = null
let blocks: Float32Array[] = []
let frames = 0
let startedAt: number | null = null
/** The loop's top when the take started, and whether the take started it (then it is cut to begin there). */
let over: { origin: number | null; loopSec: number; fromTop: boolean } = { origin: null, loopSec: 0, fromTop: false }

function makeTap(ctx: AudioContext): Promise<AudioWorkletNode> {
  tap ??= (async () => {
    const url = URL.createObjectURL(new Blob([PROCESSOR], { type: 'application/javascript' }))
    await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
    const n = new AudioWorkletNode(ctx, 'gig-voice-tap', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
    n.port.onmessage = (e: MessageEvent<{ at?: number; data?: Float32Array; done?: boolean }>) => {
      if (e.data.done) {
        flushed?.()
        flushed = null
        return
      }
      if (!e.data.data) return
      startedAt ??= e.data.at ?? 0
      blocks.push(e.data.data)
      frames += e.data.data.length
      const sec = frames / ctx.sampleRate
      if (view.recording && Math.floor(sec * 10) !== Math.floor(view.sec * 10)) set({ sec })
      if (view.recording && sec >= MAX_TAKE_SEC) void stopTake()
    }
    voiceInput(ctx).connect(n)
    return n
  })().catch((err: unknown) => {
    tap = null
    throw err
  })
  return tap
}

let starting = false

/** Starts a take now. Loops that are stopped start from the top with it; running ones carry on. */
export async function startTake() {
  if (view.recording || view.saving || starting) return
  starting = true
  set({ error: null })
  try {
    wake()
    const { ctx } = await gigBus()
    const n = await makeTap(ctx)
    if (!(await openMic())) return // the mic's own error shows
    blocks = []
    frames = 0
    startedAt = null
    n.port.postMessage({ on: true })
    const fromTop = gigLoop().loopSec > 0 && !gigLoop().playing
    if (fromTop) playAll()
    const lp = gigLoop()
    over = { origin: lp.origin, loopSec: lp.loopSec, fromTop }
    set({ recording: true, sec: 0 })
  } catch (err) {
    set({ error: `The take couldn't start: ${err instanceof Error ? err.message : String(err)}` })
  } finally {
    starting = false
  }
}

/** Ends the take and keeps it. */
export async function stopTake() {
  if (!view.recording || !tap) return
  set({ recording: false, saving: true })
  const n = await tap
  await new Promise<void>((done) => {
    flushed = done
    n.port.postMessage({ on: false })
    // Audio stopped by the system never answers: keep what has arrived.
    window.setTimeout(done, 1000)
  })
  const rate = n.context.sampleRate
  const lag = voiceDelayMs() / 1000
  const began = startedAt ?? 0
  const skip = over.fromTop && over.origin !== null ? leadFrames(began, over.origin + lag, rate) : 0
  const data = joinBlocks(blocks, skip)
  blocks = []
  const peak = finishTake(data, rate)
  if (data.length < rate * 0.2) return set({ saving: false, error: 'That take was too short to keep.' })
  if (peak < 0.001) return set({ saving: false, error: 'The take was silent, so it was not kept. Check the mic meter moves when you sing, or pick another mic.' })
  const name = voiceName()
  try {
    const s = await saveSample([data], rate, name, 'voice')
    // Loops stopped or restarted while singing: the take no longer has one place in the loop.
    const lp = gigLoop()
    const offset = loopOffset(began + skip / rate - lag, over.origin, over.loopSec)
    if (offset !== null && lp.origin === over.origin) places.set(s.id, { offset, loopSec: over.loopSec })
    set({ saving: false })
  } catch {
    if (view.rescue) URL.revokeObjectURL(view.rescue.url)
    const url = URL.createObjectURL(new Blob([encodeWav24([data], rate)], { type: 'audio/wav' }))
    set({ saving: false, error: "The take couldn't be stored in this browser. Download it now, before closing the page:", rescue: { url, name: fileName(name) } })
  }
}

export const toggleTake = () => (view.recording ? stopTake() : startTake())

// ---- Playing takes ---------------------------------------------------------------------------------------

interface Playing {
  src: AudioBufferSourceNode
  g: GainNode
  timer: number
  /** The loop top it is locked to; null when it plays on its own. */
  origin: number | null
}
const live = new Map<string, Playing>()
let out: GainNode | null = null

function mark(id: string, st: 'waiting' | 'playing' | null) {
  const playing = { ...view.playing }
  if (st) playing[id] = st
  else delete playing[id]
  set({ playing })
}

/** Plays a take over the loop it was sung to (starting stopped loops), or on its own. Several can play at once. */
export async function playTake(id: string) {
  if (view.playing[id]) return stopTakePlayback(id)
  wake()
  mark(id, 'waiting')
  const b = await gigBus()
  const a = await sampleAudio(id).catch(() => null)
  if (!view.playing[id]) return // stopped while loading
  if (!a) {
    mark(id, null)
    return set({ error: "That take couldn't be read." })
  }
  const ctx = b.ctx
  if (!out) {
    out = ctx.createGain()
    out.gain.value = view.volume
    out.connect(b.mix) // with the loops and pads: through the limiter, and into the set recording
  }
  const buf = ctx.createBuffer(a.data.length, a.data[0].length, a.rate)
  a.data.forEach((c, k) => buf.copyToChannel(new Float32Array(c), k))
  const src = ctx.createBufferSource()
  src.buffer = buf
  const g = ctx.createGain()
  src.connect(g).connect(out)
  let at = ctx.currentTime + 0.03
  let origin: number | null = null
  const place = places.get(id)
  if (place && fitsLoop(id)) {
    if (!gigLoop().playing) playAll()
    origin = gigLoop().origin
    if (origin !== null) at = nextBoundary(ctx.currentTime, origin + place.offset, gigLoop().loopSec, 0.03)
  }
  const timer = window.setTimeout(() => live.has(id) && mark(id, 'playing'), Math.max(0, (at - ctx.currentTime) * 1000))
  live.set(id, { src, g, timer, origin })
  src.onended = () => {
    if (live.get(id)?.src !== src) return
    live.delete(id)
    mark(id, null)
  }
  src.start(at)
}

export function stopTakePlayback(id: string) {
  const p = live.get(id)
  live.delete(id)
  if (p) {
    window.clearTimeout(p.timer)
    const t = engine.ctx?.currentTime ?? 0
    p.g.gain.setTargetAtTime(0, t, 0.01)
    p.src.stop(t + 0.08)
  }
  if (view.playing[id]) mark(id, null)
}

export const stopTakes = () => Object.keys(view.playing).forEach(stopTakePlayback)

// A take locked to the loop stops with it.
onGigLoop(() => {
  const lp = gigLoop()
  for (const [id, p] of live) if (p.origin !== null && (!lp.playing || lp.origin !== p.origin)) stopTakePlayback(id)
})
// The mic went away mid-take: keep what was sung.
onMic(() => {
  if (view.recording && !mic().on) void stopTake()
})

export function setVoiceVolume(v: number) {
  set({ volume: v })
  if (out) out.gain.setTargetAtTime(v, out.context.currentTime, 0.02)
  try {
    localStorage.setItem('gig-voice-vol', String(v))
  } catch {
    /* storage unavailable */
  }
}

export async function deleteTake(id: string) {
  stopTakePlayback(id)
  places.delete(id)
  await deleteSample(id)
}

const fileName = (name: string) => `${name.replace(/[/\\:*?"<>|]+/g, '.')}.wav`

/** Saves a take to the Downloads folder as a 24-bit WAV. */
export async function downloadTake(id: string) {
  const a = await sampleAudio(id).catch(() => null)
  if (!a) return set({ error: "That take couldn't be read." })
  const url = URL.createObjectURL(new Blob([encodeWav24(a.data, a.rate)], { type: 'audio/wav' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName(a.name)
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
}

if (typeof window !== 'undefined')
  window.addEventListener('beforeunload', (ev) => {
    if (!view.recording && !view.saving) return
    ev.preventDefault()
    ev.returnValue = ''
  })
