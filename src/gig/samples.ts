// Loops saved as samples ("My loops"): a looper track's mix kept by name, to put on any pad later. Each is a
// 24-bit WAV in the song library's pads store (id "sample:…"), so it follows the account and its backups.
import { useSyncExternalStore } from 'react'
import { deletePadEntry, getPadEntry, listSampleEntries, savePad } from '../music/library'
import { decodeWav, encodeWav24 } from './timing'

export interface SavedSample {
  id: string
  name: string
  addedAt: number
  sec: number
}

export const isSampleId = (id: string) => id.startsWith('sample:')

let list: SavedSample[] = []
const ls = new Set<() => void>()
const emit = () => ls.forEach((l) => l())

/** Reads the list again (the account sync may have brought loops from another device). */
export async function refreshSamples() {
  try {
    const all = await listSampleEntries()
    list = all.map((e) => ({ id: e.id, name: e.name, addedAt: e.addedAt, sec: e.sec ?? 0 })).sort((a, b) => b.addedAt - a.addedAt)
  } catch {
    list = []
  }
  emit()
}

export const useSamples = () =>
  useSyncExternalStore(
    (f) => {
      ls.add(f)
      return () => ls.delete(f)
    },
    () => list,
  )

/** A name for a new loop: "Loop, 14:20" (made unique with a number). */
export function defaultName(now = new Date(), taken: string[] = list.map((s) => s.name)): string {
  const base = `Loop, ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  let name = base
  for (let n = 2; taken.includes(name); n++) name = `${base} (${n})`
  return name
}

export async function saveSample(data: Float32Array[], rate: number, name = defaultName()): Promise<SavedSample> {
  const id = `sample:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const sec = data[0].length / rate
  const addedAt = Date.now()
  await savePad({ id, name, addedAt, sec, data: encodeWav24(data, rate) })
  const s = { id, name, addedAt, sec }
  list = [s, ...list]
  emit()
  return s
}

export async function renameSample(id: string, name: string) {
  const e = await getPadEntry(id)
  const clean = name.trim().slice(0, 40)
  if (!e || !clean) return
  await savePad({ ...e, name: clean })
  list = list.map((s) => (s.id === id ? { ...s, name: clean } : s))
  emit()
}

export async function deleteSample(id: string) {
  await deletePadEntry(id)
  list = list.filter((s) => s.id !== id)
  emit()
}

/** The loop's audio. */
export async function sampleAudio(id: string): Promise<{ name: string; rate: number; data: Float32Array[] } | null> {
  const e = await getPadEntry(id)
  const w = e ? decodeWav(e.data) : null
  return e && w?.data.length ? { name: e.name, ...w } : null
}

/** Saved loops whose name holds every word typed. */
export function searchSamples(query: string, all: SavedSample[]): SavedSample[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return all.filter((s) => words.every((w) => `${s.name} my loops saved loop`.toLowerCase().includes(w)))
}
