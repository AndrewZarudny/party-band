// The open song and the list of songs. Each song is one localStorage value ("timeline:<id>"), so it follows the
// account like the rest; its audio is in the library's pads store (sources.ts). Edits keep an undo history.
import { useSyncExternalStore } from 'react'
import { deletePadEntry } from '../music/library'
import { cleanSong, newSong } from './model'
import type { Song } from './model'

export const KEY = 'timeline:'
const OPEN = 'timeline-open' // which song is open: this browser only
const MAX_UNDO = 100
const SAVE_MS = 400

export interface TimelineView {
  song: Song
  songs: { id: string; name: string }[]
  canUndo: boolean
  canRedo: boolean
  error: string | null
}

let past: Song[] = []
let future: Song[] = []
let mergeKey: string | null = null
let saveTimer = 0
let unsaved = false

export function listTimelines(): { id: string; name: string; updatedAt: number }[] {
  const out: { id: string; name: string; updatedAt: number }[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k?.startsWith(KEY)) continue
      const s = read(k.slice(KEY.length))
      if (s) out.push({ id: s.id, name: s.name, updatedAt: s.updatedAt })
    }
  } catch {
    /* storage unavailable */
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt)
}

function read(id: string): Song | null {
  try {
    return cleanSong(JSON.parse(localStorage.getItem(KEY + id) ?? 'null'))
  } catch {
    return null
  }
}

function initial(): Song {
  let id: string | null = null
  try {
    id = localStorage.getItem(OPEN)
  } catch {
    /* storage unavailable */
  }
  return (id && read(id)) || (listTimelines()[0] && read(listTimelines()[0].id)) || newSong('My song')
}

let view: TimelineView | null = null
const ls = new Set<() => void>()

/** The songs to pick from: the saved ones, with the open one's name as it is now (it may not be saved yet). */
function songs(open: Song) {
  const saved = listTimelines().filter((s) => s.id !== open.id)
  return [{ id: open.id, name: open.name }, ...saved.map(({ id, name }) => ({ id, name }))].sort((a, b) => a.name.localeCompare(b.name))
}

export function timeline(): TimelineView {
  if (!view) {
    const song = initial()
    view = { song, songs: songs(song), canUndo: false, canRedo: false, error: null }
  }
  return view
}
function set(p: Partial<TimelineView>) {
  view = { ...timeline(), ...p, canUndo: past.length > 0, canRedo: future.length > 0 }
  ls.forEach((l) => l())
}
export function onTimeline(f: () => void) {
  ls.add(f)
  return () => {
    ls.delete(f)
  }
}
export const useTimeline = () => useSyncExternalStore(onTimeline, timeline)
export const setError = (error: string | null) => set({ error })

export function saveNow() {
  window.clearTimeout(saveTimer)
  if (!unsaved) return
  const s = timeline().song
  try {
    localStorage.setItem(KEY + s.id, JSON.stringify(s))
    localStorage.setItem(OPEN, s.id)
    unsaved = false
  } catch {
    set({ error: "This browser is out of space: the last changes to the song aren't saved." })
  }
}
function saveSoon() {
  unsaved = true
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(saveNow, SAVE_MS)
}

/**
 * Changes the song. Edits with the same `merge` in a row (a drag, a slider) are one step to undo, until `endMerge`.
 */
export function edit(f: (s: Song) => Song, merge: string | null = null) {
  const cur = timeline().song
  const next = f(cur)
  if (next === cur) return
  if (!merge || merge !== mergeKey) past = [...past, cur].slice(-MAX_UNDO)
  mergeKey = merge
  future = []
  const song = { ...next, updatedAt: Date.now() }
  saveSoon()
  set(next.name !== cur.name ? { song, songs: songs(song) } : { song })
}
export const endMerge = () => {
  mergeKey = null
}

function step(from: Song[], to: Song[]): Song | null {
  const s = from.pop()
  if (!s) return null
  to.push(timeline().song)
  mergeKey = null
  saveSoon()
  return { ...s, updatedAt: Date.now() }
}
export function undo() {
  past = [...past]
  future = [...future]
  const song = step(past, future)
  if (song) set({ song, songs: songs(song) })
}
export function redo() {
  past = [...past]
  future = [...future]
  const song = step(future, past)
  if (song) set({ song, songs: songs(song) })
}

function open(song: Song) {
  past = []
  future = []
  mergeKey = null
  set({ song, songs: songs(song), error: null })
}

export function openTimeline(id: string) {
  if (id === timeline().song.id) return
  saveNow()
  const s = read(id)
  if (!s) return
  try {
    localStorage.setItem(OPEN, id)
  } catch {
    /* storage unavailable */
  }
  open(s)
}

export function createTimeline() {
  saveNow()
  const names = timeline().songs.map((s) => s.name)
  let n = names.length + 1
  while (names.includes(`Song ${n}`)) n++
  open(newSong(`Song ${n}`))
  saveSoon()
  saveNow()
}

/** Deletes the open song with its own copies of loops and takes, and opens another (or a new one). */
export async function deleteTimeline() {
  const s = timeline().song
  window.clearTimeout(saveTimer)
  unsaved = false
  try {
    localStorage.removeItem(KEY + s.id)
  } catch {
    /* storage unavailable */
  }
  const next = listTimelines()[0]
  const song = (next && read(next.id)) || newSong('My song')
  open(song)
  for (const x of s.sources) if (x.ref.startsWith(`clip:${s.id}:`)) await deletePadEntry(x.ref).catch(() => {})
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', saveNow)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && saveNow())
}
