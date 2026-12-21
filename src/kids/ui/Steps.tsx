// Kids mode: the things to do in a lesson. Each step calls onDone once with how it went (0..1); nothing can be failed,
// and everything can be skipped.
import { useEffect, useRef, useState } from 'react'
import { engine } from '../../audio/engine'
import { STANDARD_TUNING } from '../../music/theory'
import { readChroma } from '../../lessons/chroma'
import { inputOffsetSec, useGuitar, useKeys, useLatest } from '../../skills/hooks'
import type { KidChord, KidNote, Step } from '../lessons'
import { KID_CHORDS, STRING_WORDS } from '../lessons'
import { kidChordOk, matchBeat, midiOf, noteOk } from '../judge'
import { waitScore } from '../progress'
import { deaf, hush, playMidis, playTune, ticks } from '../sound'
import type { KidInput } from '../input'
import type { Spot } from './KidBoard'
import { KidBoard } from './KidBoard'
import type { Mood } from './Art'
import { GuitarArt, HandArt, StepArt } from './Art'

type Of<K extends Step['k']> = Extract<Step, { k: K }>
export interface StepProps<K extends Step['k']> {
  step: Of<K>
  input: KidInput
  onDone: (score: number) => void
  say: (text: string | null, mood?: Mood) => void // Pick says something else for a while; null: the step's own words
}

const YES = ['Yes!', 'Great!', 'Super!', 'You got it!', 'Awesome!']
const yes = (i: number) => YES[i % YES.length]
const SETTLE_MS = 180 // the note just played is still ringing
const RING_MS = 420 // a wrong note this soon after a right one is the old string still ringing
const HINT_MS = 5000 // String hunt: the string lights up after this long

export function Next({ onClick, label = 'Next' }: { onClick: () => void; label?: string }) {
  return (
    <button className="kd-big go" onClick={onClick} autoFocus data-pedal="go">
      {label} <span aria-hidden>➜</span>
    </button>
  )
}

export function SayStep({ step, onDone }: StepProps<'say'>) {
  const [lit, setLit] = useState<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  const hear = async () => {
    if (!step.hear) return
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
    const bpm = step.hear.length > 7 ? 112 : 84
    await playTune(step.hear, bpm)
    let at = 80
    step.hear.forEach((n, i) => {
      timers.current.push(window.setTimeout(() => setLit(i), at))
      at += ((n.b ?? 1) * 60000) / bpm
    })
    timers.current.push(window.setTimeout(() => setLit(null), at))
  }
  const now = lit !== null ? step.hear?.[lit] : undefined
  return (
    <>
      <div className="kd-stage">{now ? <KidBoard spots={[{ ...now, look: 'now' }]} /> : <StepArt art={step.art} />}</div>
      <div className="kd-actions">
        {step.hear && (
          <button className="kd-big listen" onClick={() => void hear()}>
            <span aria-hidden>🔊</span> Listen
          </button>
        )}
        <Next onClick={() => onDone(1)} />
      </div>
    </>
  )
}

export function CheckStep({ step, onDone }: StepProps<'check'>) {
  const [on, setOn] = useState<string[]>([])
  const all = on.length === step.items.length
  return (
    <>
      <div className="kd-stage kd-checks">
        {step.items.map((t) => (
          <button key={t} className={`kd-check${on.includes(t) ? ' on' : ''}`} aria-pressed={on.includes(t)} onClick={() => setOn((o) => (o.includes(t) ? o.filter((v) => v !== t) : [...o, t]))}>
            <span aria-hidden>{on.includes(t) ? '✓' : ''}</span>
            {t}
          </button>
        ))}
      </div>
      <div className="kd-actions">{all && <Next onClick={() => onDone(1)} label="Ready" />}</div>
    </>
  )
}

/** One question with taps for answers: right moves on by itself, wrong invites another try. */
function useQuestion<T>(answer: T, onDone: (score: number) => void, say: StepProps<'part'>['say']) {
  const [right, setRight] = useState<T | undefined>()
  const [wrong, setWrong] = useState<T | undefined>()
  const [misses, setMisses] = useState(0)
  const done = useLatest(onDone)
  useEffect(() => {
    if (right === undefined) return
    const t = window.setTimeout(() => done.current(misses === 0 ? 1 : misses === 1 ? 0.6 : 0.4), 1100)
    return () => window.clearTimeout(t)
  }, [right, misses, done])
  const pick = (x: T) => {
    if (right !== undefined) return
    if (x === answer) {
      setWrong(undefined)
      setRight(x)
      say(yes(misses), 'wow')
    } else {
      setWrong(x)
      setMisses((m) => m + 1)
      say('Almost! Try another one.')
    }
  }
  return { right, wrong, pick }
}

export function PartStep({ step, onDone, say }: StepProps<'part'>) {
  const q = useQuestion(step.part, onDone, say)
  return (
    <div className="kd-stage">
      <GuitarArt onPart={q.pick} right={q.right} wrong={q.wrong} />
    </div>
  )
}

export function FingerStep({ step, onDone, say }: StepProps<'finger'>) {
  const q = useQuestion<number>(step.n, onDone, say)
  return (
    <div className="kd-stage">
      <HandArt onFinger={q.pick} right={q.right} wrong={q.wrong} />
    </div>
  )
}

export function EarStep({ step, onDone, say }: StepProps<'ear'>) {
  const q = useQuestion(step.notes[1] > step.notes[0] ? 'high' : 'low', onDone, say)
  const [heard, setHeard] = useState(false)
  const cls = (x: string) => `kd-answer${q.right === x ? ' right' : ''}${q.wrong === x ? ' wrong' : ''}`
  return (
    <>
      <div className="kd-stage kd-answers">
        <button className={cls('high')} disabled={!heard} onClick={() => q.pick('high')}>
          <span aria-hidden>🐭</span> Higher
        </button>
        <button className={cls('low')} disabled={!heard} onClick={() => q.pick('low')}>
          <span aria-hidden>🐻</span> Lower
        </button>
      </div>
      <div className="kd-actions">
        <button
          className="kd-big listen"
          autoFocus
          onClick={() => {
            setHeard(true)
            void playMidis(step.notes, 1)
          }}
        >
          <span aria-hidden>🔊</span> {heard ? 'Listen again' : 'Listen'}
        </button>
      </div>
    </>
  )
}

/** Notes one by one: the board waits for each. A whole song is played back at the end as a treat. */
export function NotesStep({ step, input, onDone, say }: StepProps<'notes'>) {
  const [i, setI] = useState(0)
  const [misses, setMisses] = useState(0)
  const [hint, setHint] = useState(false)
  const [encore, setEncore] = useState<number | null>(null) // the note sounding while the finished song plays back
  const lastHit = useRef(-Infinity)
  const timers = useRef<number[]>([])
  const doneCb = useLatest(onDone)
  const total = step.notes.length
  const playing = i < total
  const target = step.notes[i]

  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t))
      hush()
    },
    [],
  )

  // String hunt: the glow comes as help, not at once.
  useEffect(() => {
    if (!step.hunt || !playing) return
    const t = window.setTimeout(() => setHint(true), HINT_MS)
    return () => window.clearTimeout(t)
  }, [i, step.hunt, playing])

  const score = waitScore(total, misses)
  const finish = () => {
    say(yes(i), 'wow')
    if (!step.song) timers.current.push(window.setTimeout(() => doneCb.current(score), 1100))
  }
  const play = (midi: number) => {
    if (!playing || deaf()) return
    const since = performance.now() - lastHit.current
    if (since < SETTLE_MS) return
    if (noteOk(target, midi)) {
      lastHit.current = performance.now()
      setHint(false)
      say(null)
      setI(i + 1)
      if (i + 1 >= total) finish()
    } else if (since > RING_MS) {
      setMisses((m) => m + 1)
      setHint(true)
      if ((misses + 1) % 3 === 0) say(target.f ? 'Press a bit harder, close to the metal line.' : 'Nothing to press here. Just pluck it!')
    }
  }
  useGuitar(input !== 'screen' && playing, { note: play }, input === 'mic')
  const tap = (s: number, f: number) => {
    void playMidis([STANDARD_TUNING[s] + f])
    play(STANDARD_TUNING[s] + f)
  }

  const replay = async () => {
    if (!step.song) return
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
    await playTune(step.notes, step.song.bpm)
    let at = 80
    step.notes.forEach((n, k) => {
      timers.current.push(window.setTimeout(() => setEncore(k), at))
      at += ((n.b ?? 1) * 60000) / (step.song?.bpm ?? 100)
    })
    timers.current.push(window.setTimeout(() => setEncore(null), at))
  }

  const shown = encore ?? i
  const now = step.notes[shown]
  const spots: Spot[] = []
  if (now && (!step.hunt || hint)) {
    const nxt = step.notes[shown + 1]
    if (nxt && !step.hunt && (nxt.s !== now.s || nxt.f !== now.f)) spots.push({ ...nxt, look: 'next' })
    spots.push({ ...now, look: 'now' })
  }
  const line = wordsAround(step.notes, shown)
  return (
    <>
      <div className="kd-stage">
        {step.hunt && playing && (
          <p className="kd-call" aria-live="polite">
            Find <b className={`s${target.s}`}>{STRING_WORDS[target.s]}</b>
          </p>
        )}
        {line && (
          <p className="kd-words">
            {line.map((w) => (
              <span key={w.i} className={w.i === shown ? 'now' : w.i < shown ? 'past' : ''}>
                {w.w}
              </span>
            ))}
          </p>
        )}
        <KidBoard spots={spots} onTap={input === 'screen' && playing ? tap : undefined} />
        <div className="kd-count" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={i}>
          <span style={{ transform: `scaleX(${i / total})` }} />
        </div>
      </div>
      <div className="kd-actions">
        {playing && target && (
          <button className="kd-big listen" onClick={() => void playMidis([midiOf(target)])}>
            <span aria-hidden>🔊</span> Hear it
          </button>
        )}
        {!playing && step.song && (
          <>
            <button className="kd-big listen" onClick={() => void replay()}>
              <span aria-hidden>🎶</span> Hear your song
            </button>
            <Next onClick={() => onDone(score)} />
          </>
        )}
      </div>
    </>
  )
}

/** The words near note `at`: the line of eight notes it is in. Null when the tune has none. */
function wordsAround(notes: KidNote[], at: number): { w: string; i: number }[] | null {
  if (!notes.some((n) => n.w)) return null
  const from = Math.floor(Math.min(at, notes.length - 1) / 8) * 8
  return notes.slice(from, from + 8).flatMap((n, k) => (n.w ? [{ w: n.w, i: from + k }] : []))
}

const COUNT_IN = 4

/** Strum on the beat. On a microphone only the count-in ticks, so the ticks can't be taken for strums. */
export function BeatStep({ step, input, onDone, say }: StepProps<'beat'>) {
  const [run, setRun] = useState<{ t0: number } | null>(null)
  const [beat, setBeat] = useState(-COUNT_IN) // whole beats since the start, negative in the count-in
  const [taken, setTaken] = useState<ReadonlySet<number>>(new Set())
  const [result, setResult] = useState<number | null>(null)
  const got = useRef(new Set<number>())
  const stopTicks = useRef<(() => void) | null>(null)
  const { bpm, hits, beats } = step
  const spb = 60 / bpm

  useEffect(() => () => stopTicks.current?.(), [])

  const start = async () => {
    const ctx = await engine.ensureContext()
    stopTicks.current?.()
    say(null)
    got.current = new Set()
    setTaken(new Set())
    setResult(null)
    setBeat(-COUNT_IN)
    const t0 = ctx.currentTime + 0.25 + COUNT_IN * spb
    const n = input === 'mic' ? COUNT_IN : COUNT_IN + beats
    stopTicks.current = ticks(
      ctx,
      Array.from({ length: n }, (_, i) => t0 + (i - COUNT_IN) * spb),
      4,
    )
    setRun({ t0 })
  }

  const sayNow = useLatest(say)
  useEffect(() => {
    if (!run) return
    const id = window.setInterval(() => {
      const ctx = engine.ctx
      if (!ctx) return
      const t = ctx.currentTime - run.t0
      setBeat(Math.floor(t / spb))
      // Half a second more, for a late last strum and the sound's way in.
      if (t < beats * spb + 0.5) return
      setRun(null)
      const share = got.current.size / hits.length
      setResult(share)
      sayNow.current(share >= 0.8 ? 'Wow, like a real drummer!' : share >= 0.5 ? 'Good beat! Again, or go on?' : 'Nice try! Listen to the ticks and strum with them.', share >= 0.5 ? 'wow' : 'happy')
    }, 30)
    return () => window.clearInterval(id)
  }, [run, spb, beats, hits.length, sayNow])

  /** A strum at raw audio time `t`. */
  const strum = (t: number, off: number) => {
    if (!run) return
    const k = matchBeat(t - off - run.t0, bpm, hits, got.current)
    if (k < 0) return
    got.current.add(k)
    setTaken(new Set(got.current))
  }
  const press = (t?: number) => {
    const ctx = engine.ctx
    if (!ctx || !run) return
    void playMidis(step.chord ? chordMidis(step.chord) : [55, 59, 64], 0.02)
    strum(t ?? ctx.currentTime, inputOffsetSec(true))
  }
  useGuitar(run !== null && input !== 'screen', { strum: (t) => strum(t, inputOffsetSec(false)) }, input === 'mic')
  useKeys(run !== null && input === 'screen', (k, t) => k === ' ' && press(t))

  const cells = Array.from({ length: beats }, (_, b) => b)
  return (
    <>
      <div className="kd-stage">
        {step.chord && <KidBoard {...chordBoard(step.chord)} />}
        <div className={`kd-beats${beats > 8 ? ' many' : ''}`}>
          {cells.map((b) => {
            const mine = hits.flatMap((h, i) => (Math.floor(h) === b ? [i] : []))
            return (
              <div key={b} className={`kd-beat${run && beat === b ? ' now' : ''}${mine.length ? '' : ' rest'}`}>
                <div className="kd-lights">
                  {mine.length ? mine.map((i) => <i key={i} className={taken.has(i) ? 'got' : ''} />) : <i className="none" />}
                </div>
                {step.words?.[b] && <span>{step.words[b]}</span>}
              </div>
            )
          })}
        </div>
        <p className="kd-countin" aria-live="assertive">
          {run && beat < 0 ? Math.max(1, beat + COUNT_IN + 1) : ''}
        </p>
      </div>
      <div className="kd-actions">
        {run ? (
          input === 'screen' && (
            <button className="kd-big strum" onPointerDown={() => press()}>
              Strum!
            </button>
          )
        ) : result === null ? (
          <button className="kd-big go" onClick={() => void start()} autoFocus data-pedal="go">
            Start
          </button>
        ) : (
          <>
            <button className="kd-big listen" onClick={() => void start()}>
              Again
            </button>
            <Next onClick={() => onDone(Math.min(1, result + 0.1))} />
          </>
        )}
      </div>
    </>
  )
}

const chordMidis = (c: KidChord) => KID_CHORDS[c].frets.flatMap((f, s) => (f < 0 ? [] : [STANDARD_TUNING[s] + f]))

function chordBoard(c: KidChord): { spots: Spot[]; mute: number[] } {
  const { frets, finger } = KID_CHORDS[c]
  return {
    spots: frets.flatMap((f, s) => (f > 0 ? [{ s, f, finger, look: 'now' as const }] : [])),
    mute: frets.flatMap((f, s) => (f < 0 ? [s] : [])),
  }
}

const READ_MS = [140, 240] // the strum has settled, the next one hasn't started

export function ChordStep({ step, input, onDone, say }: StepProps<'chord'>) {
  const [i, setI] = useState(0)
  const [misses, setMisses] = useState(0)
  const timers = useRef<number[]>([])
  const reading = useRef(false)
  const total = step.seq.length
  const playing = i < total
  const chord = step.seq[Math.min(i, total - 1)]
  const doneCb = useLatest(onDone)

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
  }
  useEffect(
    () => () => {
      clear()
      hush()
    },
    [],
  )

  const judged = (ok: boolean) => {
    if (ok) {
      say(yes(i), 'wow')
      setI(i + 1)
      if (i + 1 >= total) timers.current.push(window.setTimeout(() => doneCb.current(waitScore(total, misses)), 1200))
      return
    }
    setMisses((m) => m + 1)
    say([KID_CHORDS[chord].tip, 'Press a bit harder, close to the metal line.', 'Curl your finger, so it touches only one string.'][misses % 3])
  }
  const judgedNow = useLatest(judged)
  const listen = () => {
    if (!playing || reading.current || deaf()) return
    reading.current = true
    const sum = new Float32Array(12)
    const one = new Float32Array(12)
    let reads = 0
    READ_MS.forEach((ms, n) =>
      timers.current.push(
        window.setTimeout(() => {
          if (readChroma(one)) {
            reads++
            for (let k = 0; k < 12; k++) sum[k] += one[k]
          }
          if (n < READ_MS.length - 1) return
          reading.current = false
          if (reads) judgedNow.current(kidChordOk(sum, chord))
        }, ms),
      ),
    )
  }
  useGuitar(input !== 'screen' && playing, { strum: listen }, input === 'mic')
  const press = () => {
    if (!playing) return
    void playMidis(chordMidis(chord), 0.02)
    judged(true)
  }
  useKeys(input === 'screen' && playing, (k) => k === ' ' && press())

  return (
    <>
      <div className="kd-stage">
        <ol className="kd-chords" aria-label="Chords to play">
          {step.seq.map((c, k) => (
            <li key={k} className={k < i ? 'got' : k === i ? 'now' : ''}>
              {k < i ? '✓' : c}
            </li>
          ))}
        </ol>
        <KidBoard {...chordBoard(chord)} />
      </div>
      <div className="kd-actions">
        {playing && (
          <button className="kd-big listen" onClick={() => void playMidis(chordMidis(chord), 0.03)}>
            <span aria-hidden>🔊</span> Hear it
          </button>
        )}
        {playing && input === 'screen' && (
          <button className="kd-big strum" onClick={press}>
            Strum!
          </button>
        )}
      </div>
    </>
  )
}
