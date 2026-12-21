// The pad board: 4 to 16 pads (keys 1–8, then Z X C V B N M ,), set by the pad count; a theme picks their sounds. A pad plays a drum hit from the band's samples, an audio file, or
// a sound recorded from the guitar (silence trimmed off the front so hits land when struck). A pad plays
// once per hit, or loops until hit again (starting on the next beat when a bars loop runs).
import { useSyncExternalStore } from 'react'
import { engine } from '../audio/engine'
import { SOUNDS, soundBuffer, soundName } from './sounds'
import { gigBus, makeTap, wake } from './bus'
import { gigLoop } from './tracks'
import { loopGrid } from './beats'
import { MAX_PADS, PAD_COUNTS, THEMES, themeById } from './themes'
import type { ThemeId } from './themes'
import { decodeWav, encodeWav24, nextBoundary, trimPad } from './timing'
import { deletePad, getPad, savePad } from '../music/library'
import { isSampleId, isVoiceId, sampleAudio } from './samples'

export const PADS = MAX_PADS
export const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', 'z', 'x', 'c', 'v', 'b', 'n', 'm', ',']
const MAX_REC_SEC = 20

export type PadMode = 'shot' | 'loop'

export interface PadMeta {
  name: string
  mode: PadMode
  vol: number // 0–1.5
  sound?: string // a built-in sound (sounds.ts id)
  user?: boolean // a stored sound (file or guitar)
  pitch?: number // semitones, −12…12 (to fit a vocal or riser to the song's key)
  cleared?: boolean // emptied on purpose: no default sound comes back
}

const themePads = (id: ThemeId): PadMeta[] => themeById(id).pads.map((p) => ({ ...p }))
const EMPTY: PadMeta = { name: 'Empty', mode: 'shot', vol: 1, cleared: true }
export const isEmpty = (p: PadMeta) => !p.sound && !p.user

export interface PadView {
  pads: PadMeta[]
  /** Pads sounding right now (for the flash). */
  hot: boolean[]
  /** Loop pads running (or waiting for their beat). */
  looping: boolean[]
  recording: number | null
  recSec: number
  error: string | null
  theme: ThemeId
  /** Pads on the board (the rest keep their sounds, hidden). */
  count: number
}

// ---- Theme and pad count ('gig-theme'): which theme, how many pads, and each theme's own pad layout ----------

interface ThemeState {
  id: ThemeId
  count: number
  layouts: Partial<Record<ThemeId, PadMeta[]>>
}

function loadTheme(): ThemeState {
  try {
    const o = JSON.parse(localStorage.getItem('gig-theme') ?? 'null') as Partial<ThemeState> | null
    return {
      id: themeById(o?.id).id,
      count: (PAD_COUNTS as readonly number[]).includes(Number(o?.count)) ? Number(o!.count) : 8,
      layouts: o?.layouts && typeof o.layouts === 'object' ? o.layouts : {},
    }
  } catch {
    return { id: 'ambient', count: 8, layouts: {} }
  }
}
let themeState = loadTheme()
function saveTheme() {
  try {
    localStorage.setItem('gig-theme', JSON.stringify(themeState))
  } catch {
    /* storage unavailable */
  }
}

/** Stored pads read back safely, over the theme's defaults (a missing or never-set pad gets its default). */
export function cleanPads(o: unknown, defaults: PadMeta[]): PadMeta[] {
  if (!Array.isArray(o)) return defaults
  return defaults.map((d, i) => {
      const p = o[i]
      if (!p || typeof p.name !== 'string') return d
      const old = p as PadMeta & { kit?: string }
      const sound = typeof p.sound === 'string' && SOUNDS.some((x) => x.id === p.sound) ? p.sound : old.kit ? `drum:${old.kit}` : undefined
      const meta: PadMeta = {
        name: p.name.slice(0, 24),
        mode: p.mode === 'loop' ? 'loop' : 'shot',
        vol: Number.isFinite(p.vol) ? Math.min(1.5, Math.max(0, p.vol)) : 1,
        sound,
        user: !!p.user,
        pitch: Number.isFinite(p.pitch) ? Math.min(12, Math.max(-12, Math.round(p.pitch!))) : 0,
        cleared: !!p.cleared,
      }
      // A pad left empty from before there were vocal and FX sounds gets its new default.
      return isEmpty(meta) && !meta.cleared ? d : meta
    })
}

function loadMeta(): PadMeta[] {
  const defaults = themePads(themeState.id)
  try {
    return cleanPads(JSON.parse(localStorage.getItem('gig-pads') ?? 'null'), defaults)
  } catch {
    return defaults
  }
}

let view: PadView = { pads: loadMeta(), hot: Array(PADS).fill(false), looping: Array(PADS).fill(false), recording: null, recSec: 0, error: null, theme: themeState.id, count: themeState.count }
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

// ---- Stored sounds ---------------------------------------------------------------------------------------
// A pad's own sound is kept as a 24-bit WAV in the song library's 'pads' store, so it follows the account (and
// its backups). Sounds saved before that are in the old 'fretwise-gig' database: moved over the first time
// they're read, the old copy left in place.

// ---- Old store (this browser only) -------------------------------------------------------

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
      const e = await getPad(i)
      const wav = e ? decodeWav(e.data) : null
      if (wav?.data.length) {
        buffers[i] = toBuffer(ctx, wav.data, wav.rate)
        continue
      }
      const s = await idb<Stored | undefined>('readonly', (st) => st.get(i) as IDBRequest<Stored | undefined>)
      if (!s?.data?.length) continue
      buffers[i] = toBuffer(ctx, s.data, s.rate)
      await savePad({ id: String(i), name: view.pads[i].name, addedAt: Date.now(), data: encodeWav24(s.data, s.rate) })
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

/** Load samples now (when the tab opens), so the first hit sounds. */
export async function warmPads() {
  const b = await gigBus()
  await loadUserSounds(b.ctx)
  // Make the built-in sounds now, one after another, so the first hit plays at once.
  for (const p of view.pads.slice(0, view.count)) if (p.sound && !p.user) await soundBuffer(b.ctx, p.sound)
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
  if (i >= view.count) return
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
  const buf = p.user ? buffers[i] : p.sound ? await soundBuffer(ctx, p.sound) : null
  if (!buf) {
    if (p.sound) set({ error: "That sound couldn't be loaded. Try again in a moment." })
    return
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  if (p.pitch) src.playbackRate.value = Math.pow(2, p.pitch / 12)
  const g = ctx.createGain()
  g.gain.value = p.vol
  src.connect(g).connect(b.pads)
  let at = ctx.currentTime
  if (p.mode === 'loop') {
    src.loop = true
    // In time with a bars loop: from its next beat.
    const lp = gigLoop()
    const grid = p.sound?.startsWith('beat:') ? loopGrid() : null
    // A drum beat: from the loop's next bar, at the tempo it was made for.
    if (grid && lp.playing) at = nextBoundary(at, grid.origin, grid.loopSec / grid.bars, 0.01)
    else if (lp.mode === 'bars' && lp.playing && lp.origin !== null) at = nextBoundary(at, lp.origin, 60 / lp.bpm, 0.01)
    stopVoice(i, at)
    voices[i] = { src, g }
    set({ looping: flag(view.looping, i, true) })
  } else if (!p.sound?.startsWith('drum:')) {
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

/** Removes a pad's own sound (here and from the account). */
function forget(i: number) {
  void deletePad(i).catch(() => {})
  void idb('readwrite', (st) => st.delete(i)).catch(() => {})
}

async function storeSound(i: number, data: Float32Array[], rate: number, name: string) {
  const b = await gigBus()
  buffers[i] = toBuffer(b.ctx, data, rate)
  try {
    await savePad({ id: String(i), name, addedAt: Date.now(), data: encodeWav24(data, rate) })
    void idb('readwrite', (st) => st.delete(i)).catch(() => {})
  } catch {
    set({ error: "Couldn't save the sound in this browser: it plays until the page reloads." })
  }
  set({ pads: view.pads.map((x, j) => (j === i ? { ...x, name, sound: undefined, user: true, cleared: false } : x)) })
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

/** Puts a built-in sound on a pad (with the play mode that suits it). */
export function setPadSound(i: number, id: string) {
  buffers[i] = null
  forget(i)
  const def = SOUNDS.find((x) => x.id === id)
  setPad(i, { sound: id, user: false, cleared: false, name: soundName(id), mode: def?.loops ? 'loop' : 'shot' })
  void gigBus().then((b) => soundBuffer(b.ctx, id))
}

/** Puts a saved loop ("My loops") on a pad, in Loop mode; a voice take plays once per hit. The pad gets its own copy. */
export async function setPadSample(i: number, id: string) {
  const a = await sampleAudio(id)
  if (!a) return set({ error: "That saved loop couldn't be read." })
  if (view.looping[i]) {
    stopVoice(i, engine.ctx?.currentTime ?? 0)
    set({ looping: flag(view.looping, i, false) })
  }
  await storeSound(i, a.data, a.rate, a.name.slice(0, 24))
  setPad(i, { mode: isVoiceId(id) ? 'shot' : 'loop' })
  set({ error: null })
}

export function clearPad(i: number) {
  if (view.looping[i]) stopVoice(i, engine.ctx?.currentTime ?? 0)
  buffers[i] = null
  forget(i)
  set({ looping: flag(view.looping, i, false), pads: view.pads.map((x, j) => (j === i ? EMPTY : x)) })
}

// Recording a pad from the guitar (through the amp and effects).
let tap: Awaited<ReturnType<typeof makeTap>> | null = null
let recBlocks: Float32Array[][] = []
let recFrames = 0

/**
 * Switches the theme: this theme's pads are kept for coming back, the new one's come in (as last left, or its
 * defaults). A pad holding your own sound (recorded or loaded) stays as it is: that sound belongs to the pad.
 */
export function setTheme(id: ThemeId) {
  if (id === view.theme) return
  stopPads()
  themeState = { ...themeState, id, layouts: { ...themeState.layouts, [view.theme]: view.pads } }
  const next = cleanPads(themeState.layouts[id], themePads(id))
  saveTheme()
  set({ theme: id, pads: next.map((p, i) => (view.pads[i].user ? view.pads[i] : p)) })
  void warmPads()
}

/** How many pads the board shows (4, 8, 12 or 16). Pads hidden by a smaller count keep their sounds. */
export function setPadCount(n: number) {
  if (!(PAD_COUNTS as readonly number[]).includes(n)) return
  const t = engine.ctx?.currentTime ?? 0
  for (let i = n; i < PADS; i++) if (view.looping[i]) stopVoice(i, t)
  themeState = { ...themeState, count: n }
  saveTheme()
  set({ count: n, looping: view.looping.map((x, i) => (i < n ? x : false)) })
  void warmPads()
}

export { THEMES }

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
  // Stereo, so the effects' width (stereo delay, reverb) is kept.
  const both = trimPad([join(0), join(1)], rate)
  recBlocks = []
  if (!both[0].length) return set({ error: 'Nothing was heard: play louder, or check the guitar is connected.' })
  await storeSound(i, both, rate, `Guitar ${i + 1}`)
}

// ---- Auditioning a sound (the sample browser) ----------------------------------------------------------------
// Straight to the speakers: never into the loops or the set recording.

let preview: { src: AudioBufferSourceNode; g: GainNode } | null = null
let previewId: string | null = null
const previewLs = new Set<(id: string | null) => void>()

export const onPreview = (l: (id: string | null) => void) => {
  previewLs.add(l)
  return () => {
    previewLs.delete(l)
  }
}
const setPreviewId = (id: string | null) => {
  previewId = id
  previewLs.forEach((l) => l(id))
}

export function stopPreview() {
  if (preview && engine.ctx) {
    const t = engine.ctx.currentTime
    preview.g.gain.setTargetAtTime(0, t, 0.02)
    try {
      preview.src.stop(t + 0.12)
    } catch {
      /* already stopped */
    }
  }
  preview = null
  setPreviewId(null)
}

// The preview's volume, 0–1 (half by default, so auditioning isn't louder than the set). Local to this device.
let previewVol = (() => {
  try {
    const v = Number(localStorage.getItem('gig-preview-vol'))
    return localStorage.getItem('gig-preview-vol') !== null && v >= 0 && v <= 1 ? v : 0.5
  } catch {
    return 0.5
  }
})()
export const getPreviewVolume = () => previewVol
/** Sets the preview's volume (also on a preview that is playing). */
export function setPreviewVolume(v: number) {
  previewVol = Math.max(0, Math.min(1, v))
  try {
    localStorage.setItem('gig-preview-vol', String(previewVol))
  } catch {
    /* storage unavailable */
  }
  if (preview && engine.ctx) preview.g.gain.setTargetAtTime(previewVol, engine.ctx.currentTime, 0.02)
}

const sampleBufs = new Map<string, AudioBuffer>()
async function sampleBuffer(ctx: AudioContext, id: string): Promise<AudioBuffer | null> {
  if (sampleBufs.has(id)) return sampleBufs.get(id)!
  const a = await sampleAudio(id).catch(() => null)
  if (!a) return null
  const b = toBuffer(ctx, a.data, a.rate)
  sampleBufs.set(id, b)
  return b
}

/** Plays a built-in sound or a saved loop once (loops stop after 6 s); playing the same one again stops it. */
export async function previewSound(id: string, pitch = 0) {
  wake()
  if (previewId === id) return stopPreview()
  stopPreview()
  setPreviewId(id)
  const b = await gigBus()
  const buf = isSampleId(id) ? await sampleBuffer(b.ctx, id) : await soundBuffer(b.ctx, id)
  if (previewId !== id) return
  if (!buf) {
    // Couldn't load or decode it: don't leave the row showing ■ over silence.
    console.warn(`[gig] no audio for ${id}`)
    return stopPreview()
  }
  const src = b.ctx.createBufferSource()
  src.buffer = buf
  if (pitch) src.playbackRate.value = Math.pow(2, pitch / 12)
  const g = b.ctx.createGain()
  g.gain.value = previewVol
  src.connect(g).connect(b.ctx.destination)
  const t = b.ctx.currentTime
  const len = Math.min(6, buf.duration)
  if (buf.duration > 6) g.gain.setTargetAtTime(0, t + len - 0.4, 0.12)
  src.start(t)
  src.stop(t + len)
  preview = { src, g }
  src.onended = () => {
    if (preview?.src === src) {
      preview = null
      setPreviewId(null)
    }
  }
}
