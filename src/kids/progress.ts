// Kids mode progress: its own record under its own key, never mixed with the grown-up's lessons, skills or practice log.
// Synced with the account (key 'kids-progress' in account/keys.ts), so it is saved in .cache and backed up too.
import { KID_LESSONS, PLANETS } from './lessons'

export const KIDS_KEY = 'kids-progress'
const DAYS_MAX = 400

export interface KidRec {
  stars: number // best, 1..3
  tries: number
  firstAt: number // ms, first finish
  lastAt: number // ms
}

export interface KidsProgress {
  v: 1
  name: string // typed in on the first visit
  setAt: number // when the name or a setting last changed
  voice: boolean // read the words aloud
  openAll: boolean // a grown-up opened every lesson
  lessons: Record<string, KidRec>
  days: Record<string, number> // seconds played per day, 'YYYY-MM-DD'
}

export const emptyKids = (): KidsProgress => ({ v: 1, name: '', setAt: 0, voice: false, openAll: false, lessons: {}, days: {} })

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
export const cleanName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 20)

export function parseKids(raw: string | null): KidsProgress {
  const p = emptyKids()
  if (!raw) return p
  try {
    const o = JSON.parse(raw) as Record<string, unknown> | null
    if (!o || typeof o !== 'object') return p
    if (typeof o.name === 'string') p.name = cleanName(o.name)
    p.setAt = num(o.setAt)
    p.voice = o.voice === true
    p.openAll = o.openAll === true
    for (const [id, v] of Object.entries((o.lessons ?? {}) as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue
      const r = v as Record<string, unknown>
      p.lessons[id] = { stars: Math.max(1, Math.min(3, Math.round(num(r.stars, 1)))), tries: Math.max(1, Math.round(num(r.tries, 1))), firstAt: num(r.firstAt), lastAt: num(r.lastAt) }
    }
    for (const [d, s] of Object.entries((o.days ?? {}) as Record<string, unknown>)) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && num(s) > 0) p.days[d] = num(s)
  } catch {
    /* unreadable: start empty */
  }
  return p
}

export function loadKids(): KidsProgress {
  try {
    return parseKids(localStorage.getItem(KIDS_KEY))
  } catch {
    return emptyKids()
  }
}

/** Changes what is stored now (another window may have written since) and returns the result. */
export function updateKids(fn: (p: KidsProgress) => KidsProgress): KidsProgress {
  const next = fn(loadKids())
  try {
    localStorage.setItem(KIDS_KEY, JSON.stringify(next))
  } catch {
    /* storage unavailable */
  }
  return next
}

/** Finishing always earns a star; a lesson never fails. `scores`: 0..1 per step. */
export function starsFor(scores: number[]): number {
  if (!scores.length) return 1
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length
  return mean >= 0.85 ? 3 : mean >= 0.55 ? 2 : 1
}

/** How well a wait-for-you step went: up to a third of the notes missed is still full marks. */
export function waitScore(targets: number, misses: number): number {
  if (!targets) return 1
  return Math.max(0.4, Math.min(1, 1.3 - misses / targets))
}

export function recordKid(p: KidsProgress, id: string, stars: number, now = Date.now()): KidsProgress {
  const o = p.lessons[id]
  return { ...p, lessons: { ...p.lessons, [id]: { stars: Math.max(o?.stars ?? 0, stars), tries: (o?.tries ?? 0) + 1, firstAt: o?.firstAt ?? now, lastAt: now } } }
}

export const kidDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function addKidSeconds(p: KidsProgress, sec: number, now = new Date()): KidsProgress {
  const k = kidDay(now)
  const days = { ...p.days, [k]: (p.days[k] ?? 0) + sec }
  for (const old of Object.keys(days).sort().slice(0, -DAYS_MAX)) delete days[old]
  return { ...p, days }
}

export const isDone = (p: KidsProgress, id: string) => p.lessons[id] !== undefined

/** A lesson opens when the one before it is done (or when a grown-up opened them all). */
export function isOpen(p: KidsProgress, id: string): boolean {
  if (p.openAll || isDone(p, id)) return true
  const i = KID_LESSONS.findIndex((l) => l.id === id)
  return i === 0 || (i > 0 && isDone(p, KID_LESSONS[i - 1].id))
}

export const nextKidLesson = (p: KidsProgress): string | null => KID_LESSONS.find((l) => !isDone(p, l.id))?.id ?? null
export const totalStars = (p: KidsProgress) => KID_LESSONS.reduce((n, l) => n + (p.lessons[l.id]?.stars ?? 0), 0)
export const hasSticker = (p: KidsProgress, planet: string) => PLANETS.find((x) => x.id === planet)?.lessons.every((l) => isDone(p, l.id)) ?? false

/** The last 7 days, today last. */
export function kidWeek(p: KidsProgress, now = new Date()): { day: string; sec: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = kidDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i))
    return { day, sec: p.days[day] ?? 0 }
  })
}

/** Two copies (two browsers, or browser and account): nothing earned on either side is lost. */
export function mergeKidsRaw(a: string | null, b: string | null): string {
  const x = parseKids(a)
  const y = parseKids(b)
  const set = x.setAt >= y.setAt ? x : y
  const lessons = { ...y.lessons }
  for (const [id, r] of Object.entries(x.lessons)) {
    const o = lessons[id]
    lessons[id] = o ? { stars: Math.max(r.stars, o.stars), tries: Math.max(r.tries, o.tries), firstAt: Math.min(r.firstAt, o.firstAt), lastAt: Math.max(r.lastAt, o.lastAt) } : r
  }
  const days = { ...y.days }
  for (const [d, s] of Object.entries(x.days)) days[d] = Math.max(s, days[d] ?? 0)
  return JSON.stringify({ v: 1, name: set.name || x.name || y.name, setAt: set.setAt, voice: set.voice, openAll: set.openAll, lessons, days })
}
