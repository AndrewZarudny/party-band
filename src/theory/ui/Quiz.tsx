// One quiz: choice questions and fretboard questions (tap, or play the note on the guitar).
import { useEffect, useRef, useState } from 'react'
import type { Marker } from '../../components/Fretboard'
import { Fretboard } from '../../components/Fretboard'
import { midiName, pc } from '../../music/theory'
import { useGuitar, useKeys, useRoundActivity } from '../../skills/hooks'
import type { ChoiceQ, FretQ } from '../questions'
import { fretHit } from '../questions'
import { midiAt, NOTE_NAMES } from '../notes'
import type { QuizItem } from '../quiz'
import { playNotes, stopNotes } from './sound'
import { ChordText } from '../../components/ChordName'

export interface QuizAnswer {
  item: QuizItem
  ok: boolean
}

export function Quiz({ title, items, onDone, onQuit }: { title: string; items: QuizItem[]; onDone: (answers: QuizAnswer[]) => void; onQuit: () => void }) {
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<QuizAnswer[]>([])
  const [result, setResult] = useState<boolean | null>(null) // this question: right, wrong, or still open
  const item = items[i]
  useRoundActivity(true)
  useEffect(() => () => stopNotes(), [])

  const answer = (ok: boolean) => {
    if (result !== null) return
    setResult(ok)
    setAnswers((a) => [...a, { item, ok }])
  }
  const next = () => {
    if (result === null) return
    stopNotes()
    if (i + 1 >= items.length) {
      onDone(answers)
      return
    }
    setI(i + 1)
    setResult(null)
  }
  useKeys(result !== null, (k) => {
    if (k === 'enter' || k === ' ') next()
  })

  if (!item) return null
  const right = answers.filter((a) => a.ok).length
  return (
    <section className="ls-panel th-quiz" aria-labelledby="th-quiz-h">
      <header className="th-quiz-head">
        <button className="ls-btn ghost small" onClick={onQuit}>
          Stop
        </button>
        <div>
          <h2 id="th-quiz-h" className="ls-display">
            {title}
          </h2>
          <p className="ls-muted ls-num">
            Question {i + 1} of {items.length} · {right} right
          </p>
        </div>
      </header>
      <div className="ls-bar thin" aria-hidden>
        <span style={{ transform: `scaleX(${(i + (result === null ? 0 : 1)) / items.length})` }} />
      </div>
      {item.q.kind === 'choice' ? (
        <ChoiceView key={i} q={item.q} result={result} onAnswer={answer} />
      ) : (
        <FretView key={i} q={item.q} result={result} onAnswer={answer} />
      )}
      {result !== null && (
        <div className={`th-feedback ${result ? 'ok' : 'miss'}`} role="status">
          <p>
            <b>{result ? 'Right.' : 'Not quite.'}</b> <ChordText text={item.q.why} />
          </p>
          <button className="ls-btn primary" onClick={next} autoFocus>
            {i + 1 >= items.length ? 'See result' : 'Next'}
          </button>
        </div>
      )}
    </section>
  )
}

function Listen({ q, auto }: { q: { listen?: { midis: number[]; together?: boolean } }; auto: boolean }) {
  const played = useRef(false)
  useEffect(() => {
    if (!auto || !q.listen || played.current) return
    played.current = true
    void playNotes(q.listen.midis, q.listen.together)
  }, [auto, q.listen])
  if (!q.listen) return null
  const l = q.listen
  return (
    <button className="ls-btn small" onClick={() => void playNotes(l.midis, l.together)}>
      Play again
    </button>
  )
}

function ChoiceView({ q, result, onAnswer }: { q: ChoiceQ; result: boolean | null; onAnswer: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<number | null>(null)
  const choose = (n: number) => {
    if (result !== null || n >= q.options.length) return
    setPicked(n)
    onAnswer(n === q.answer)
  }
  useKeys(result === null, (k) => {
    const n = Number(k)
    if (n >= 1 && n <= 4) choose(n - 1)
  })
  const markers: Marker[] = (q.show ?? []).map((s) => ({ string: s.string, fret: s.fret, kind: 'root', label: s.label }))
  return (
    <div className="th-q">
      <p className="th-prompt">{q.prompt}</p>
      <Listen q={q} auto />
      {markers.length > 0 && (
        <div className="th-board">
          <Fretboard markers={markers} maxFret={12} />
        </div>
      )}
      <ul className="th-options">
        {q.options.map((o, n) => {
          const state = result === null ? '' : n === q.answer ? ' right' : n === picked ? ' wrong' : ' dim'
          return (
            <li key={o}>
              <button className={`th-option${state}`} onClick={() => choose(n)} disabled={result !== null}>
                <span className="th-key ls-num">{n + 1}</span>
                {q.chordOptions ? <ChordText text={o} bare noStrum /> : o}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function FretView({ q, result, onAnswer }: { q: FretQ; result: boolean | null; onAnswer: (ok: boolean) => void }) {
  const [found, setFound] = useState<{ string: number; fret: number; idx: number }[]>([])
  const [wrong, setWrong] = useState<{ string: number; fret: number } | null>(null)
  const [heard, setHeard] = useState<string | null>(null)
  const need = q.pcs.length
  const foundIdx = new Set(found.map((f) => f.idx))

  const take = (idx: number | null, string: number, fret: number, tapped: boolean) => {
    if (result !== null) return
    if (idx === null) {
      // A tap is an answer; a note heard from the guitar may be noise, so it only shows.
      if (tapped) {
        setWrong({ string, fret })
        onAnswer(false)
      }
      return
    }
    if (foundIdx.has(idx)) return
    const next = [...found, { string, fret, idx }]
    setFound(next)
    if (new Set(next.map((f) => f.idx)).size >= need) onAnswer(true)
  }

  const tap = (string: number, fret: number) => {
    const m = midiAt(string, fret)
    void playNotes([m])
    take(fretHit(q, m, string, fret), string, fret, true)
  }
  useGuitar(result === null, {
    note: (m) => {
      setHeard(midiName(m))
      const idx = fretHit(q, m)
      if (idx === null) return
      // Show where it can be played, in the question's area.
      const spot = spotFor(q, m)
      if (spot) take(idx, spot.string, spot.fret, false)
    },
  })

  const markers: Marker[] = [
    ...(q.show ?? []).map((s): Marker => ({ string: s.string, fret: s.fret, kind: 'root', label: s.label })),
    ...found.map((f): Marker => ({ string: f.string, fret: f.fret, kind: 'chord', label: NOTE_NAMES[pc(midiAt(f.string, f.fret))] })),
    ...(wrong ? [{ string: wrong.string, fret: wrong.fret, kind: 'played' } as Marker] : []),
    ...(result === false ? answerSpots(q).map((s): Marker => ({ ...s, kind: 'scale', label: NOTE_NAMES[pc(midiAt(s.string, s.fret))] })) : []),
  ]
  const maxFret = Math.max(12, q.to)
  const area = q.from > 0 || q.to < 12 ? { highlightFrom: q.from, highlightTo: q.to } : {}
  return (
    <div className="th-q">
      <p className="th-prompt">{q.prompt}</p>
      <p className="ls-muted th-how">
        Tap the fretboard, or play it on your guitar.
        {need > 1 && (
          <span className="ls-num">
            {' '}
            Found {foundIdx.size} of {need}.
          </span>
        )}
        {heard && result === null && <span className="ls-num"> Heard {heard}.</span>}
      </p>
      <div className="th-board">
        <Fretboard markers={markers} maxFret={maxFret} onPick={result === null ? tap : undefined} {...area} />
      </div>
    </div>
  )
}

/** Where a played pitch sits inside the question's area (for the marker), or null. */
function spotFor(q: FretQ, m: number): { string: number; fret: number } | null {
  const strings = q.strings ?? [0, 1, 2, 3, 4, 5]
  for (const s of strings) {
    const f = m - midiAt(s, 0)
    if (f >= q.from && f <= q.to) return { string: s, fret: f }
  }
  // Played in another octave or area: still right for "any octave" questions.
  for (const s of strings)
    for (let f = q.from; f <= q.to; f++) if (pc(midiAt(s, f)) === pc(m) && !q.midis) return { string: s, fret: f }
  return null
}

/** Every right spot in the question's area, shown after a miss. */
function answerSpots(q: FretQ): { string: number; fret: number }[] {
  const out: { string: number; fret: number }[] = []
  const strings = q.strings ?? [0, 1, 2, 3, 4, 5]
  for (const s of strings)
    for (let f = q.from; f <= q.to; f++) if (fretHit(q, midiAt(s, f), s, f) !== null) out.push({ string: s, fret: f })
  return out
}
