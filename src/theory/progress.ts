// Theory progress: lesson results, every answer (for mastery), and spaced review. Synced with the account
// (key 'theory-progress' in account/keys.ts), so it lives in .cache on the computer, not only in this browser.
import type { Skill } from './questions'
import { FINAL_ID, LESSONS, PASS } from './path'

export const THEORY_KEY = 'theory-progress'

const DAY = 86400000
/** Days until the next review, by box. A miss sends the lesson back to box 0. */
export const REVIEW_DAYS = [1, 3, 7, 14, 30, 60]
const ANSWERS_MAX = 600
const MASTERY_WINDOW = 20 // the last answers per skill that count

export interface LessonRec {
  best: number // best score, 0..1
  tries: number
  passedAt?: number // ms, first pass
  lastAt: number // ms
  box: number // review box
  due?: number // ms, next review (passed lessons only)
}

export interface Answer {
  id: string
  at: number
  skill: Skill
  ok: boolean
  lesson: string
}

export interface TheoryProgress {
  v: 1
  lessons: Record<string, LessonRec>
  answers: Answer[] // newest first
}

export const emptyTheory = (): TheoryProgress => ({ v: 1, lessons: {}, answers: [] })

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const SKILLS: Skill[] = ['notes', 'intervals', 'scales', 'keys', 'chords', 'color', 'ear']

export function parseTheory(raw: string | null): TheoryProgress {
  const p = emptyTheory()
  if (!raw) return p
  try {
    const o = JSON.parse(raw) as Record<string, unknown> | null
    if (!o || typeof o !== 'object') return p
    const ls = (o.lessons ?? {}) as Record<string, unknown>
    for (const [id, v] of Object.entries(ls)) {
      if (!v || typeof v !== 'object') continue
      const r = v as Record<string, unknown>
      p.lessons[id] = {
        best: Math.max(0, Math.min(1, num(r.best))),
        tries: Math.max(0, Math.round(num(r.tries))),
        lastAt: num(r.lastAt),
        box: Math.max(0, Math.min(REVIEW_DAYS.length - 1, Math.round(num(r.box)))),
        ...(typeof r.passedAt === 'number' ? { passedAt: r.passedAt } : {}),
        ...(typeof r.due === 'number' ? { due: r.due } : {}),
      }
    }
    if (Array.isArray(o.answers))
      for (const a of o.answers) {
        if (!a || typeof a !== 'object') continue
        const x = a as Record<string, unknown>
        if (typeof x.id !== 'string' || !SKILLS.includes(x.skill as Skill)) continue
        p.answers.push({ id: x.id, at: num(x.at), skill: x.skill as Skill, ok: x.ok === true, lesson: typeof x.lesson === 'string' ? x.lesson : '' })
      }
  } catch {
    /* unreadable: start empty */
  }
  return p
}

export function loadTheory(): TheoryProgress {
  try {
    return parseTheory(localStorage.getItem(THEORY_KEY))
  } catch {
    return emptyTheory()
  }
}

export function saveTheory(p: TheoryProgress): void {
  try {
    localStorage.setItem(THEORY_KEY, JSON.stringify(p))
  } catch {
    /* storage unavailable */
  }
}

const newId = (now: number) => `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`

/** Adds the answers of a quiz or review (newest first). */
export function addAnswers(p: TheoryProgress, xs: { skill: Skill; ok: boolean; lesson: string }[], now = Date.now()): TheoryProgress {
  const added = xs.map((x, i) => ({ id: newId(now + i), at: now + i, ...x })).reverse()
  return { ...p, answers: [...added, ...p.answers].slice(0, ANSWERS_MAX) }
}

/** A finished lesson quiz (or the final check). A first pass puts it into review, due tomorrow. */
export function recordLesson(p: TheoryProgress, id: string, score: number, now = Date.now()): TheoryProgress {
  const old = p.lessons[id]
  const passed = score >= PASS
  const rec: LessonRec = {
    best: Math.max(old?.best ?? 0, score),
    tries: (old?.tries ?? 0) + 1,
    lastAt: now,
    box: old?.box ?? 0,
    ...(old?.passedAt !== undefined ? { passedAt: old.passedAt } : passed ? { passedAt: now } : {}),
    ...(old?.due !== undefined ? { due: old.due } : passed ? { due: now + REVIEW_DAYS[0] * DAY } : {}),
  }
  return { ...p, lessons: { ...p.lessons, [id]: rec } }
}

/** A lesson's review result: all right moves it up a box (longer wait), any miss back to box 0. */
export function recordReview(p: TheoryProgress, id: string, allRight: boolean, now = Date.now()): TheoryProgress {
  const old = p.lessons[id]
  if (!old || old.passedAt === undefined) return p
  const box = allRight ? Math.min(REVIEW_DAYS.length - 1, old.box + 1) : 0
  return { ...p, lessons: { ...p.lessons, [id]: { ...old, box, lastAt: now, due: now + REVIEW_DAYS[box] * DAY } } }
}

export const isPassed = (p: TheoryProgress, id: string) => p.lessons[id]?.passedAt !== undefined

/** Lessons open in order: each one opens when the one before is passed. */
export function isOpen(p: TheoryProgress, id: string): boolean {
  if (id === FINAL_ID) return LESSONS.every((l) => isPassed(p, l.id))
  const i = LESSONS.findIndex((l) => l.id === id)
  return i <= 0 || isPassed(p, LESSONS[i - 1].id) || isPassed(p, id)
}

export function nextLesson(p: TheoryProgress): string | null {
  const l = LESSONS.find((x) => !isPassed(p, x.id))
  if (l) return l.id
  return isPassed(p, FINAL_ID) ? null : FINAL_ID
}

/** Passed lessons whose review is due, most overdue first. */
export function dueReviews(p: TheoryProgress, now = Date.now()): string[] {
  return LESSONS.filter((l) => {
    const r = p.lessons[l.id]
    return r?.passedAt !== undefined && r.due !== undefined && r.due <= now
  })
    .sort((a, b) => (p.lessons[a.id].due ?? 0) - (p.lessons[b.id].due ?? 0))
    .map((l) => l.id)
}

export interface PathStats {
  passed: number
  total: number // lessons plus the final check
  percent: number
  finalPassed: boolean
  stars: number // 0..3 per lesson, summed
  maxStars: number
}

export const starsFor = (score: number) => (score >= 1 ? 3 : score >= 0.9 ? 2 : score >= PASS ? 1 : 0)

export function pathStats(p: TheoryProgress): PathStats {
  const passed = LESSONS.filter((l) => isPassed(p, l.id)).length + (isPassed(p, FINAL_ID) ? 1 : 0)
  const total = LESSONS.length + 1
  const stars = LESSONS.reduce((n, l) => n + starsFor(p.lessons[l.id]?.best ?? 0), 0)
  return { passed, total, percent: Math.round((passed / total) * 100), finalPassed: isPassed(p, FINAL_ID), stars, maxStars: LESSONS.length * 3 }
}

export interface Mastery {
  skill: Skill
  right: number
  count: number
  percent: number | null // null until a few answers
}

/** Accuracy over the last 20 answers of each skill: the number that shows real understanding. */
export function mastery(p: TheoryProgress): Mastery[] {
  return SKILLS.map((skill) => {
    const xs = p.answers.filter((a) => a.skill === skill).slice(0, MASTERY_WINDOW)
    const right = xs.filter((a) => a.ok).length
    return { skill, right, count: xs.length, percent: xs.length >= 4 ? Math.round((right / xs.length) * 100) : null }
  })
}

export interface Week {
  answers: number
  percent: number | null
  prevPercent: number | null
  days: number // days with any theory this week
}

export function thisWeek(p: TheoryProgress, now = Date.now()): Week {
  const inRange = (a: Answer, from: number, to: number) => a.at > from && a.at <= to
  const cur = p.answers.filter((a) => inRange(a, now - 7 * DAY, now))
  const prev = p.answers.filter((a) => inRange(a, now - 14 * DAY, now - 7 * DAY))
  const pct = (xs: Answer[]) => (xs.length ? Math.round((xs.filter((a) => a.ok).length / xs.length) * 100) : null)
  const days = new Set(cur.map((a) => new Date(a.at).toDateString())).size
  return { answers: cur.length, percent: pct(cur), prevPercent: pct(prev), days }
}

/** Two copies (two browsers, or browser and account): per lesson the better result, answers combined. */
export function mergeTheoryRaw(a: string | null, b: string | null): string {
  const x = parseTheory(a)
  const y = parseTheory(b)
  const lessons: Record<string, LessonRec> = { ...y.lessons }
  for (const [id, r] of Object.entries(x.lessons)) {
    const o = lessons[id]
    if (!o) {
      lessons[id] = r
      continue
    }
    const later = r.lastAt >= o.lastAt ? r : o // review box and due follow the copy used last
    const passedAt = r.passedAt === undefined ? o.passedAt : o.passedAt === undefined ? r.passedAt : Math.min(r.passedAt, o.passedAt)
    const due = later.due ?? r.due ?? o.due
    lessons[id] = {
      best: Math.max(r.best, o.best),
      tries: Math.max(r.tries, o.tries),
      lastAt: Math.max(r.lastAt, o.lastAt),
      box: later.box,
      ...(passedAt !== undefined ? { passedAt } : {}),
      ...(due !== undefined ? { due } : {}),
    }
  }
  const seen = new Set(x.answers.map((e) => e.id))
  const answers = [...x.answers, ...y.answers.filter((e) => !seen.has(e.id))].sort((p, q) => q.at - p.at).slice(0, ANSWERS_MAX)
  return JSON.stringify({ v: 1, lessons, answers })
}

/** Percent right per day (days with at least 3 answers), oldest first: the trend line on the Theory page. */
export function dailyAccuracy(p: TheoryProgress, days = 30): { day: string; score: number }[] {
  const by = new Map<string, { ok: number; n: number }>()
  for (const a of p.answers) {
    const d = new Date(a.at)
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const c = by.get(k) ?? { ok: 0, n: 0 }
    by.set(k, { ok: c.ok + (a.ok ? 1 : 0), n: c.n + 1 })
  }
  return [...by.entries()]
    .filter(([, c]) => c.n >= 3)
    .sort((x, y) => (x[0] < y[0] ? -1 : 1))
    .slice(-days)
    .map(([day, c]) => ({ day, score: Math.round((c.ok / c.n) * 100) }))
}
