// The pad board: eight pads (keys 1–8). A pad plays a drum hit from the band's samples, an audio file, or
// a sound recorded from the guitar (silence trimmed off the front so hits land when struck). A pad plays
// once per hit, or loops until hit again (starting on the next beat when a bars loop runs).
import { useSyncExternalStore } from 'react'
import { engine } from '../audio/engine'
import { bankFor } from '../audio/sampler/bank'
import type { DrumPiece } from '../audio/sampler/types'
import { gigBus, makeTap, wake } from './bus'
import { gigLoop } from './tracks'
import { nextBoundary, trimPad } from './timing'

export const PADS = 8
export const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8']
const MAX_REC_SEC = 20

export type PadMode = 'shot' | 'loop'

export interface PadMeta {
  name: string
  mode: PadMode
  vol: number // 0–1.5
  kit?: DrumPiece // a band drum sample
  user?: boolean // a stored sound (file or guitar)
}

const KIT_DEFAULT: PadMeta[] = [
  { name: 'Kick', mode: 'shot', vol: 1, kit: 'kick' },
  { name: 'Snare', mode: 'shot', vol: 1, kit: 'snare' },
  { name: 'Hi-hat', mode: 'shot', vol: 0.8, kit: 'hatClosed' },
  { name: 'Rim', mode: 'shot', vol: 0.9, kit: 'rimshot' },
]
export const DEFAULT_PADS: PadMeta[] = Array.from({ length: PADS }, (_, i) => KIT_DEFAULT[i] ?? { name: 'Empty', mode: 'shot', vol: 1 })

export interface PadView {
  pads: PadMeta[]
  /** Pads sounding right now (for the flash). */
  hot: boolean[]
  /** Loop pads running (or waiting for their beat). */
  looping: boolean[]
  recording: number | null
  recSec: number
  error: string | null
}

function loadMeta(): PadMeta[] {
  try {
    const o = JSON.parse(localStorage.getItem('gig-pads') ?? 'null') as PadMeta[] | null
    if (!Array.isArray(o)) return DEFAULT_PADS
    return DEFAULT_PADS.map((d, i) => {
      const p = o[i]
      if (!p || typeof p.name !== 'string') return d
      return { name: p.name.slice(0, 24), mode: p.mode === 'loop' ? 'loop' : 'shot', vol: Number.isFinite(p.vol) ? Math.min(1.5, Math.max(0, p.vol)) : 1, kit: p.kit, user: !!p.user }
    })
  } catch {
    return DEFAULT_PADS
  }
}

let view: PadView = { pads: loadMeta(), hot: Array(PADS).fill(false), looping: Array(PADS).fill(false), recording: null, recSec: 0, error: null }
const ls = new Set<() => void>()
function set(p: Partial<PadView>) {
  view = { ...view, ...p }
  if (p.pads) {
    try {
      localStorage.setItem('gig-pads', JSON.stringify(view.pads))
    } catch {
      /* storage unavailable */
    }
  }
  ls.forEach((l) => l())
}
export const usePads = () =>
  useSyncExternalStore(
    (f) => {
      ls.add(f)
      return () => ls.delete(f)
    },
    () => view,
  )
const flag = (arr: boolean[], i: number, v: boolean) => arr.map((x, j) => (j === i ? v : x))

// ---- Stored sounds (IndexedDB, this browser only) -------------------------------------------------------

interface Stored {
  id: number
  rate: number
  data: Float32Array[]
}
const DB = 'fretwise-gig'
const STORE = 'pads'

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('indexedDB'))
  })
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = d.transaction(STORE, mode)
      const r = fn(t.objectStore(STORE))
      t.oncomplete = () => resolve(r.result)
      t.onerror = () => reject(t.error ?? new Error('indexedDB'))
    })
  } finally {
    d.close()
  }
}

// ---- Buffers -------------------------------------------------------------------------------------------

const buffers: (AudioBuffer | null)[] = Array(PADS).fill(null)
let loaded = false

async function loadUserSounds(ctx: AudioContext) {
  if (loaded) return
  loaded = true
  for (let i = 0; i < PADS; i++) {
    if (!view.pads[i].user) continue
    try {
      const s = await idb<Stored | undefined>('readonly', (st) => st.get(i) as IDBRequest<Stored | undefined>)
      if (s?.data?.length) buffers[i] = toBuffer(ctx, s.data, s.rate)
    } catch {
      /* missing: the pad stays silent */
    }
  }
}

function toBuffer(ctx: AudioContext, data: Float32Array[], rate: number): AudioBuffer {
  const b = ctx.createBuffer(data.length, Math.max(1, data[0].length), rate)
  data.forEach((c, k) => b.copyToChannel(new Float32Array(c), k))
  return b
}

function kitBuffer(ctx: AudioContext, piece: DrumPiece): AudioBuffer | null {
  const layers = bankFor(ctx).drums?.[piece]
  if (!layers?.length) return null
  // A firm hit: the second-loudest layer when there are several.
  const l = layers[Math.max(0, layers.length - 2)]
  const b = l.bufs[l.rr % l.bufs.length]
  l.rr = (l.rr + 1) % l.bufs.length
  return b
}

/** Load samples now (when the tab opens), so the first hit sounds. */
export async function warmPads() {
  const b = await gigBus()
  bankFor(b.ctx)
  await loadUserSounds(b.ctx)
}

// ---- Playing ---------------------------------------------------------------------------------------------

const voices: ({ src: AudioBufferSourceNode; g: GainNode } | null)[] = Array(PADS).fill(null)
const hotTimers: number[] = []

function flash(i: number, sec: number) {
  set({ hot: flag(view.hot, i, true) })
  window.clearTimeout(hotTimers[i])
  hotTimers[i] = window.setTimeout(() => set({ hot: flag(view.hot, i, false) }), Math.max(90, Math.min(400, sec * 1000)))
}

function stopVoice(i: number, at: number) {
  const v = voices[i]
  if (!v) return
  v.g.gain.setTargetAtTime(0, at, 0.008)
  try {
    v.src.stop(at + 0.06)
  } catch {
    /* already stopped */
  }
  voices[i] = null
}

/** Hit a pad (click, tap or its key). */
export async function hitPad(i: number) {
  wake()
  const b = await gigBus()
  const ctx = b.ctx
  await loadUserSounds(ctx)
  const p = view.pads[i]
  if (p.mode === 'loop' && view.looping[i]) {
    stopVoice(i, ctx.currentTime)
    set({ looping: flag(view.looping, i, false) })
    return
  }
  const buf = p.kit ? kitBuffer(ctx, p.kit) : buffers[i]
  if (!buf) {
    if (p.kit) set({ error: 'The drum samples are still loading. Try again in a moment.' })
    return
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  const g = ctx.createGain()
  g.gain.value = p.vol
  src.connect(g).connect(b.pads)
  let at = ctx.currentTime
  if (p.mode === 'loop') {
    src.loop = true
    // In time with a bars loop: from its next beat.
    const lp = gigLoop()
    if (lp.mode === 'bars' && lp.playing && lp.origin !== null) at = nextBoundary(at, lp.origin, 60 / lp.bpm, 0.01)
    stopVoice(i, at)
    voices[i] = { src, g }
    set({ looping: flag(view.looping, i, true) })
  } else if (!p.kit) {
    // A long sound starts again from the top when hit again; drum hits ring over each other.
    stopVoice(i, at)
    voices[i] = { src, g }
    src.onended = () => {
      if (voices[i]?.src === src) voices[i] = null
    }
  }
  src.start(at)
  flash(i, p.mode === 'loop' ? 0.2 : buf.duration)
}

/** Stops every looping pad. */
export function stopPads() {
  const t = engine.ctx?.currentTime ?? 0
  for (let i = 0; i < PADS; i++) if (view.looping[i]) stopVoice(i, t)
  set({ looping: Array(PADS).fill(false) })
}

// ---- Editing ---------------------------------------------------------------------------------------------

export function setPad(i: number, p: Partial<PadMeta>) {
  if (p.mode && p.mode !== view.pads[i].mode && view.looping[i]) {
    stopVoice(i, engine.ctx?.currentTime ?? 0)
    set({ looping: flag(view.looping, i, false) })
  }
  set({ pads: view.pads.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  if (p.vol !== undefined && voices[i] && engine.ctx) voices[i]!.g.gain.setTargetAtTime(p.vol, engine.ctx.currentTime, 0.02)
}

async function storeSound(i: number, data: Float32Array[], rate: number, name: string) {
  const b = await gigBus()
  buffers[i] = toBuffer(b.ctx, data, rate)
  try {
    await idb('readwrite', (st) => st.put({ id: i, rate, data } satisfies Stored))
  } catch {
    set({ error: "Couldn't save the sound in this browser: it plays until the page reloads." })
  }
  set({ pads: view.pads.map((x, j) => (j === i ? { ...x, name, kit: undefined, user: true } : x)) })
}

/** Fills a pad from an audio file (WAV, MP3, AIFF, M4A…). */
export async function loadPadFile(i: number, file: File) {
  try {
    const b = await gigBus()
    const buf = await b.ctx.decodeAudioData(await file.arrayBuffer())
    if (buf.duration > 120) return set({ error: 'That file is longer than 2 minutes: pick a shorter sample or loop.' })
    const data = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, k) => buf.getChannelData(k).slice())
    await storeSound(i, data, buf.sampleRate, file.name.replace(/\.[^.]+$/, '').slice(0, 24))
    set({ error: null })
  } catch {
    set({ error: "That file couldn't be read as audio." })
  }
}

/** Puts a band drum back on a pad. */
export function setPadKit(i: number, piece: DrumPiece, name: string) {
  buffers[i] = null
  void idb('readwrite', (st) => st.delete(i)).catch(() => {})
  setPad(i, { kit: piece, user: false, name })
}

export function clearPad(i: number) {
  if (view.looping[i]) stopVoice(i, engine.ctx?.currentTime ?? 0)
  buffers[i] = null
  void idb('readwrite', (st) => st.delete(i)).catch(() => {})
  set({ looping: flag(view.looping, i, false), pads: view.pads.map((x, j) => (j === i ? { name: 'Empty', mode: 'shot', vol: 1 } : x)) })
}

// Recording a pad from the guitar (through the amp and effects).
let tap: Awaited<ReturnType<typeof makeTap>> | null = null
let recBlocks: Float32Array[][] = []
let recFrames = 0

export async function recordPad(i: number) {
  if (view.recording !== null) return stopPadRecording()
  if (!engine.running) return set({ error: 'Connect your guitar first: a pad records what you play through the amp.' })
  try {
    const b = await gigBus()
    if (!tap) {
      tap = await makeTap((ch) => {
        if (view.recording === null) return
        recBlocks.push(ch)
        recFrames += ch[0].length
        const sec = recFrames / b.ctx.sampleRate
        if (Math.floor(sec * 4) !== Math.floor(view.recSec * 4)) set({ recSec: sec })
        if (sec >= MAX_REC_SEC) void stopPadRecording()
      })
      engine.output?.connect(tap.node)
    }
    recBlocks = []
    recFrames = 0
    set({ recording: i, recSec: 0, error: null })
    tap.start()
  } catch (err) {
    set({ error: `Couldn't record: ${err instanceof Error ? err.message : String(err)}` })
  }
}

export async function stopPadRecording() {
  const i = view.recording
  if (i === null || !tap) return
  tap.stop()
  await new Promise((r) => setTimeout(r, 120))
  set({ recording: null })
  const rate = engine.ctx?.sampleRate ?? 48000
  const join = (k: number) => {
    const out = new Float32Array(recFrames)
    let o = 0
    for (const bl of recBlocks) {
      out.set(bl[k].subarray(0, Math.min(bl[k].length, recFrames - o)), o)
      o += bl[k].length
    }
    return out
  }
  // The guitar is mono: one channel is enough.
  const [trimmed] = trimPad([join(0)], rate)
  recBlocks = []
  if (!trimmed.length) return set({ error: 'Nothing was heard: play louder, or check the guitar is connected.' })
  await storeSound(i, [trimmed], rate, `Guitar ${i + 1}`)
}
