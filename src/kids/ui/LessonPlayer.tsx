// Kids mode: one lesson, step by step, with Pick talking the child through it.
import { useCallback, useEffect, useState } from 'react'
import type { KidInput } from '../input'
import type { KidLesson, Step } from '../lessons'
import { hush, readAloud } from '../sound'
import type { Mood } from './Art'
import { Pick } from './Art'
import type { StepProps } from './Steps'
import { BeatStep, CheckStep, ChordStep, EarStep, FingerStep, NotesStep, PartStep, SayStep } from './Steps'

const SKIP_SCORE = 0.3
const LISTENS: Step['k'][] = ['notes', 'beat', 'chord', 'ear']

export function LessonPlayer({ lesson, input, voice, onFinish, onQuit }: { lesson: KidLesson; input: KidInput; voice: boolean; onFinish: (scores: number[]) => void; onQuit: () => void }) {
  const [at, setAt] = useState(0)
  const [scores, setScores] = useState<number[]>([])
  const [said, setSaid] = useState<{ text: string; mood: Mood } | null>(null)
  const step = lesson.steps[at]

  const say = useCallback((text: string | null, mood: Mood = 'happy') => setSaid(text === null ? null : { text, mood }), [])

  useEffect(() => {
    if (voice) readAloud(step.text)
  }, [voice, step])
  useEffect(() => hush, [])

  const done = (score: number) => {
    const all = [...scores, score]
    hush()
    setSaid(null)
    setScores(all)
    if (at + 1 >= lesson.steps.length) onFinish(all)
    else setAt(at + 1)
  }

  const words = said?.text ?? step.text
  return (
    <section className="kd-lesson" aria-label={lesson.title}>
      <header className="kd-lesson-head">
        <button className="kd-small" onClick={onQuit}>
          ✕ Stop
        </button>
        <ol className="kd-dots" aria-label={`Step ${at + 1} of ${lesson.steps.length}`}>
          {lesson.steps.map((_, i) => (
            <li key={i} className={i < at ? 'got' : i === at ? 'now' : ''} />
          ))}
        </ol>
        <button className="kd-small" onClick={() => done(SKIP_SCORE)}>
          Skip
        </button>
      </header>
      <div className="kd-talk">
        <Pick mood={said?.mood ?? (LISTENS.includes(step.k) ? 'listen' : 'happy')} size={96} />
        <button className="kd-bubble" onClick={() => readAloud(words)} title="Read it to me">
          <span aria-live="polite">{words}</span>
          <small aria-hidden>🔈</small>
        </button>
      </div>
      <StepView key={at} step={step} input={input} onDone={done} say={say} />
    </section>
  )
}

function StepView({ step, ...x }: { step: Step } & Omit<StepProps<Step['k']>, 'step'>) {
  switch (step.k) {
    case 'say':
      return <SayStep step={step} {...x} />
    case 'check':
      return <CheckStep step={step} {...x} />
    case 'part':
      return <PartStep step={step} {...x} />
    case 'finger':
      return <FingerStep step={step} {...x} />
    case 'ear':
      return <EarStep step={step} {...x} />
    case 'notes':
      return <NotesStep step={step} {...x} />
    case 'beat':
      return <BeatStep step={step} {...x} />
    case 'chord':
      return <ChordStep step={step} {...x} />
  }
}
