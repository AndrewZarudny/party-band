// Records the whole set (guitar through the amp, loops and pads) as a 24-bit stereo WAV at the audio rate.
// The take is streamed to disk while it runs (takeStore.ts: a segment every few seconds), so a crash loses at
// most the last few seconds, and the next load offers the unfinished take back. Stopping downloads the WAV.
import { useSyncExternalStore } from 'react'
import { engine } from '../audio/engine'
import { gigBus, makeTap, wake } from './bus'
import { pcm24 } from './timing'
import { memoryStore, opfsStore, type TakeInfo, type TakeStore } from './takeStore'

/** A safety stop, far past any set: 4 hours is ~4 GB on disk, the most one WAV file can describe. */
const MAX_MIN = 240
/** Seconds of audio per segment written to disk. */
const SEG_SEC = 3
/** Finished takes kept on disk (the newest); unfinished ones are kept until recovered or replaced. */
const KEEP_DONE = 2

export interface RecView {
  on: boolean
  sec: number
  last: { url: string; name: string; sec: number; recovered?: boolean } | null
  error: string | null
}

let view: RecView = { on: false, sec: 0, last: null, error: null }
const ls = new Set<() => void>()
const set = (p: Partial<RecView>) => {
  view = { ...view, ...p }
  ls.forEach((l) => l())
}
export const useSetRecorder = () =>
  useSyncExternalStore(
    (f) => {
      ls.add(f)
      return () => ls.delete(f)
    },
    () => view,
  )

let storeP: Promise<TakeStore> | null = null
/** The disk store (memory when OPFS isn't there). Swappable for tests. */
export function takeStore(): Promise<TakeStore> {
  storeP ??= opfsStore().then((s) => s ?? memoryStore())
  return storeP
}
export function _setStore(s: TakeStore | null) {
  storeP = s ? Promise.resolve(s) : null
}

let tap: Awaited<ReturnType<typeof makeTap>> | null = null
let pending: Uint8Array[] = []
let pendingBytes = 0
let frames = 0
let rate = 48000
let takeId: string | null = null
let seq = 0
/** Disk writes run one after another; a slow write never blocks the audio, blocks just queue. */
let writing: Promise<void> = Promise.resolve()
let writeErr = false

const fileName = (d: Date, recovered = false) =>
  `Gig ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}${recovered ? ' (recovered)' : ''}.wav`

function concat(chunks: Uint8Array[], bytes: number) {
  const out = new Uint8Array(bytes)
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.length
  }
  return out
}

/** Queues what's buffered as the next segment on disk. */
function flush() {
  if (!pendingBytes || !takeId) return
  const data = concat(pending, pendingBytes)
  pending = []
  pendingBytes = 0
  const id = takeId
  const n = ++seq
  writing = writing.then(async () => {
    try {
      await (await takeStore()).append(id, n, data)
    } catch (err) {
      if (!writeErr) set({ error: `Recording to disk failed (${err instanceof Error ? err.message : String(err)}). Keep playing: stop to save what's there.` })
      writeErr = true
    }
  })
}

/** Called for every block from the tap (exported for tests). */
export function onBlock(ch: Float32Array[]) {
  if (!view.on) return
  const pcm = pcm24(ch)
  pending.push(pcm)
  pendingBytes += pcm.length
  frames += ch[0].length
  if (pendingBytes >= rate * 2 * 3 * SEG_SEC) flush()
  const sec = frames / rate
  if (Math.floor(sec) !== Math.floor(view.sec)) set({ sec })
  if (sec >= MAX_MIN * 60) void stopSet()
}

/** Begins a take on disk (exported for tests; startSet wires the audio). */
export async function beginTake(sampleRate: number) {
  rate = sampleRate
  const store = await takeStore()
  await prune(store)
  takeId = await store.create({ rate, channels: 2, started: Date.now(), done: false })
  seq = 0
  pending = []
  pendingBytes = 0
  frames = 0
  writeErr = false
  set({ on: true, sec: 0, error: null })
}

export async function startSet() {
  if (view.on) return
  wake()
  try {
    const b = await gigBus()
    if (!tap) {
      tap = await makeTap(onBlock)
      // Guitar and loops summed, through a fast limiter so a loud moment doesn't clip the file.
      const sum = b.ctx.createGain()
      const lim = b.ctx.createDynamicsCompressor()
      lim.threshold.value = -2
      lim.knee.value = 0
      lim.ratio.value = 20
      lim.attack.value = 0.001
      lim.release.value = 0.1
      engine.output?.connect(sum)
      b.polish.trim.connect(sum) // loops and pads after the auto-mix glue
      sum.connect(lim).connect(tap.node)
    }
    await beginTake(b.ctx.sampleRate)
    tap.start()
  } catch (err) {
    set({ on: false, error: `Couldn't start recording: ${err instanceof Error ? err.message : String(err)}` })
  }
}

/** Ends the take: writes the rest, marks it done and returns the WAV (exported for tests). */
export async function endTake(): Promise<{ blob: Blob; sec: number } | null> {
  set({ on: false })
  flush()
  await writing
  const id = takeId
  takeId = null
  if (!id) return null
  const store = await takeStore()
  await store.finish(id).catch(() => undefined)
  const blob = await store.wav(id)
  if (!blob || blob.size <= 44) {
    await store.remove(id)
    return null
  }
  return { blob, sec: frames / rate }
}

export async function stopSet() {
  if (!view.on) return
  tap?.stop()
  // The last block arrives just after the stop.
  await new Promise((r) => setTimeout(r, 150))
  const r = await endTake()
  if (!r) return
  offer(r.blob, fileName(new Date()), r.sec, false, true)
}

function offer(blob: Blob, name: string, sec: number, recovered: boolean, download: boolean) {
  if (view.last) URL.revokeObjectURL(view.last.url)
  const url = URL.createObjectURL(blob)
  set({ last: { url, name, sec, recovered } })
  if (!download) return
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}

/** Keeps the newest finished takes and any unfinished one; deletes the rest. */
async function prune(store: TakeStore) {
  const all = await store.list().catch(() => [] as TakeInfo[])
  const done = all.filter((t) => t.meta.done)
  for (const t of done.slice(0, Math.max(0, done.length - KEEP_DONE))) await store.remove(t.id)
  // An unfinished take with nothing in it is just leftover.
  for (const t of all) if (!t.meta.done && t.bytes === 0 && t.id !== takeId) await store.remove(t.id)
}

/**
 * Looks for a take that never stopped (the app or tab crashed mid-set) and offers it as a link next to the
 * record button. It is marked done so it is offered only once, and kept on disk with the finished takes.
 */
export async function recoverTakes(): Promise<TakeInfo | null> {
  if (view.on) return null
  try {
    const store = await takeStore()
    if (!store.durable) return null
    const open = (await store.list()).filter((t) => !t.meta.done && t.bytes > 0 && t.id !== takeId)
    const t = open[open.length - 1]
    for (const o of open) await store.finish(o.id)
    if (!t) return null
    const blob = await store.wav(t.id)
    if (!blob) return null
    const sec = t.bytes / (t.meta.rate * t.meta.channels * 3)
    offer(blob, fileName(new Date(t.meta.started), true), sec, true, false)
    set({ error: null })
    return t
  } catch {
    return null
  }
}

if (typeof window !== 'undefined') {
  // Recover as soon as the Gig tab's code loads, so the link is there when it opens.
  void recoverTakes()
  // Closing or reloading the window mid-set asks first (the take would still be recovered, but the set stops).
  window.addEventListener('beforeunload', (ev) => {
    if (!view.on) return
    ev.preventDefault()
    ev.returnValue = ''
  })
}
