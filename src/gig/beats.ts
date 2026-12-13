// The Gig tab's drum beats: renders a beat (beatPatterns.ts) to one seamless stereo loop at the looper's tempo, and
// plays it in time with the looper.
//
// Sound: the band's recorded kit (Karoryfer Unruly Drums, CC0: 4 velocity layers, 2 round robins a piece), plus
// shaker, tambourine, sleigh bells, clap, 808 sub, zaps, blips and air made in code. Rendered once per beat and
// length in an OfflineAudioContext at the live context's rate (32-bit float), with small human timing and
// velocity moves, a room, the beat's colour (warm, lo-fi, sci-fi), and the tail folded back onto the start so
// the loop has no seam. Levelled to about −18 LUFS (unweighted), peaks under −1 dBFS.
//
// Timing: with a loop in the looper the beat is locked to it, sample for sample. It plays a whole number of bars
// in the loop's length (the tempo nudged to fit a free loop), starts on the next bar, and comes in on the loop's
// top after a count-in. Stop all stops it; Play all brings it back. With no loop it keeps its own time at the
// looper's BPM.
import { useSyncExternalStore } from 'react'
import { loadManifest } from '../audio/sampler/bank'
import { gigBus, wake } from './bus'
import { gigLoop, onGigLoop } from './tracks'
import { nextBoundary } from './timing'
import { BEATS, SAMPLED, beatById, beatHits, fitBars } from './beatPatterns'
import type { BeatDef, BeatVoice } from './beatPatterns'
import { gatedLoudness } from './automix'

// ---- The recorded kit, every layer and round robin, per sample rate -----------------------------------------

interface KitLayer {
  vel: number
  bufs: AudioBuffer[]
}
const kit = new Map<string, Promise<KitLayer[] | null>>()

function kitPiece(ctx: BaseAudioContext, piece: string): Promise<KitLayer[] | null> {
  const key = `${ctx.sampleRate}:${piece}`
  let p = kit.get(key)
  if (!p) {
    p = (async () => {
      const m = await loadManifest()
      const layers = (m.instruments.drums?.pieces as Record<string, { layers: { vel: number; files: string[] }[] }> | undefined)?.[piece]?.layers
      if (!layers?.length) return null
      const out: KitLayer[] = []
      for (const l of [...layers].sort((a, b) => a.vel - b.vel)) {
        const bufs = await Promise.all(
          l.files.map(async (f) => {
            const r = await fetch(`${import.meta.env.BASE_URL}samples/band/${f}`)
            if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`)
            return ctx.decodeAudioData(await r.arrayBuffer())
          }),
        )
        out.push({ vel: l.vel, bufs })
      }
      return out
    })().catch(() => null)
    p.then((v) => v || kit.delete(key))
    kit.set(key, p)
  }
  return p
}

// ---- Rendering -------------------------------------------------------------------------------------------

/** A small seeded random source, so a beat sounds the same every time it's rendered. */
function rng(seed: string) {
  let a = 0
  for (const c of seed) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const LEVEL: Record<BeatVoice, number> = {
  kick: 1, snare: 0.8, rim: 0.55, hat: 0.38, ohat: 0.38, ride: 0.42, crash: 0.45, tomH: 0.6, tomL: 0.65,
  shaker: 0.32, tamb: 0.3, sleigh: 0.34, clap: 0.6, sub: 0.95, zap: 0.32, blip: 0.24, air: 0.3,
}
const PAN: Partial<Record<BeatVoice, number>> = {
  hat: 0.25, ohat: 0.25, ride: -0.3, crash: -0.2, tomH: -0.25, tomL: 0.2, shaker: 0.35, tamb: -0.35, sleigh: 0.3, rim: -0.1,
}

const TAIL_SEC = 3
const TARGET_LUFS = -18
const PEAK = Math.pow(10, -1 / 20)
const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
const BLIP_NOTES = [81, 84, 88, 76, 79, 86, 83]

/** A stereo room: decorrelated noise, darkening as it decays. */
function roomIr(c: BaseAudioContext, sec: number, rand: () => number): AudioBuffer {
  const len = Math.round(sec * c.sampleRate)
  const b = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < len; i++) {
      const t = i / c.sampleRate
      lp += (0.6 * Math.exp(-t * 3) + 0.08) * (rand() * 2 - 1 - lp)
      d[i] = lp * Math.exp((-6.9 * t) / sec) * Math.min(1, t / 0.004)
    }
  }
  return b
}

function softClip(c: BaseAudioContext, drive: number): WaveShaperNode {
  const n = 2048
  const curve = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1
    curve[i] = Math.tanh(drive * x) / Math.tanh(drive)
  }
  const w = c.createWaveShaper()
  w.curve = curve
  w.oversample = '2x'
  return w
}

/**
 * Renders `bars` looper bars of the beat filling exactly `totalSec`, as a loop: what rings past the end is folded
 * onto the start. Uses the live context (`ctx`) to decode the kit; the result is at its rate.
 */
export async function renderBeat(ctx: BaseAudioContext, def: BeatDef, bars: number, totalSec: number): Promise<AudioBuffer> {
  const rate = ctx.sampleRate
  const frames = Math.max(1, Math.round(totalSec * rate))
  const hits = beatHits(def, bars)
  const voices = [...new Set(hits.map((h) => h.voice))]
  const pieces = new Map<BeatVoice, KitLayer[] | null>()
  await Promise.all(voices.filter((v) => SAMPLED[v]).map(async (v) => pieces.set(v, await kitPiece(ctx, SAMPLED[v]!))))

  const c = new OfflineAudioContext(2, frames + Math.round(TAIL_SEC * rate), rate)
  const rand = rng(def.id)
  const stepSec = totalSec / (bars * def.grid)

  // The chain: voices → bus → colour → out, and out → room → master.
  const master = c.createGain()
  master.connect(c.destination)
  const bus = c.createGain()
  let colourOut: AudioNode
  const hp = new BiquadFilterNode(c, { type: 'highpass', frequency: def.tone === 'lofi' ? 70 : 30, Q: 0 })
  bus.connect(hp)
  if (def.tone === 'warm') {
    const lp = new BiquadFilterNode(c, { type: 'lowpass', frequency: 11000, Q: -3.01 })
    const low = new BiquadFilterNode(c, { type: 'lowshelf', frequency: 120, gain: 1.5 })
    colourOut = hp.connect(lp).connect(low)
  } else if (def.tone === 'lofi') {
    const lp = new BiquadFilterNode(c, { type: 'lowpass', frequency: 4200, Q: -3.01 })
    colourOut = hp.connect(softClip(c, 1.8)).connect(lp)
  } else colourOut = hp
  colourOut.connect(master)
  if (def.room > 0) {
    const conv = c.createConvolver()
    conv.normalize = true
    conv.buffer = roomIr(c, 0.4 + def.room * 2.2, rand)
    const wet = c.createGain()
    wet.gain.value = def.room * 0.55
    colourOut.connect(conv).connect(wet).connect(master)
  }
  // Sci-fi blips echo (ping-pong, a dotted eighth) before the bus.
  const blipBus = c.createGain()
  if (def.tone === 'scifi') {
    const dl = c.createDelay(2)
    const dr = c.createDelay(2)
    dl.delayTime.value = dr.delayTime.value = 3 * stepSec
    const fb = c.createGain()
    fb.gain.value = 0.38
    const damp = new BiquadFilterNode(c, { type: 'lowpass', frequency: 3500, Q: -3.01 })
    const merge = c.createChannelMerger(2)
    blipBus.connect(dl)
    dl.connect(dr)
    dl.connect(merge, 0, 0)
    dr.connect(merge, 0, 1)
    dr.connect(damp).connect(fb).connect(dl)
    const send = c.createGain()
    send.gain.value = 0.6
    merge.connect(send).connect(bus)
  }
  blipBus.connect(bus)

  const pans = new Map<BeatVoice, AudioNode>()
  const into = (v: BeatVoice): AudioNode => {
    if (v === 'blip') return blipBus
    let p = pans.get(v)
    if (!p) {
      p = new StereoPannerNode(c, { pan: PAN[v] ?? 0 })
      p.connect(bus)
      pans.set(v, p)
    }
    return p
  }

  const noiseBuf = c.createBuffer(1, rate, rate)
  {
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1
  }
  const noise = (t: number, dur: number) => {
    const s = c.createBufferSource()
    s.buffer = noiseBuf
    s.loop = true
    s.start(t, rand() * 0.9)
    s.stop(t + dur)
    return s
  }
  const env = (t: number, a: number, attack: number, tau: number, dur: number) => {
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(a, t + attack)
    g.gain.setTargetAtTime(0, t + attack, tau)
    g.gain.setValueAtTime(0, t + dur)
    return g
  }
  const sonar = def.tone === 'scifi' && def.bpm < 90

  const SYNTH: Partial<Record<BeatVoice, (t: number, a: number, out: AudioNode, step: number) => void>> = {
    shaker: (t, a, out) => {
      const bp = new BiquadFilterNode(c, { type: 'bandpass', frequency: 7000 + rand() * 1500, Q: 1.1 })
      noise(t, 0.15).connect(bp).connect(env(t, a, 0.012, 0.025, 0.15)).connect(out)
    },
    tamb: (t, a, out) => {
      const hpf = new BiquadFilterNode(c, { type: 'highpass', frequency: 6000, Q: 0 })
      hpf.connect(out)
      noise(t, 0.35).connect(env(t, a, 0.002, 0.06, 0.35)).connect(hpf)
      for (const f of [5400, 7900, 10300]) {
        const o = new OscillatorNode(c, { type: 'square', frequency: f * (0.98 + rand() * 0.04) })
        o.connect(env(t, a * 0.08, 0.001, 0.05, 0.3)).connect(hpf)
        o.start(t)
        o.stop(t + 0.3)
      }
    },
    sleigh: (t, a, out) => {
      const hpf = new BiquadFilterNode(c, { type: 'highpass', frequency: 2500, Q: 0 })
      const p = new StereoPannerNode(c, { pan: (rand() - 0.5) * 0.8 })
      hpf.connect(p).connect(out)
      noise(t, 0.2).connect(env(t, a * 0.5, 0.002, 0.025, 0.2)).connect(hpf)
      for (let k = 0; k < 7; k++) {
        const at = t + rand() * 0.025
        const f = 2600 + rand() * 5000
        const o = new OscillatorNode(c, { type: 'sine', frequency: f })
        const m = new OscillatorNode(c, { type: 'sine', frequency: f * 1.41 })
        const mg = c.createGain()
        mg.gain.value = f * 0.3
        m.connect(mg).connect(o.frequency)
        o.connect(env(at, a * 0.13, 0.001, 0.05 + rand() * 0.07, 0.5)).connect(hpf)
        o.start(at)
        m.start(at)
        o.stop(at + 0.5)
        m.stop(at + 0.5)
      }
    },
    clap: (t, a, out) => {
      const bp = new BiquadFilterNode(c, { type: 'bandpass', frequency: 1300, Q: 1.4 })
      const g = c.createGain()
      g.gain.setValueAtTime(0, t)
      for (let k = 0; k < 3; k++) {
        g.gain.setValueAtTime(a, t + k * 0.011)
        g.gain.setTargetAtTime(0, t + k * 0.011 + 0.001, 0.003)
      }
      g.gain.setValueAtTime(a * 0.8, t + 0.033)
      g.gain.setTargetAtTime(0, t + 0.034, 0.045)
      noise(t, 0.4).connect(bp).connect(g).connect(out)
    },
    sub: (t, a, out) => {
      const o = new OscillatorNode(c, { type: 'sine', frequency: 160 })
      o.frequency.setValueAtTime(160, t)
      o.frequency.exponentialRampToValueAtTime(46, t + 0.09)
      o.connect(env(t, a, 0.002, sonar ? 0.45 : 0.22, 2)).connect(out)
      o.start(t)
      o.stop(t + 2)
      const click = new BiquadFilterNode(c, { type: 'highpass', frequency: 2000, Q: 0 })
      noise(t, 0.03).connect(click).connect(env(t, a * 0.25, 0.0005, 0.004, 0.03)).connect(out)
    },
    zap: (t, a, out) => {
      const o = new OscillatorNode(c, { type: 'sawtooth', frequency: 2200 })
      o.frequency.setValueAtTime(2200, t)
      o.frequency.exponentialRampToValueAtTime(140, t + 0.14)
      const lp = new BiquadFilterNode(c, { type: 'lowpass', frequency: 3500, Q: 4 })
      o.connect(lp).connect(env(t, a, 0.001, 0.05, 0.3)).connect(out)
      o.start(t)
      o.stop(t + 0.3)
    },
    blip: (t, a, out, step) => {
      const f = midiHz(BLIP_NOTES[(step * 5) % BLIP_NOTES.length] - (sonar ? 12 : 0))
      const o = new OscillatorNode(c, { type: 'sine', frequency: f })
      const m = new OscillatorNode(c, { type: 'sine', frequency: f * 2 })
      const mg = c.createGain()
      mg.gain.setValueAtTime(f * 1.5, t)
      mg.gain.setTargetAtTime(0, t, 0.03)
      m.connect(mg).connect(o.frequency)
      const dur = sonar ? 2.5 : 0.6
      o.connect(env(t, a, 0.002, sonar ? 0.5 : 0.08, dur)).connect(out)
      o.start(t)
      m.start(t)
      o.stop(t + dur)
      m.stop(t + dur)
    },
    air: (t, a, out) => {
      const bp = new BiquadFilterNode(c, { type: 'bandpass', frequency: 400, Q: 2 })
      bp.frequency.setValueAtTime(400, t)
      bp.frequency.exponentialRampToValueAtTime(3000, t + 1.4)
      const g = c.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(a, t + 0.7)
      g.gain.linearRampToValueAtTime(0, t + 1.8)
      noise(t, 1.9).connect(bp).connect(g).connect(out)
    },
  }

  let openHat: GainNode | null = null
  for (const h of hits) {
    let t = h.step * stepSec
    if (def.swing && def.grid === 16 && h.step % 2 === 1) t += def.swing * stepSec
    if (h.step % def.grid !== 0) t += (rand() - 0.5) * (def.tone === 'lofi' ? 0.012 : 0.007)
    t = Math.max(0, t)
    const vel = Math.max(1, Math.min(127, h.vel * (0.94 + rand() * 0.12)))
    const a = Math.pow(vel / 127, 1.6) * LEVEL[h.voice]
    const out = into(h.voice)
    // A closed hat (or another open one) chokes the open hat.
    if ((h.voice === 'hat' || h.voice === 'ohat') && openHat) {
      openHat.gain.setTargetAtTime(0, t, 0.012)
      openHat = null
    }
    const layers = pieces.get(h.voice)
    if (layers) {
      const l = layers.find((x) => h.vel <= x.vel) ?? layers[layers.length - 1]
      const s = c.createBufferSource()
      s.buffer = l.bufs[Math.floor(rand() * l.bufs.length)]
      const g = c.createGain()
      g.gain.value = a
      s.connect(g).connect(out)
      s.start(t)
      if (h.voice === 'ohat') openHat = g
    } else SYNTH[h.voice]?.(t, a, out, h.step)
  }

  // Lo-fi: a little vinyl crackle and hiss under it all.
  if (def.tone === 'lofi') {
    const len = c.length
    const b = c.createBuffer(1, len, rate)
    const d = b.getChannelData(0)
    let lp = 0
    for (let i = 0; i < len; i++) {
      lp += 0.2 * (rand() * 2 - 1 - lp)
      d[i] = lp * 0.004 + (rand() < 3 / rate ? (rand() - 0.5) * 0.25 : 0)
    }
    const s = c.createBufferSource()
    s.buffer = b
    s.connect(master)
    s.start(0)
  }

  const rendered = await c.startRendering()
  // Fold the tail onto the start: the loop rings across its seam.
  const out = new AudioBuffer({ numberOfChannels: 2, length: frames, sampleRate: rate })
  for (let ch = 0; ch < 2; ch++) {
    const src = rendered.getChannelData(ch)
    const dst = out.getChannelData(ch)
    for (let i = 0; i < src.length; i++) dst[i % frames] += src[i]
  }
  level(out)
  return out
}

/**
 * Brings the beat to about TARGET_LUFS (400 ms blocks, unweighted). Drums are peaky, so up to LIMIT_DB of the
 * loudest hits are taken down by a look-ahead limiter (1.5 ms attack, 80 ms release, both channels together)
 * rather than the whole beat being left quiet; peaks end under −1 dBFS.
 */
const LIMIT_DB = 4
function level(b: AudioBuffer) {
  const ch = [b.getChannelData(0), b.getChannelData(1)]
  const n = b.length
  const block = Math.round(0.4 * b.sampleRate)
  const blocks: number[] = []
  let peak = 0
  for (let s = 0; s < n; s += block) {
    const e = Math.min(n, s + block)
    let ms = 0
    for (const d of ch) {
      let sum = 0
      for (let i = s; i < e; i++) {
        sum += d[i] * d[i]
        peak = Math.max(peak, Math.abs(d[i]))
      }
      ms += sum / Math.max(1, e - s)
    }
    blocks.push(ms)
  }
  const lufs = gatedLoudness(blocks)
  if (!Number.isFinite(lufs) || peak === 0) return
  const k = Math.min(Math.pow(10, (TARGET_LUFS - lufs) / 20), (PEAK / peak) * Math.pow(10, LIMIT_DB / 20))
  // The gain each sample needs, then a linear ramp down ahead of every peak and a smooth recovery after it.
  const g = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = Math.max(Math.abs(ch[0][i]), Math.abs(ch[1][i])) * k
    g[i] = x > PEAK ? PEAK / x : 1
  }
  const att = Math.max(1, Math.round(0.0015 * b.sampleRate))
  for (let i = n - 2; i >= 0; i--) g[i] = Math.min(g[i], g[i + 1] + 1 / att)
  const rel = 1 - Math.exp(-1 / (0.08 * b.sampleRate))
  for (let i = 1; i < n; i++) g[i] = Math.min(g[i], g[i - 1] + (1 - g[i - 1]) * rel)
  for (const d of ch) for (let i = 0; i < n; i++) d[i] *= k * g[i]
}

const renders = new Map<string, Promise<AudioBuffer>>()
function rendered(ctx: BaseAudioContext, def: BeatDef, bars: number, totalSec: number): Promise<AudioBuffer> {
  const key = `${def.id}|${ctx.sampleRate}|${Math.round(totalSec * ctx.sampleRate)}|${bars}`
  let p = renders.get(key)
  if (!p) {
    p = renderBeat(ctx, def, bars, totalSec)
    p.catch(() => renders.delete(key))
    renders.set(key, p)
    // Keep the last few (a long loop at 48 kHz is several MB).
    while (renders.size > 8) renders.delete(renders.keys().next().value!)
  }
  return p
}

// ---- Timing ----------------------------------------------------------------------------------------------

/** The looper's grid the beat follows: a loop's top and length and how many bars fit in it; null with no loop. */
export function loopGrid(): { origin: number; loopSec: number; bars: number; bpm: number } | null {
  const lp = gigLoop()
  if (!(lp.loopSec > 0) || lp.origin === null) return null
  const f = fitBars(lp.loopSec, lp.bpm)
  return { origin: lp.origin, loopSec: lp.loopSec, ...f }
}

/** The tempo beats play at now: fitted to the loop when there is one, else the looper's BPM. */
export const beatTempo = () => loopGrid()?.bpm ?? gigLoop().bpm

/** A beat as a pad sound: one pattern (1 or 2 bars) at the tempo beats play at now. */
export function padBeat(ctx: BaseAudioContext, id: string): Promise<AudioBuffer | null> {
  const def = beatById(id.replace(/^beat:/, ''))
  if (!def) return Promise.resolve(null)
  return rendered(ctx, def, def.bars, (def.bars * 240) / beatTempo()).catch(() => null)
}

// ---- The player ------------------------------------------------------------------------------------------

export interface BeatView {
  /** The beat picked (kept when stopped). */
  id: string
  /** Wants to play (it may be waiting for Play all or for the loop's top). */
  on: boolean
  /** Sounding now. */
  sounding: boolean
  vol: number // 0–1.5
  loading: boolean
  error: string | null
}

function loadPrefs(): Pick<BeatView, 'id' | 'vol'> {
  try {
    const o = JSON.parse(localStorage.getItem('gig-beat') ?? '{}') as Partial<BeatView>
    return { id: beatById(o.id)?.id ?? BEATS[0].id, vol: Number.isFinite(o.vol) ? Math.min(1.5, Math.max(0, o.vol!)) : 0.8 }
  } catch {
    return { id: BEATS[0].id, vol: 0.8 }
  }
}

let view: BeatView = { on: false, sounding: false, loading: false, error: null, ...loadPrefs() }
const ls = new Set<() => void>()
function set(p: Partial<BeatView>) {
  view = { ...view, ...p }
  if ('id' in p || 'vol' in p) {
    try {
      localStorage.setItem('gig-beat', JSON.stringify({ id: view.id, vol: view.vol }))
    } catch {
      /* storage unavailable */
    }
  }
  ls.forEach((l) => l())
}
export const beatView = () => view
export const useBeat = () =>
  useSyncExternalStore(
    (f) => {
      ls.add(f)
      return () => ls.delete(f)
    },
    () => view,
  )

interface Playing {
  src: AudioBufferSourceNode
  g: GainNode
  origin: number
  key: string
}
let cur: Playing | null = null
let out: GainNode | null = null // the beat's own volume, into the loops bus
let freeOrigin = 0 // with no loop: when the beat's own bar 1 was
let gen = 0
let resetFree = false // the tempo changed: with no loop, the beat starts a new bar 1 now

function fadeOut(p: Playing | null, at: number) {
  if (!p) return
  p.g.gain.setTargetAtTime(0, at, 0.006)
  try {
    p.src.stop(at + 0.05)
  } catch {
    /* already stopped */
  }
}

/** Brings what's sounding in line with the picked beat and the looper. */
async function sync() {
  const my = ++gen
  const b = await gigBus()
  const ctx = b.ctx
  if (my !== gen) return
  const lp = gigLoop()
  const grid = loopGrid()
  if (!view.on || (grid && !lp.playing)) {
    fadeOut(cur, ctx.currentTime)
    cur = null
    if (view.sounding) set({ sounding: false })
    return
  }
  const def = beatById(view.id)
  if (!def) return
  if (resetFree && !grid) freeOrigin = ctx.currentTime + 0.05
  resetFree = false
  const bars = grid ? grid.bars : def.bars
  const total = grid ? grid.loopSec : (def.bars * 240) / lp.bpm
  const origin = grid ? grid.origin : freeOrigin
  const key = `${def.id}|${bars}|${Math.round(total * ctx.sampleRate)}|${origin}`
  if (cur?.key === key) return
  let buf: AudioBuffer
  set({ loading: true, error: null })
  try {
    buf = await rendered(ctx, def, bars, total)
  } catch (err) {
    if (my === gen) set({ loading: false, error: `The beat couldn't be made: ${err instanceof Error ? err.message : String(err)}` })
    return
  } finally {
    if (my === gen) set({ loading: false })
  }
  if (my !== gen) return
  if (!out) {
    out = ctx.createGain()
    out.gain.value = view.vol
    out.connect(b.loops)
  }
  const now = ctx.currentTime
  const barSec = total / bars
  let when: number
  let offset: number
  if (origin > now + 0.02) {
    when = origin // the loop's top after a count-in
    offset = 0
  } else {
    when = nextBoundary(now, origin, barSec, 0.04)
    offset = (((when - origin) % total) + total) % total
  }
  // The same grid (another beat picked): swap on the bar. A new grid: the old one stops now.
  fadeOut(cur, cur && cur.origin === origin ? when : now)
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const g = ctx.createGain()
  src.connect(g).connect(out)
  src.start(when, offset)
  cur = { src, g, origin, key }
  set({ sounding: true })
}

let lastSig = ''
onGigLoop(() => {
  const lp = gigLoop()
  const sig = `${lp.loopSec}|${lp.origin}|${lp.playing}|${lp.bpm}`
  if (sig === lastSig) return
  const bpmChanged = lastSig.split('|')[3] !== String(lp.bpm)
  lastSig = sig
  if (bpmChanged) resetFree = true
  if (view.on) void sync()
})

/** Picks a beat (it plays at once if the beat is on). */
export function pickBeat(id: string) {
  if (!beatById(id)) return
  set({ id })
  if (view.on) void sync()
}

/** Starts or stops the beat. */
export async function toggleBeat() {
  if (view.on) return stopBeat()
  wake()
  const b = await gigBus()
  freeOrigin = b.ctx.currentTime + 0.08
  set({ on: true })
  await sync()
}

export function stopBeat() {
  set({ on: false })
  void sync()
}

export function setBeatVolume(v: number) {
  const vol = Math.min(1.5, Math.max(0, v))
  set({ vol })
  if (out) out.gain.setTargetAtTime(vol, out.context.currentTime, 0.02)
}

/** Renders the picked beat ahead, so pressing play starts it at once. */
export function warmBeat() {
  void gigBus().then((b) => {
    const def = beatById(view.id)
    if (def) void rendered(b.ctx, def, def.bars, (def.bars * 240) / beatTempo()).catch(() => null)
  })
}
