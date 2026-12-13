// Records the whole set (guitar through the amp, loops and pads) as a 24-bit, 48 kHz stereo WAV, kept in
// memory while it runs and downloaded when it stops. Up to MAX_MIN minutes.
import { useSyncExternalStore } from 'react'
import { engine } from '../audio/engine'
import { gigBus, makeTap, wake } from './bus'
import { pcm24, wav24Header } from './timing'

const MAX_MIN = 45

export interface RecView {
  on: boolean
  sec: number
  last: { url: string; name: string; sec: number } | null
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

let tap: Awaited<ReturnType<typeof makeTap>> | null = null
let chunks: Uint8Array[] = []
let frames = 0
let rate = 48000

export async function startSet() {
  if (view.on) return
  wake()
  try {
    const b = await gigBus()
    rate = b.ctx.sampleRate
    if (!tap) {
      tap = await makeTap((ch) => {
        if (!view.on) return
        chunks.push(pcm24(ch))
        frames += ch[0].length
        const sec = frames / rate
        if (Math.floor(sec) !== Math.floor(view.sec)) set({ sec })
        if (sec >= MAX_MIN * 60) void stopSet()
      })
      // Guitar and loops summed, through a fast limiter so a loud moment doesn't clip the file.
      const sum = b.ctx.createGain()
      const lim = b.ctx.createDynamicsCompressor()
      lim.threshold.value = -2
      lim.knee.value = 0
      lim.ratio.value = 20
      lim.attack.value = 0.001
      lim.release.value = 0.1
      engine.output?.connect(sum)
      b.mix.connect(sum)
      sum.connect(lim).connect(tap.node)
    }
    chunks = []
    frames = 0
    set({ on: true, sec: 0, error: null })
    tap.start()
  } catch (err) {
    set({ error: `Couldn't start recording: ${err instanceof Error ? err.message : String(err)}` })
  }
}

export async function stopSet() {
  if (!view.on || !tap) return
  tap.stop()
  // The last block arrives just after the stop.
  await new Promise((r) => setTimeout(r, 150))
  set({ on: false })
  const bytes = chunks.reduce((s, c) => s + c.length, 0)
  if (!bytes) return
  const blob = new Blob([wav24Header(bytes, rate, 2), ...chunks] as BlobPart[], { type: 'audio/wav' })
  chunks = []
  if (view.last) URL.revokeObjectURL(view.last.url)
  const d = new Date()
  const name = `Gig ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}.wav`
  const url = URL.createObjectURL(blob)
  set({ last: { url, name, sec: frames / rate } })
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}
