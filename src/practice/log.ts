// Counts practice time: one tick a second while the tab is visible. A second counts once, for the most specific
// thing running (kind.ts): a lesson (counting in or playing), a song playing, the jam clock running, or else the
// guitar being played, under the tab it is played on (Gig, Tone builder, Theory, else "Just playing"). A Theory
// lesson that is open counts while the player is clicking through it. Seconds gather in memory and are added to
// this browser's bucket in storage every 15 seconds and when the page goes away.
import { engine } from '../audio/engine'
import { onMicInput } from '../lessons/source'
import { onSignOut, practiceTab, practisingNow } from '../account/activity'
import type { PracticeKind, Secs } from './data'
import { DEVICE_KEY, EARLY_HOUR, KINDS, PRACTICE_KEY, dayKey, parseLog, prune, totalsOf, zero } from './data'
import { pickKind } from './kind'

const NOISE_RMS = 0.004 // above string noise and hum, below a softly picked note
const IDLE_MS = 10000
// On a microphone, level alone would count talking and the TV: it takes played notes (the note tracker's starts,
// which need a steady pitch) to count, at least this many in the last IDLE_MS.
const MIC_NOTES = 3
const INPUT_IDLE_MS = 120000 // Theory reading counts while a click or key came in the last 2 minutes
const SAVE_MS = 15000
// Two windows of this browser can both be visible: only the one holding this lease counts a second.
const LEASE_KEY = 'fretwise-practice-tab'
const LEASE_MS = 2500

let started = false
let stopped = false // signing out: nothing more is written
let lastSound = -Infinity
let noteTimes: number[] = [] // note starts heard lately (performance.now())
let lastInput = -Infinity
let pending: Record<string, Secs> = {}
let pendingEarly: Record<string, number> = {} // seconds before EARLY_HOUR, per calendar day
let pendingCount = 0
let lastSave = 0
const tabId = Math.random().toString(36).slice(2, 10)
const listeners = new Set<() => void>()

/** The guitar was played in the last IDLE_MS: on the cable by level or notes, on a microphone by notes only. */
function playingNow(): boolean {
  if (!engine.running) return false
  const now = performance.now()
  noteTimes = noteTimes.filter((t) => now - t < IDLE_MS)
  // On the cable, sound above the noise floor or any played note (a quiet input level still tracks notes).
  if (!onMicInput()) return now - lastSound < IDLE_MS || noteTimes.length > 0
  return noteTimes.length >= MIC_NOTES
}

function kindNow(): PracticeKind | null {
  return pickKind({
    visible: document.visibilityState === 'visible',
    held: practisingNow(),
    tab: practiceTab(),
    playing: playingNow(),
    activeRecently: performance.now() - lastInput < INPUT_IDLE_MS,
  })
}

/** True when this tab counts this second: it has focus, or no other tab counted lately. */
function holdLease(): boolean {
  try {
    const now = Date.now()
    if (!document.hasFocus()) {
      const [id, t] = (localStorage.getItem(LEASE_KEY) ?? '').split(':')
      if (id && id !== tabId && now - Number(t) < LEASE_MS) return false
    }
    localStorage.setItem(LEASE_KEY, `${tabId}:${now}`)
  } catch {
    /* storage unavailable: count here */
  }
  return true
}

function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) {
      id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
      localStorage.setItem(DEVICE_KEY, id)
    }
    return id
  } catch {
    return 'here'
  }
}

function readRaw(): string | null {
  try {
    return localStorage.getItem(PRACTICE_KEY)
  } catch {
    return null
  }
}

/** Adds the gathered seconds to what storage holds now (it may have changed: sync, another tab). */
function save() {
  lastSave = Date.now()
  if (!pendingCount || stopped) return
  const log = parseLog(readRaw())
  const id = deviceId()
  const dev = (log.devices[id] ??= { days: {}, before: zero(), upto: '' })
  for (const [day, s] of Object.entries(pending)) {
    const cur = dev.days[day] ?? zero()
    dev.days[day] = cur.map((x, i) => x + s[i])
  }
  for (const [day, n] of Object.entries(pendingEarly)) {
    dev.early ??= {}
    dev.early[day] = (dev.early[day] ?? 0) + n
  }
  try {
    localStorage.setItem(PRACTICE_KEY, JSON.stringify(prune(log, new Date())))
    pending = {}
    pendingEarly = {}
    pendingCount = 0
  } catch {
    /* storage full or blocked: keep counting in memory */
  }
}

function tick() {
  if (stopped) return
  const k = kindNow()
  if (k && holdLease()) {
    const t = new Date()
    const day = dayKey(t)
    const s = (pending[day] ??= zero())
    s[KINDS.indexOf(k)]++
    if (t.getHours() < EARLY_HOUR) pendingEarly[day] = (pendingEarly[day] ?? 0) + 1
    pendingCount++
    snapshot = null
    listeners.forEach((fn) => fn())
  }
  if (Date.now() - lastSave >= SAVE_MS) save()
}

/** Starts the counter once, after the account's data is in place. */
export function startPracticeLog(): void {
  if (started) return
  started = true
  lastSave = Date.now()
  engine.level.on((rms) => {
    if (rms > NOISE_RMS) lastSound = performance.now()
  })
  engine.notes.on(() => {
    noteTimes.push(performance.now())
    if (noteTimes.length > 50) noteTimes = noteTimes.slice(-20)
  })
  const touched = () => void (lastInput = performance.now())
  for (const ev of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(ev, touched, { capture: true, passive: true })
  window.setInterval(tick, 1000)
  onSignOut({
    save,
    stop: () => {
      stopped = true
      pending = {}
      pendingEarly = {}
      pendingCount = 0
    },
  })
  window.addEventListener('pagehide', save)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save()
  })
  // Another tab or a pull changed the stored log.
  window.addEventListener('storage', (ev) => {
    if (ev.key !== PRACTICE_KEY && ev.key !== null) return
    snapshot = null
    listeners.forEach((fn) => fn())
  })
}

export interface PracticeSnapshot {
  days: Map<string, Secs> // every browser, plus seconds not saved yet
  early: Map<string, number> // per calendar day, the seconds before EARLY_HOUR
  before: Secs
  today: Date
}

let snapshot: PracticeSnapshot | null = null
let snapshotRaw: string | null = null

/** For useSyncExternalStore: the same object until something changes. */
export function getPracticeSnapshot(): PracticeSnapshot {
  const raw = readRaw()
  if (snapshot && raw === snapshotRaw && dayKey(snapshot.today) === dayKey(new Date())) return snapshot
  const t = totalsOf(parseLog(raw))
  for (const [day, s] of Object.entries(pending)) {
    const cur = t.days.get(day) ?? zero()
    t.days.set(
      day,
      cur.map((x, i) => x + s[i]),
    )
  }
  for (const [day, n] of Object.entries(pendingEarly)) t.early.set(day, (t.early.get(day) ?? 0) + n)
  snapshot = { ...t, today: new Date() }
  snapshotRaw = raw
  return snapshot
}

export function subscribePractice(fn: () => void): () => void {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
