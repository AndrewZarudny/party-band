// The Theory tab: a learning path of short interactive lessons, with clear progress, saved to the account.
import { useEffect, useState, useSyncExternalStore } from 'react'
import '../lessons/lessons.css'
import '../skills/skills.css'
import '../theory/ui/theory.css'
import type { Marker } from '../components/Fretboard'
import { Fretboard } from '../components/Fretboard'
import { TrendChart } from '../skills/ui/Common'
import { FINAL_ID, FINAL_QUESTIONS, GOAL, LESSONS, PASS, QUESTIONS_PER_LESSON, UNITS, lessonById } from '../theory/path'
import type { TheoryLesson } from '../theory/path'
import { SKILL_LABEL } from '../theory/questions'
import type { QuizItem } from '../theory/quiz'
import { finalQuiz, lessonQuiz, reviewQuiz } from '../theory/quiz'
import {
  THEORY_KEY,
  addAnswers,
  dailyAccuracy,
  dueReviews,
  isOpen,
  isPassed,
  loadTheory,
  mastery,
  nextLesson,
  pathStats,
  recordLesson,
  recordReview,
  saveTheory,
  starsFor,
  thisWeek,
} from '../theory/progress'
import type { TheoryProgress } from '../theory/progress'
import type { QuizAnswer } from '../theory/ui/Quiz'
import { Quiz } from '../theory/ui/Quiz'
import { playNotes } from '../theory/ui/sound'
import { practice } from '../account/activity'
import { KINDS, daysBefore, dayKey } from '../practice/data'
import { getPracticeSnapshot, subscribePractice } from '../practice/log'
import { fmtDuration } from '../practice/stats'
import { Icon } from '../components/Icon'

type Screen =
  | { at: 'home' }
  | { at: 'learn'; id: string }
  | { at: 'quiz'; kind: 'lesson' | 'review' | 'final'; id: string; items: QuizItem[] }
  | { at: 'done'; kind: 'lesson' | 'review' | 'final'; id: string; answers: QuizAnswer[]; before: TheoryProgress }

const titleOf = (id: string) => (id === FINAL_ID ? 'Final check' : (lessonById(id)?.title ?? id))

export function TheoryMode() {
  const [p, setP] = useState<TheoryProgress>(loadTheory)
  const [screen, setScreen] = useState<Screen>({ at: 'home' })
  // An open lesson, quiz or result is practice time (while the player is at it: practice/kind.ts).
  const working = screen.at !== 'home'
  useEffect(() => practice('theory', working), [working])

  // The account may bring a newer copy (another browser, or the first sign-in): read it again.
  useEffect(() => {
    const on = (ev: StorageEvent) => {
      if (ev.key === null || ev.key === THEORY_KEY) setP(loadTheory())
    }
    const fresh = () => setP(loadTheory())
    window.addEventListener('storage', on)
    window.addEventListener('focus', fresh)
    return () => {
      window.removeEventListener('storage', on)
      window.removeEventListener('focus', fresh)
    }
  }, [])

  const home = () => {
    setP(loadTheory())
    setScreen({ at: 'home' })
    window.scrollTo({ top: 0 })
  }
  const learn = (id: string) => {
    if (id === FINAL_ID) startQuiz('final', id)
    else setScreen({ at: 'learn', id })
    window.scrollTo({ top: 0 })
  }
  const startQuiz = (kind: 'lesson' | 'review' | 'final', id: string) => {
    const items = kind === 'final' ? finalQuiz() : kind === 'review' ? reviewQuiz(dueReviews(loadTheory())) : lessonQuiz(id)
    if (!items.length) return
    setScreen({ at: 'quiz', kind, id, items })
  }

  const finish = (kind: 'lesson' | 'review' | 'final', id: string, answers: QuizAnswer[]) => {
    const before = loadTheory()
    let next = addAnswers(
      before,
      answers.map((a) => ({ skill: a.item.q.skill, ok: a.ok, lesson: a.item.lesson })),
    )
    if (kind === 'review') {
      const ids = [...new Set(answers.map((a) => a.item.lesson))]
      for (const lid of ids) next = recordReview(next, lid, answers.filter((a) => a.item.lesson === lid).every((a) => a.ok))
    } else {
      const score = answers.length ? answers.filter((a) => a.ok).length / answers.length : 0
      next = recordLesson(next, id, score)
    }
    saveTheory(next)
    setP(next)
    setScreen({ at: 'done', kind, id, answers, before })
  }

  let body
  if (screen.at === 'learn') {
    const l = lessonById(screen.id)
    body = l ? <Learn lesson={l} onQuiz={() => startQuiz('lesson', l.id)} onBack={home} /> : null
  } else if (screen.at === 'quiz') {
    const title = screen.kind === 'review' ? 'Review' : titleOf(screen.id)
    body = <Quiz title={title} items={screen.items} onDone={(a) => finish(screen.kind, screen.id, a)} onQuit={home} />
  } else if (screen.at === 'done') {
    body = <Done s={screen} p={p} onHome={home} onLearn={learn} onAgain={() => startQuiz(screen.kind, screen.id)} />
  } else {
    body = <Home p={p} onOpen={learn} onReview={() => startQuiz('review', 'review')} />
  }
  return <div className="lessons theory">{body}</div>
}

function Home({ p, onOpen, onReview }: { p: TheoryProgress; onOpen: (id: string) => void; onReview: () => void }) {
  const [now] = useState(() => Date.now()) // Home remounts on every return, so this is fresh enough
  const st = pathStats(p)
  const nxt = nextLesson(p)
  const due = dueReviews(p, now)
  const wk = thisWeek(p, now)
  const ms = mastery(p)
  const trend = dailyAccuracy(p)
  const snap = useSyncExternalStore(subscribePractice, getPracticeSnapshot)
  const ti = KINDS.indexOf('theory')
  let theoryWeekSec = 0
  for (let i = 0; i < 7; i++) theoryWeekSec += snap.days.get(dayKey(daysBefore(snap.today, i)))?.[ti] ?? 0
  return (
    <section className="th-home">
      <header className="th-hero ls-panel">
        <div className="th-hero-text">
          <h2 className="ls-display">Music theory</h2>
          <p className="th-goal">
            <b>Goal:</b> {GOAL}
          </p>
          <p className="ls-muted">
            {UNITS.length} units, {LESSONS.length} lessons of about 5 minutes, then a final check. Pass a lesson with {Math.round(PASS * 100)}% or more; passed lessons come back for short reviews so they stick.
          </p>
        </div>
        <div className="th-meter" aria-label={`${st.passed} of ${st.total} steps done`}>
          <p className="th-meter-num ls-num">
            {st.passed}
            <span className="ls-muted">/{st.total}</span>
          </p>
          <div className="ls-bar">
            <span style={{ transform: `scaleX(${st.passed / st.total})` }} />
          </div>
          <p className="ls-muted ls-num">
            {st.percent}% of the path · {st.stars}/{st.maxStars} stars
          </p>
        </div>
      </header>

      <div className="th-actions">
        {nxt ? (
          <button className="ls-btn primary big" onClick={() => onOpen(nxt)} autoFocus>
            {st.passed === 0 ? 'Start' : 'Continue'}: {titleOf(nxt)}
          </button>
        ) : (
          <p className="th-reached">Goal reached: you passed the final check.</p>
        )}
        {due.length > 0 && (
          <button className="ls-btn big" onClick={onReview}>
            Review {due.length} lesson{due.length > 1 ? 's' : ''} ({Math.min(5, due.length) * 2} questions)
          </button>
        )}
      </div>

      <div className="th-stats">
        <section className="ls-panel th-mastery" aria-labelledby="th-m-h">
          <h3 id="th-m-h">Mastery</h3>
          <p className="ls-muted">Right answers out of your last 20 in each area.</p>
          <ul>
            {ms.map((m) => (
              <li key={m.skill}>
                <span>{SKILL_LABEL[m.skill]}</span>
                <div className="ls-bar thin" aria-hidden>
                  <span style={{ transform: `scaleX(${(m.percent ?? 0) / 100})` }} />
                </div>
                <span className="ls-num th-m-val">{m.percent === null ? (m.count ? `${m.count} answers` : 'not yet') : `${m.percent}%`}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="ls-panel th-week" aria-labelledby="th-w-h">
          <h3 id="th-w-h">This week</h3>
          <p className="ls-num">
            {wk.answers} answers on {wk.days} day{wk.days === 1 ? '' : 's'}
            {wk.percent !== null && `, ${wk.percent}% right`}
            {wk.percent !== null && wk.prevPercent !== null && (
              <span className="ls-muted">
                {' '}
                ({wk.percent >= wk.prevPercent ? 'up' : 'down'} from {wk.prevPercent}%)
              </span>
            )}
          </p>
          <p className="ls-muted ls-num">{fmtDuration(theoryWeekSec)} on Theory in the last 7 days, from the practice log.</p>
          <TrendChart points={trend} unit="%" label="Percent right per day" />
        </section>
      </div>

      <ol className="th-units">
        {UNITS.map((u, ui) => {
          const done = u.lessons.filter((l) => isPassed(p, l.id)).length
          return (
            <li key={u.id} className="ls-panel th-unit">
              <header>
                <h3>
                  <span className="ls-muted ls-num">Unit {ui + 1}</span> {u.title}
                </h3>
                <span className="ls-num ls-muted">
                  {done}/{u.lessons.length}
                </span>
              </header>
              <p className="ls-muted">{u.why}</p>
              <ul className="th-lessons">
                {u.lessons.map((l) => (
                  <LessonRow key={l.id} id={l.id} title={l.title} goal={l.goal} p={p} now={now} onOpen={onOpen} />
                ))}
              </ul>
            </li>
          )
        })}
        <li className="ls-panel th-unit th-final">
          <header>
            <h3>Final check</h3>
          </header>
          <p className="ls-muted">
            {FINAL_QUESTIONS} questions from every unit. Pass it and the goal is reached.
          </p>
          <ul className="th-lessons">
            <LessonRow id={FINAL_ID} title="Final check" goal={GOAL} p={p} now={now} onOpen={onOpen} />
          </ul>
        </li>
      </ol>
    </section>
  )
}

function LessonRow({ id, title, goal, p, now, onOpen }: { id: string; title: string; goal: string; p: TheoryProgress; now: number; onOpen: (id: string) => void }) {
  const r = p.lessons[id]
  const open = isOpen(p, id)
  const passed = isPassed(p, id)
  const due = r?.due !== undefined && r.due <= now
  const stars = starsFor(r?.best ?? 0)
  return (
    <li>
      <button className={`th-lesson${passed ? ' passed' : ''}`} disabled={!open} onClick={() => onOpen(id)}>
        <span className="th-lesson-mark" aria-hidden>
          {passed ? '✓' : open ? '○' : <Icon name="lock" />}
        </span>
        <span className="th-lesson-text">
          <b>{title}</b>
          <span className="ls-muted">{open ? goal : 'Opens when the lesson before is passed.'}</span>
        </span>
        <span className="th-lesson-score ls-num">
          {r ? `${Math.round(r.best * 100)}%` : ''}
          {passed && (
            <span className="th-stars" aria-label={`${stars} of 3 stars`}>
              {'★'.repeat(stars)}
              {'☆'.repeat(3 - stars)}
            </span>
          )}
          {due && <span className="th-due">review due</span>}
        </span>
      </button>
    </li>
  )
}

function Learn({ lesson, onQuiz, onBack }: { lesson: TheoryLesson; onQuiz: () => void; onBack: () => void }) {
  return (
    <section className="ls-panel th-learn" aria-labelledby="th-l-h">
      <header className="th-quiz-head">
        <button className="ls-btn ghost small" onClick={onBack}>
          Back
        </button>
        <div>
          <h2 id="th-l-h" className="ls-display">
            {lesson.title}
          </h2>
          <p className="ls-muted">{lesson.goal}</p>
        </div>
      </header>
      <ol className="th-cards">
        {lesson.learn.map((c, i) => {
          const markers: Marker[] = (c.board?.spots ?? []).map((s) => ({ string: s.string, fret: s.fret, kind: s.kind === 'target' ? 'chord' : (s.kind ?? 'scale'), label: s.label }))
          return (
            <li key={i} className="th-card">
              <p>{c.text}</p>
              {c.board && (
                <div className="th-board">
                  <Fretboard markers={markers} maxFret={Math.max(5, c.board.to ?? 12)} onPick={(s, f) => void playNotes([[40, 45, 50, 55, 59, 64][s] + f])} />
                </div>
              )}
              {c.sound && (
                <button className="ls-btn small" onClick={() => c.sound && void playNotes(c.sound.midis, c.sound.together)}>
                  <Icon name="play" /> {c.sound.label}
                </button>
              )}
            </li>
          )
        })}
      </ol>
      <p className="ls-muted">Tap any spot on these fretboards to hear it.</p>
      <div className="th-actions">
        <button className="ls-btn primary big" onClick={onQuiz}>
          Start the quiz ({QUESTIONS_PER_LESSON} questions)
        </button>
      </div>
    </section>
  )
}

function Done({
  s,
  p,
  onHome,
  onLearn,
  onAgain,
}: {
  s: Extract<Screen, { at: 'done' }>
  p: TheoryProgress
  onHome: () => void
  onLearn: (id: string) => void
  onAgain: () => void
}) {
  const right = s.answers.filter((a) => a.ok).length
  const score = s.answers.length ? right / s.answers.length : 0
  const passed = score >= PASS
  const firstPass = s.kind !== 'review' && passed && !isPassed(s.before, s.id)
  const nxt = nextLesson(p)
  const misses = s.answers.filter((a) => !a.ok)
  const before = pathStats(s.before)
  const after = pathStats(p)
  let headline: string
  if (s.kind === 'review') headline = `Review: ${right} of ${s.answers.length} right`
  else if (s.kind === 'final') headline = passed ? 'Final check passed. Goal reached.' : `Final check: ${right} of ${s.answers.length}. ${Math.ceil(PASS * s.answers.length)} needed.`
  else headline = passed ? `Passed: ${right} of ${s.answers.length}` : `${right} of ${s.answers.length}: ${Math.ceil(PASS * s.answers.length)} needed to pass`
  return (
    <section className="ls-panel th-done" aria-live="polite">
      <p className="ls-display th-done-head" tabIndex={-1}>
        {headline}
      </p>
      {s.kind !== 'review' && passed && <p className="th-stars big">{'★'.repeat(starsFor(score)) + '☆'.repeat(3 - starsFor(score))}</p>}
      <dl className="sk-lines">
        <div>
          <dt className="ls-muted">Path</dt>
          <dd className="ls-num">
            {after.passed}/{after.total} ({after.percent}%){after.passed > before.passed ? ` · +${after.passed - before.passed}` : ''}
          </dd>
        </div>
        {firstPass && s.kind === 'lesson' && (
          <div>
            <dt className="ls-muted">Review</dt>
            <dd>tomorrow, then after 3, 7, 14 days…</dd>
          </div>
        )}
        {s.kind === 'review' && (
          <div>
            <dt className="ls-muted">Next reviews</dt>
            <dd>All right moves a lesson further out; a miss brings it back tomorrow.</dd>
          </div>
        )}
      </dl>
      {misses.length > 0 && (
        <details className="th-misses" open={!passed}>
          <summary>What to look at again ({misses.length})</summary>
          <ul>
            {misses.map((m, i) => (
              <li key={i}>
                <b>{m.item.q.prompt}</b> <span className="ls-muted">{m.item.q.why}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="sk-actions">
        {s.kind === 'lesson' && passed && nxt && (
          <button className="ls-btn primary" onClick={() => onLearn(nxt)} autoFocus>
            Next: {titleOf(nxt)}
          </button>
        )}
        {!passed && s.kind === 'lesson' && (
          <button className="ls-btn" onClick={() => onLearn(s.id)}>
            Read the lesson again
          </button>
        )}
        {s.kind !== 'review' && (
          <button className={`ls-btn${passed ? '' : ' primary'}`} onClick={onAgain} autoFocus={!passed}>
            Try again
          </button>
        )}
        <button className={`ls-btn${s.kind === 'review' ? ' primary' : ' ghost'}`} onClick={onHome} autoFocus={s.kind === 'review'}>
          Back to the path
        </button>
      </div>
    </section>
  )
}
