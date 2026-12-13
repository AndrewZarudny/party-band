// Personal song library: imported Guitar Pro files kept in IndexedDB.
import type { RecordStore } from '../account/notify'
import { noteRecord } from '../account/notify'

export type { RecordStore }

export interface SongEntry {
  id: string
  title: string
  artist: string
  fileName: string
  addedAt: number
  data: ArrayBuffer
}

const DB = 'guitar-app'
const STORE = 'songs'
const CAPTURES = 'captures'
const RECORDINGS = 'recordings'
const PADS = 'pads'

/** An amp capture (.nam) or cabinet IR (.wav) the user downloaded or imported. */
export interface CaptureEntry {
  id: string
  kind: 'nam' | 'ir'
  name: string
  gear?: 'amp' | 'amp-cab' | 'pedal'
  creator?: string
  license?: string
  url?: string // page on TONE3000
  addedAt: number
  data: ArrayBuffer
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 4)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(CAPTURES)) db.createObjectStore(CAPTURES, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(RECORDINGS)) db.createObjectStore(RECORDINGS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(PADS)) db.createObjectStore(PADS, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, store = STORE): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(store, mode).objectStore(store))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/** Runs the change, then tells the account sync which record changed. */
const noted = <T,>(p: Promise<T>, store: RecordStore, id: string) =>
  p.then((r) => {
    noteRecord(store, id)
    return r
  })

export const listSongs = () => run<SongEntry[]>('readonly', (s) => s.getAll())
export const saveSong = (e: SongEntry) => noted(run('readwrite', (s) => s.put(e)), 'songs', e.id)
export const deleteSong = (id: string) => noted(run('readwrite', (s) => s.delete(id)), 'songs', id)

export const getCapture = (id: string) => run<CaptureEntry | undefined>('readonly', (s) => s.get(id), CAPTURES)
export const listCaptures = () => run<CaptureEntry[]>('readonly', (s) => s.getAll(), CAPTURES)
export const saveCapture = (c: CaptureEntry) => noted(run('readwrite', (s) => s.put(c), CAPTURES), 'captures', c.id)

/** The user's own copy of a song, to jam along with (follows the account when signed in). */
export interface RecordingEntry {
  id: string // "title|artist", lower case
  fileName: string
  data: ArrayBuffer
  bpm: number
  firstBeat: number // seconds
  offsetMs: number // fine nudge
  beatShift: number // whole-beat nudge (which beat is "1")
}

export const recordingId = (title: string, artist: string) => `${title}|${artist}`.toLowerCase()
export const getRecording = (id: string) => run<RecordingEntry | undefined>('readonly', (s) => s.get(id), RECORDINGS)
export const saveRecording = (r: RecordingEntry) => noted(run('readwrite', (s) => s.put(r), RECORDINGS), 'recordings', r.id)
export const deleteRecording = (id: string) => noted(run('readwrite', (s) => s.delete(id), RECORDINGS), 'recordings', id)

/**
 * A Gig pad's own sound (recorded or loaded), as a 24-bit WAV. Follows the account. The same store keeps the
 * loops saved as samples (id "sample:…"), so they follow the account and its backups too.
 */
export interface PadEntry {
  id: string // the pad's number, from "0"; or "sample:…" for a saved loop
  name: string
  addedAt: number
  data: ArrayBuffer
  sec?: number // a saved loop's length
}

export const getPad = (i: number) => run<PadEntry | undefined>('readonly', (s) => s.get(String(i)), PADS)
export const savePad = (p: PadEntry) => noted(run('readwrite', (s) => s.put(p), PADS), 'pads', p.id)
export const deletePad = (i: number) => noted(run('readwrite', (s) => s.delete(String(i)), PADS), 'pads', String(i))
export const getPadEntry = (id: string) => run<PadEntry | undefined>('readonly', (s) => s.get(id), PADS)
export const deletePadEntry = (id: string) => noted(run('readwrite', (s) => s.delete(id), PADS), 'pads', id)
/** The saved loops, without their audio. */
export const listSampleEntries = () =>
  run<PadEntry[]>('readonly', (s) => s.getAll(IDBKeyRange.bound('sample:', 'sample:\uffff')), PADS).then((all) =>
    all.map(({ id, name, addedAt, sec }) => ({ id, name, addedAt, sec })),
  )

// ---- For the account sync: same stores, no change notes -------------------------------

export type AnyEntry = SongEntry | CaptureEntry | RecordingEntry | PadEntry

export const rawGet = (store: RecordStore, id: string) => run<AnyEntry | undefined>('readonly', (s) => s.get(id), store)
export const rawGetAll = (store: RecordStore) => run<AnyEntry[]>('readonly', (s) => s.getAll(), store)
export const rawKeys = (store: RecordStore) => run<IDBValidKey[]>('readonly', (s) => s.getAllKeys(), store)
export const rawPut = (store: RecordStore, entry: AnyEntry) => run('readwrite', (s) => s.put(entry), store)
export const rawDelete = (store: RecordStore, id: string) => run('readwrite', (s) => s.delete(id), store)
export const rawClear = (store: RecordStore) => run('readwrite', (s) => s.clear(), store)
