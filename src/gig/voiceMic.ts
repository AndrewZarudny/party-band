// The Gig tab's voice microphone: its own input beside the guitar's, so you can sing into the Mac's mic (or the
// Scarlett's input 1) while the guitar stays plugged in. Captured clean at the audio rate: the browser's call
// processing (echo cancelling, noise suppression, automatic gain) is off, since it dulls and pumps a singing
// voice. What it gives, `voiceInput`, feeds the looper's voice tracks and the voice takes, never the speakers.
import { useSyncExternalStore } from 'react'
import { engine } from '../audio/engine'
import type { DeviceInfo } from '../audio/engine'
import { defaultOffsetMs, deviceKey, loadLatency } from '../lessons/calibration'
import { wake } from './bus'

interface Prefs {
  deviceId: string // '' = the system's default mic
  /** Which input of a two-input interface: 0 (input 1) or 1. */
  channel: 0 | 1
  gainDb: number // 0–30
  lowCut: boolean
  /** Hand-set round trip per mic (by label), ms. */
  timing: Record<string, number>
}

export interface MicView extends Prefs {
  on: boolean
  opening: boolean
  label: string
  channels: number
  inputs: DeviceInfo[]
  error: string | null
}

const KEY = 'gig-voice'
const clampGain = (v: number) => Math.max(0, Math.min(30, v))

function loadPrefs(): Prefs {
  let o: Partial<Prefs> = {}
  try {
    o = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs> | null) ?? {}
  } catch {
    /* storage unavailable */
  }
  return {
    deviceId: typeof o.deviceId === 'string' ? o.deviceId : '',
    channel: o.channel === 1 ? 1 : 0,
    gainDb: Number.isFinite(o.gainDb) ? clampGain(o.gainDb!) : 0,
    lowCut: o.lowCut !== false,
    timing: o.timing && typeof o.timing === 'object' ? o.timing : {},
  }
}

let view: MicView = { ...loadPrefs(), on: false, opening: false, label: '', channels: 1, inputs: [], error: null }
const ls = new Set<() => void>()
const set = (p: Partial<MicView>) => {
  view = { ...view, ...p }
  ls.forEach((l) => l())
}
const subscribe = (f: () => void) => {
  ls.add(f)
  return () => {
    ls.delete(f)
  }
}
export const mic = () => view
export const onMic = subscribe
export const useMic = () => useSyncExternalStore(subscribe, () => view)

interface Graph {
  ctx: AudioContext
  left: GainNode
  right: GainNode
  gain: GainNode
  cut: BiquadFilterNode
  meter: AnalyserNode
}
let graph: Graph | null = null
let stream: MediaStream | null = null
let source: MediaStreamAudioSourceNode | null = null
let split: ChannelSplitterNode | null = null

function build(ctx: AudioContext): Graph {
  if (graph) return graph
  const left = ctx.createGain()
  const right = ctx.createGain()
  const gain = ctx.createGain()
  // Low cut: rumble, handling noise and breath thumps under the voice. Web Audio reads this Q in dB: −3.01 is flat.
  const cut = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 80, Q: -3.01 })
  const meter = new AnalyserNode(ctx, { fftSize: 2048 })
  left.connect(gain)
  right.connect(gain)
  gain.connect(cut).connect(meter)
  graph = { ctx, left, right, gain, cut, meter }
  apply()
  return graph
}

function apply() {
  if (!graph) return
  const t = graph.ctx.currentTime
  const second = view.channel === 1 && view.channels > 1
  graph.left.gain.setTargetAtTime(second ? 0 : 1, t, 0.01)
  graph.right.gain.setTargetAtTime(second ? 1 : 0, t, 0.01)
  graph.gain.gain.setTargetAtTime(Math.pow(10, view.gainDb / 20), t, 0.02)
  graph.cut.frequency.setTargetAtTime(view.lowCut ? 80 : 10, t, 0.02)
}

/** The voice after gain and low cut; there from the start (silent while the mic is off), so it can be wired once. */
export const voiceInput = (ctx: AudioContext): AudioNode => build(ctx).cut

function release() {
  source?.disconnect()
  split?.disconnect()
  stream?.getTracks().forEach((t) => t.stop())
  source = null
  split = null
  stream = null
}

const reason = (err: unknown) => {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError') return 'The microphone is blocked. Allow it for this page in Chrome (the icon left of the address), and in macOS under System Settings, Privacy & Security, Microphone.'
  if (name === 'NotFoundError') return 'No microphone found. Plug one in, or pick another.'
  if (name === 'NotReadableError') return 'The microphone is busy in another app. Close that app and try again.'
  return `The microphone couldn't start: ${err instanceof Error ? err.message : String(err)}`
}

let opening: Promise<boolean> | null = null
/** Bumped by every close, so a mic that finishes opening after it was switched off is let go. */
let turn = 0

/** Switches the mic on (asking for permission the first time). False when it couldn't; `error` says why. */
export function openMic(): Promise<boolean> {
  if (view.on) return Promise.resolve(true)
  wake()
  opening ??= (async () => {
    const mine = turn
    set({ opening: true, error: null })
    try {
      const ctx = await engine.ensureContext(false)
      const g = build(ctx)
      const ask = (deviceId: string) =>
        navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: deviceId ? { exact: deviceId } : undefined,
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            sampleRate: { ideal: ctx.sampleRate },
            channelCount: { ideal: 2 },
          },
        })
      const got = await ask(view.deviceId).catch((err: unknown) => {
        // The saved mic is unplugged: use the default one.
        if (view.deviceId && err instanceof DOMException && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) return ask('')
        throw err
      })
      if (mine !== turn) {
        got.getTracks().forEach((t) => t.stop())
        return false
      }
      stream = got
      const track = got.getAudioTracks()[0]
      source = ctx.createMediaStreamSource(got)
      const channels = track.getSettings().channelCount ?? 1
      split = ctx.createChannelSplitter(2)
      source.connect(split)
      split.connect(g.left, 0)
      split.connect(g.right, channels > 1 ? 1 : 0)
      track.addEventListener('ended', () => {
        if (stream !== got) return
        release()
        set({ on: false, error: 'The microphone was unplugged or taken away. Turn it on again when it is back.' })
      })
      set({ on: true, label: track.label, channels, inputs: (await engine.listDevices()).inputs })
      apply()
      return view.on
    } catch (err) {
      release()
      set({ on: false, error: reason(err) })
      return false
    } finally {
      opening = null
      set({ opening: false })
    }
  })()
  return opening
}

export function closeMic() {
  turn++
  release()
  if (view.on) set({ on: false })
}

export function setMicPrefs(p: Partial<Pick<Prefs, 'channel' | 'gainDb' | 'lowCut'>>) {
  set(p)
  save()
  apply()
}

function save() {
  const { deviceId, channel, gainDb, lowCut, timing } = view
  try {
    localStorage.setItem(KEY, JSON.stringify({ deviceId, channel, gainDb, lowCut, timing }))
  } catch {
    /* storage unavailable */
  }
}

/** Picks another mic; if one is on, the new one takes over. */
export async function setMicDevice(deviceId: string) {
  const was = view.on
  closeMic()
  await opening
  set({ deviceId })
  save()
  if (was) await openMic()
}

/** The delay from the speakers to the mic's sound arriving, by itself: Tap In's if it's the guitar's interface. */
export function autoVoiceDelayMs(): number {
  const measured = view.label && view.label === engine.info.label ? loadLatency(deviceKey())?.offsetMs : undefined
  return Math.round(measured ?? defaultOffsetMs())
}

/** The delay in use: set by hand for this mic, or the automatic one. */
export const voiceDelayMs = () => view.timing[view.label] ?? autoVoiceDelayMs()

/** Sets this mic's delay by hand (null: automatic again). */
export function setVoiceDelay(ms: number | null) {
  const timing = { ...view.timing }
  if (ms === null) delete timing[view.label]
  else timing[view.label] = Math.max(0, Math.min(500, Math.round(ms)))
  set({ timing })
  save()
}

const buf = new Float32Array(2048)
/** The voice's peak level right now (above 1: over full scale). */
export function micPeak(): number {
  if (!graph || !view.on) return 0
  graph.meter.getFloatTimeDomainData(buf)
  let m = 0
  for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i]))
  return m
}
