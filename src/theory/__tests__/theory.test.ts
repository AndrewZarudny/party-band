import { describe, expect, it } from 'vitest'
import { pc } from '../../music/theory'
import { above, chordNotes, keyChords, majorScale, midiAt, pcOf, signature, spellScale } from '../notes'
import { GENERATORS, fretHit } from '../questions'
import type { FretQ } from '../questions'
import { FINAL_QUESTIONS, LESSONS, QUESTIONS_PER_LESSON, UNITS } from '../path'
import { finalQuiz, lessonQuiz, reviewQuiz } from '../quiz'
import {
  REVIEW_DAYS,
  addAnswers,
  dueReviews,
  emptyTheory,
  isOpen,
  mastery,
  mergeTheoryRaw,
  nextLesson,
  parseTheory,
  pathStats,
  recordLesson,
  recordReview,
} from '../progress'
import { isMergeKey, mergeValues } from '../../account/merge'
import { isSyncedKey } from '../../account/keys'

function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const DAY = 86400000

describe('note spelling', () => {
  it('spells major scales by letter', () => {
    expect(majorScale('C').join(' ')).toBe('C D E F G A B')
    expect(majorScale('F').join(' ')).toBe('F G A Bb C D E')
    expect(majorScale('E').join(' ')).toBe('E F# G# A B C# D#')
    expect(majorScale('Eb').join(' ')).toBe('Eb F G Ab Bb C D')
    expect(spellScale('D', [0, 2, 4, 6, 7, 9, 11]).join(' ')).toBe('D E F# G# A B C#')
  })
  it('counts key signatures', () => {
    expect(signature('C')).toBe(0)
    expect(signature('D')).toBe(2)
    expect(signature('B')).toBe(5)
    expect(signature('Bb')).toBe(-2)
    expect(signature('Ab')).toBe(-4)
  })
  it('builds the chords of a key and spells chords', () => {
    expect(keyChords('G')).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim'])
    expect(chordNotes('A', 'm')).toEqual(['A', 'C', 'E'])
    expect(chordNotes('D', 'sus2')).toEqual(['D', 'E', 'A'])
    expect(chordNotes('C', 'maj7')).toEqual(['C', 'E', 'G', 'B'])
    expect(chordNotes('E', '')).toEqual(['E', 'G#', 'B'])
    expect(above('A', 3)).toBe('C')
    expect(pcOf('Bb')).toBe(10)
  })
})

describe('question generators', () => {
  for (const [name, gen] of Object.entries(GENERATORS)) {
    it(`${name} makes answerable questions`, () => {
      for (let seed = 1; seed <= 150; seed++) {
        const q = gen(seeded(seed * 7919))
        expect(q.prompt.length).toBeGreaterThan(5)
        expect(q.why.length).toBeGreaterThan(5)
        if (q.kind === 'choice') {
          expect(q.options.length).toBeGreaterThanOrEqual(2)
          expect(new Set(q.options).size).toBe(q.options.length)
          expect(q.answer).toBeGreaterThanOrEqual(0)
          expect(q.answer).toBeLessThan(q.options.length)
        } else {
          // Every required note can be tapped somewhere in the allowed area.
          const reach = new Set<number>()
          for (const s of q.strings ?? [0, 1, 2, 3, 4, 5])
            for (let f = q.from; f <= q.to; f++) {
              const i = fretHit(q, midiAt(s, f), s, f)
              if (i !== null) reach.add(i)
            }
          expect(reach.size).toBe(q.pcs.length)
        }
      }
    })
  }

  it('checks the right answer of a few known questions', () => {
    const r = seeded(3)
    for (let i = 0; i < 100; i++) {
      const q = GENERATORS.chordInKey(r)
      if (q.kind !== 'choice') continue
      const m = /In (\w+) major, what is the (\S+) chord/.exec(q.prompt)!
      const deg = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'].indexOf(m[2])
      expect(q.options[q.answer]).toBe(keyChords(m[1])[deg])
    }
  })

  it('accepts only the exact octave for octave questions', () => {
    const q = GENERATORS.octaveShape(seeded(9)) as FretQ
    const root = midiAt(q.show![0].string, q.show![0].fret)
    expect(fretHit(q, root + 12)).not.toBeNull()
    expect(fretHit(q, root)).toBeNull()
    expect(fretHit(q, root + 24)).toBeNull()
    expect(pc(root + 12)).toBe(q.pcs[0])
  })
})

describe('quizzes', () => {
  it('every lesson has a full quiz and learn cards', () => {
    expect(UNITS.length).toBe(6)
    for (const l of LESSONS) {
      expect(l.learn.length).toBeGreaterThan(0)
      for (const g of l.gens) expect(GENERATORS[g]).toBeDefined()
      expect(lessonQuiz(l.id, seeded(1)).length).toBe(QUESTIONS_PER_LESSON)
    }
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length)
  })
  it('final and review sizes', () => {
    expect(finalQuiz(seeded(2)).length).toBe(FINAL_QUESTIONS)
    expect(reviewQuiz(['alphabet', 'triads'], seeded(4)).length).toBe(4)
    expect(reviewQuiz(LESSONS.map((l) => l.id), seeded(4)).length).toBe(10)
  })
})

describe('progress', () => {
  const t0 = Date.UTC(2026, 11, 13, 12)
  it('opens lessons in order and counts the path', () => {
    let p = emptyTheory()
    expect(isOpen(p, LESSONS[0].id)).toBe(true)
    expect(isOpen(p, LESSONS[1].id)).toBe(false)
    p = recordLesson(p, LESSONS[0].id, 0.75, t0)
    expect(isOpen(p, LESSONS[1].id)).toBe(false)
    p = recordLesson(p, LESSONS[0].id, 0.875, t0 + 1000)
    expect(isOpen(p, LESSONS[1].id)).toBe(true)
    expect(nextLesson(p)).toBe(LESSONS[1].id)
    expect(pathStats(p).passed).toBe(1)
    expect(pathStats(p).total).toBe(LESSONS.length + 1)
    expect(p.lessons[LESSONS[0].id].tries).toBe(2)
    expect(p.lessons[LESSONS[0].id].due).toBe(t0 + 1000 + DAY)
  })
  it('spaces reviews out and resets on a miss', () => {
    let p = recordLesson(emptyTheory(), 'alphabet', 1, t0)
    expect(dueReviews(p, t0 + DAY / 2)).toEqual([])
    expect(dueReviews(p, t0 + DAY)).toEqual(['alphabet'])
    p = recordReview(p, 'alphabet', true, t0 + DAY)
    expect(p.lessons.alphabet.box).toBe(1)
    expect(p.lessons.alphabet.due).toBe(t0 + DAY + REVIEW_DAYS[1] * DAY)
    p = recordReview(p, 'alphabet', false, t0 + 5 * DAY)
    expect(p.lessons.alphabet.box).toBe(0)
    expect(p.lessons.alphabet.due).toBe(t0 + 6 * DAY)
  })
  it('measures mastery from recent answers', () => {
    let p = emptyTheory()
    p = addAnswers(p, [
      { skill: 'notes', ok: true, lesson: 'alphabet' },
      { skill: 'notes', ok: true, lesson: 'alphabet' },
      { skill: 'notes', ok: false, lesson: 'alphabet' },
      { skill: 'notes', ok: true, lesson: 'alphabet' },
    ], t0)
    const notes = mastery(p).find((m) => m.skill === 'notes')!
    expect(notes.percent).toBe(75)
    expect(mastery(p).find((m) => m.skill === 'chords')!.percent).toBeNull()
  })
  it('merges two copies without losing a pass or an answer', () => {
    const a = addAnswers(recordLesson(emptyTheory(), 'alphabet', 1, t0), [{ skill: 'notes', ok: true, lesson: 'alphabet' }], t0)
    const b = addAnswers(recordLesson(emptyTheory(), 'alphabet', 0.5, t0 + 10), [{ skill: 'notes', ok: false, lesson: 'alphabet' }], t0 + 10)
    const m = parseTheory(mergeTheoryRaw(JSON.stringify(a), JSON.stringify(b)))
    expect(m.lessons.alphabet.best).toBe(1)
    expect(m.lessons.alphabet.passedAt).toBe(t0)
    expect(m.answers.length).toBe(2)
    expect(parseTheory(mergeTheoryRaw(JSON.stringify(b), JSON.stringify(a)))).toEqual(m)
  })
  it('follows the account', () => {
    expect(isSyncedKey('theory-progress')).toBe(true)
    expect(isMergeKey('theory-progress')).toBe(true)
    expect(JSON.parse(mergeValues('theory-progress', null, null)!).v).toBe(1)
  })
})

describe('wrong-note questions', () => {
  it('the odd note is really outside the key', () => {
    const r = seeded(11)
    for (let i = 0; i < 200; i++) {
      const q = GENERATORS.wrongNoteInScale(r)
      if (q.kind !== 'choice') continue
      const key = /NOT in (\S+) major/.exec(q.prompt)![1]
      const pcs = majorScale(key).map(pcOf)
      expect(pcs).not.toContain(pcOf(q.options[q.answer]))
      q.options.filter((_, n) => n !== q.answer).forEach((o) => expect(pcs).toContain(pcOf(o)))
    }
  })
})
