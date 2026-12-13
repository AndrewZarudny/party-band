// The CC0 vocal pack: 145 recorded voices (choirs, oohs and aahs, hums, breaths, whispers, chops, risers,
// Christmas greetings) from Freesound, every one published under the Creative Commons 0 public domain
// dedication. The audio ships with the app in public/samples/vocals, so it works offline; the list with
// sources, tags, moods and keys is vocalPack.json (credits: public/samples/vocals/CREDITS.md).
import pack from './vocalPack.json'
import { report } from '../diag/clientLog'

export type PackCategory = 'Choir' | 'Ooh & aah' | 'Hum' | 'Chant' | 'Phrase' | 'Drone' | 'Breath' | 'Whisper' | 'Chop' | 'FX' | 'Christmas'

export interface PackSound {
  id: string
  file: string
  name: string
  cat: PackCategory
  mood: string[]
  loops: boolean
  tags: string[]
  /** The key it is in, when the source says so ("D minor"). */
  key?: string
  /** The note it holds, when one is clear from its pitch ("F3"). */
  note?: string
  bpm?: number
  sec: number
  src: { title: string; author: string; url: string; license: string; licenseUrl: string }
}

export const PACK: PackSound[] = pack.sounds as PackSound[]

const cache = new Map<string, Promise<AudioBuffer | null>>()

/** One pack sound's buffer at this context's rate, fetched from the app's own files on first use. */
export function packBuffer(ctx: BaseAudioContext, id: string): Promise<AudioBuffer | null> {
  const s = PACK.find((p) => p.id === id)
  if (!s) return Promise.resolve(null)
  const key = `${ctx.sampleRate}:${id}`
  let p = cache.get(key)
  if (!p) {
    p = (async () => {
      const r = await fetch(`${import.meta.env.BASE_URL}samples/vocals/${s.file}`)
      if (!r.ok) {
        report('vocal', `${s.file}: HTTP ${r.status}`)
        return null
      }
      const bytes = await r.arrayBuffer()
      try {
        return await ctx.decodeAudioData(bytes)
      } catch (err) {
        report('vocal', `${s.file}: ${bytes.byteLength} bytes, ${r.headers.get('content-type')}, decode failed: ${String(err)}`)
        return null
      }
    })().catch((err) => {
      report('vocal', `${s.file}: ${String(err)}`)
      return null
    })
    p.then((b) => b || cache.delete(key))
    cache.set(key, p)
  }
  return p
}
