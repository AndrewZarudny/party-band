// Builds the question lists: a lesson quiz, a review round and the final check.
import { FINAL_GENS, FINAL_QUESTIONS, QUESTIONS_PER_LESSON, lessonById } from './path'
import type { Question, Rand } from './questions'
import { GENERATORS } from './questions'

export interface QuizItem {
  q: Question
  lesson: string
}

const keyOf = (q: Question) => q.prompt + '|' + (q.kind === 'choice' ? q.options[q.answer] : q.pcs.join(',') + (q.show?.map((s) => `${s.string}:${s.fret}`).join(',') ?? ''))

/** Draws `n` questions from the generators in turn, avoiding repeats where it can. */
function draw(gens: { gen: string; lesson: string }[], n: number, r: Rand): QuizItem[] {
  const out: QuizItem[] = []
  const seen = new Set<string>()
  for (let i = 0, tries = 0; out.length < n && tries < n * 30; tries++) {
    const g = gens[i % gens.length]
    const fn = GENERATORS[g.gen]
    if (!fn) {
      i++
      continue
    }
    const q = fn(r)
    const k = keyOf(q)
    if (seen.has(k) && tries < n * 20) continue
    seen.add(k)
    out.push({ q, lesson: g.lesson })
    i++
  }
  return out
}

export function lessonQuiz(id: string, r: Rand = Math.random): QuizItem[] {
  const l = lessonById(id)
  if (!l) return []
  return draw(l.gens.map((gen) => ({ gen, lesson: id })), QUESTIONS_PER_LESSON, r)
}

/** Two questions from each due lesson (at most 5 lessons, so a review stays under 5 minutes). */
export function reviewQuiz(ids: string[], r: Rand = Math.random): QuizItem[] {
  return ids.slice(0, 5).flatMap((id) => {
    const l = lessonById(id)
    return l ? draw(l.gens.map((gen) => ({ gen, lesson: id })), 2, r) : []
  })
}

export function finalQuiz(r: Rand = Math.random): QuizItem[] {
  const gens = FINAL_GENS.map((gen) => ({ gen, lesson: 'final' }))
  // Shuffle the order of lessons, then take one from each until full.
  for (let i = gens.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[gens[i], gens[j]] = [gens[j], gens[i]]
  }
  return draw(gens, FINAL_QUESTIONS, r)
}
