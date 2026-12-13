// Ear training: listen to a short phrase, play it back. Two right in a row makes the next one longer.
import { useEffect, useRef, useState } from 'react'
import { engine } from '../../audio/engine'
import { LeadVoice } from '../../lessons/synth'
import type { Marker } from '../../components/Fretboard'
import { Fretboard } from '../../components/Fretboard'
import type { FretPos } from '../../music/theory'
import { midiName, noteName } from '../../music/theory'
import type { Grade, Mark } from '../ear'
import { OPEN, allOpen, describeAnswer, direction, gradePhrase, licksFrom, makePhrase, nextLength, placeShort, poolFor, taskLine } from '../ear'
import { madeLessons } from '../../lessons/data'
import { buildChart } from '../../lessons/charts'
import { dailyBest } from '../data'
import { finishRound, loadStats, setLevels } from '../store'
import { useGuitar, useKeys, useRoundActivity } from '../hooks'
import type { RoundSummary } from './Common'
import { GameHead, RoundDone, TrendChart } from './Common'

const PHRASES = 8
const NOTE_GAP = 0.8 // seconds between phrase notes
const SETTLE_MS = 350 // after the phrase, before listening (the last note rings in a mic)
const ANSWER_MS = 8000 // waiting this long after the last note played ends the answer
const NEXT_AFTER_PASS_MS = 1400 // a right answer moves on by itself; a wrong one waits for Next
const ANSWER_AFTER_MISS_MS = 700 // a wrong answer plays the right one once by itself

type Phase = 'idle' | 'listen' | 'answer' | 'graded'
/** What is sounding now, note by note: the call, the right answer after a miss, or the player's own notes. */
type Sounding = { who: 'call' | 'answer' | 'mine'; i: number } | null

const MARK_TEXT: Record<Mark, string> = {
  ok: 'right',
  octave: 'wrong octave',
  miss: 'wrong',
}

/** Each slot's result as a shape too, not only a colour: a tick, "8va", or a cross. */
function SlotMark({ m }: { m: Mark }) {
  if (m === 'octave') return <small className="sk-slot-mark">8va</small>
  return (
    <svg className="sk-slot-mark" viewBox="0 0 12 12" aria-hidden>
      <path d={m === 'ok' ? 'M2 6.5 5 9.5 10 3' : 'M3 3l6 6M9 3 3 9'} />
    </svg>
  )
}

/** A played pitch in the phrase's own terms: where it is in the notes on offer (an open string, a fret in the box), else the note. */
function playedName(midi: number, pool: FretPos[]): string {
  const at = pool.find((o) => o.midi === midi)
  return at ? placeShort(at) : noteName(midi)
}

export function EarGame({ keyboard, onBack }: { keyboard: boolean; onBack: () => void }) {
  const [len, setLen] = useState(() => loadStats().levels.earLen)
  const [streak, setStreak] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [phrase, setPhrase] = useState<FretPos[]>([])
  // Phrases made up, or licks from the player's own songs (their part lessons, when Lessons has built them).
  const [fromSongs, setFromSongs] = useState(false)
  const [lickFrom, setLickFrom] = useState<string | null>(null)
  const hasSongs = madeLessons().length > 0
  const [played, setPlayed] = useState<number[]>([])
  const [grade, setGrade] = useState<Grade | null>(null)
  const [count, setCount] = useState(0)
  const [passes, setPasses] = useState(0)
  const [longest, setLongest] = useState(0)
  const [done, setDone] = useState<RoundSummary | null>(null)
  const [stats, setStats] = useState(loadStats)
  const [sounding, setSounding] = useState<Sounding>(null)
  const [hint, setHint] = useState(false) // higher or lower, shown under each note after the first
  const voice = useRef<LeadVoice | null>(null)
  const listenFrom = useRef(0)
  const timers = useRef<number[]>([])
  const replayed = useRef(false) // this phrase was heard again (or hinted): not a first attempt
  const firstOk = useRef(0) // phrases echoed right at the first attempt this round

  const running = phase !== 'idle'
  useRoundActivity(running)

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
  }
  useEffect(
    () => () => {
      clearTimers()
      voice.current?.stopAll()
    },
    [],
  )

  /** Plays the notes, marking each one as it sounds. Returns how long it takes, in ms. */
  const sound = async (midis: number[], who: NonNullable<Sounding>['who']) => {
    const ctx = await engine.ensureContext()
    voice.current ??= new LeadVoice(ctx)
    voice.current.stopAll()
    const t0 = ctx.currentTime + 0.1
    midis.forEach((m, i) => {
      voice.current?.note(t0 + i * NOTE_GAP, m, NOTE_GAP * 0.9)
      later(() => setSounding({ who, i }), (0.1 + i * NOTE_GAP) * 1000)
    })
    const ms = (0.1 + midis.length * NOTE_GAP) * 1000
    later(() => setSounding(null), ms)
    return ms
  }

  const playPhrase = async (p: FretPos[]) => {
    clearTimers()
    setPhase('listen')
    const ms = await sound(
      p.map((n) => n.midi),
      'call',
    )

    listenFrom.current = performance.now() + ms + SETTLE_MS
    later(() => setPhase('answer'), ms)
  }

  // Start the answer over after hearing the phrase again.
  const replay = () => {
    replayed.current = true
    setPlayed([])
    void playPhrase(phrase)
  }

  const showHint = () => {
    if (phase !== 'answer' || hint) return
    replayed.current = true
    setHint(true)
  }

  const newPhrase = (length: number) => {
    const lick = fromSongs ? songLick(length) : null
    setLickFrom(lick?.title ?? null)
    const p = lick?.phrase ?? makePhrase(length)
    replayed.current = false
    setPhrase(p)
    setPlayed([])
    setGrade(null)
    setHint(false)
    void playPhrase(p)
  }

  const start = () => {
    setCount(0)
    setPasses(0)
    setLongest(0)
    setStreak(0)
    setDone(null)
    firstOk.current = 0
    newPhrase(len)
  }

  const finish = (finalLen: number, totalPasses: number, best: number) => {
    setPhase('idle')
    setLevels({ earLen: finalLen })
    const first = Math.round((100 * firstOk.current) / PHRASES)
    finishRound('earFirst', first) // for the progress screen (no XP)
    const r = finishRound('ear', best)
    setStats(r.stats)
    setDone({
      headline: `${totalPasses} of ${PHRASES} played back right`,
      lines: [
        ['Right at the first try', `${first}%`],
        ['Longest right', best ? `${best} notes` : '–'],
        ['Next round starts at', `${finalLen} notes`],
      ],
      best: r.best && best > 0,
      xp: r.xp,
    })
  }

  // After a result: the next phrase, or the end of the round. The state was brought up to date by judge.
  const next = () => {
    clearTimers()
    voice.current?.stopAll()
    setSounding(null)
    if (count >= PHRASES) finish(len, passes, longest)
    else newPhrase(len)
  }

  const judge = (notes: number[]) => {
    clearTimers()
    const g = gradePhrase(
      phrase.map((p) => p.midi),
      notes,
    )
    setGrade(g)
    setPhase('graded')
    if (g.pass && !replayed.current) firstOk.current++
    const n = nextLength(len, g.pass ? Math.max(0, streak) + 1 : Math.min(0, streak) - 1)
    const c = count + 1
    const ps = passes + (g.pass ? 1 : 0)
    const lg = g.pass ? Math.max(longest, phrase.length) : longest
    setCount(c)
    setPasses(ps)
    setLongest(lg)
    setStreak(n.streak)
    setLen(n.len)
    // Right: on to the next. Wrong: hear the right answer once, then stay until Next.
    if (g.pass) later(() => (c >= PHRASES ? finish(n.len, ps, lg) : newPhrase(n.len)), NEXT_AFTER_PASS_MS)
    else later(() => void playAnswer(), ANSWER_AFTER_MISS_MS)
  }

  const playAnswer = () => {
    clearTimers()
    return sound(
      phrase.map((p) => p.midi),
      'answer',
    )
  }
  const playMine = () => {
    if (!played.length) return
    clearTimers()
    void sound(played, 'mine')
  }

  const add = (midi: number) => {
    if (phase !== 'answer' || performance.now() < listenFrom.current) return
    const nextPlayed = [...played, midi]
    setPlayed(nextPlayed)
    clearTimers()
    if (nextPlayed.length >= phrase.length) judge(nextPlayed)
    else later(() => judge(nextPlayed), ANSWER_MS)
  }

  useGuitar(phase === 'answer' && !keyboard, { note: add })
  // Give up and see the phrase; what was played so far still shows.
  const showMe = () => {
    if (phase === 'answer') judge(played)
  }
  const waiting = phase === 'graded' && grade !== null && !grade.pass
  useKeys(running, (k) => {
    if (phase === 'answer') {
      if (k === 'x') showMe()
      else if (k === 'r') replay()
      else if (k === 'h') showHint()
    } else if (waiting) {
      if (k === ' ' || k === 'n') next()
      else if (k === 'a') void playAnswer()
      else if (k === 'm') playMine()
    }
  })

  const open = allOpen(phrase.length ? phrase : poolFor(len))
  // From a song the notes can be anywhere: the pad offers the phrase's own notes, the board shows its frets.
  const pool = lickFrom ? [...new Map(phrase.map((x) => [x.midi, x])).values()].sort((a, b) => a.midi - b.midi) : poolFor(phrase.length || len)
  const frets = pool.map((x) => x.fret)
  const boxFrom = Math.max(1, Math.min(...frets))
  const boxTo = Math.max(...frets)
  const maxFret = Math.max(8, boxTo + 1)
  const markers: Marker[] = []
  if (phase === 'graded' && grade)
    phrase.forEach((p, i) =>
      markers.push({
        ...p,
        kind: sounding?.who === 'answer' && sounding.i === i ? 'next' : grade.marks[i] === 'ok' ? 'box' : 'upcoming',
        label: String(i + 1),
      }),
    )
  else if (running) {
    pool.forEach((p) => markers.push({ ...p, kind: 'scale' }))
    // The first note is given: the ear's job is the steps from it, as when you pick up a lick by ear from a known note.
    if (phrase[0]) markers.push({ ...phrase[0], kind: 'box', label: '1' })
  }

  const task = taskLine(phrase)
  const litSlot = sounding ? sounding.i : null

  return (
    <section className="sk-game" aria-labelledby="sk-game-h">
      <GameHead title="Ear training" sub={`Listen, then play it back. ${PHRASES} phrases; they grow as you get them right.`} onBack={onBack} />
      {hasSongs && (
        <div className="sk-pick-row">
          <div className="ls-seg" role="radiogroup" aria-label="Phrases">
            <button role="radio" aria-checked={!fromSongs} className={!fromSongs ? 'on' : ''} disabled={running} onClick={() => setFromSongs(false)}>
              Made up
            </button>
            <button role="radio" aria-checked={fromSongs} className={fromSongs ? 'on' : ''} disabled={running} onClick={() => setFromSongs(true)}>
              From your songs
            </button>
          </div>
          {lickFrom && <span className="ls-muted">From {lickFrom}</span>}
        </div>
      )}
      {done ? (
        <RoundDone s={done} onAgain={start} onBack={onBack}>
          <TrendChart points={dailyBest(stats, 'ear')} unit="notes" label="Longest phrase per day" />
        </RoundDone>
      ) : (
        <>
          <div className="sk-prompt" aria-live="polite">
            {phase === 'idle' && (
              <div className="sk-howto">
                <p>
                  <b>How it works.</b> The app plays a few notes. The first one is shown: play it, then play the rest the way you heard them.
                </p>
                <p className="ls-muted">
                  Next round: <b>{len} notes</b>
                  {fromSongs
                    ? ', from your songs.'
                    : open
                      ? ', open strings only (no fretting).'
                      : ', in the A minor pentatonic box at the 5th fret.'}{' '}
                  {open && !fromSongs
                    ? 'Two right in a row adds a note; from 3 notes on, the notes move to the box at the 5th fret.'
                    : 'Two right in a row adds a note.'}
                </p>
              </div>
            )}
            {phase === 'listen' && (
              <p>
                <b className="sk-big">Listen</b> · {phrase.length} notes
              </p>
            )}
            {phase === 'answer' && (
              <p>
                <b className="sk-big">Your turn</b> · {played.length} of {phrase.length} played
              </p>
            )}
            {(phase === 'listen' || phase === 'answer') && <p className="sk-task">{task}</p>}
            {phase === 'graded' && grade && (
              <>
                <p>
                  <b className="sk-big">{grade.pass ? 'Right' : grade.orderOnly ? 'Right notes, wrong order' : 'Not quite'}</b>
                </p>
                <p className="sk-task">It was {describeAnswer(phrase)}.</p>
              </>
            )}
            {running && (
              <p className="ls-muted ls-num">
                Phrase {Math.min(PHRASES, count + (phase === 'graded' ? 0 : 1))} of {PHRASES}
              </p>
            )}
          </div>
          {phase !== 'idle' && (
            <ol className="sk-slots" aria-label="Your notes">
              {phrase.map((p, i) => {
                const m = grade?.marks[i]
                const got = played[i] !== undefined ? playedName(played[i], pool) : null
                const first = i === 0 && !got && phase !== 'graded'
                const label = `Note ${i + 1}: ${got ?? (first ? `play ${placeShort(p)}` : 'not played')}${m ? `, ${MARK_TEXT[m]}` : ''}`
                const dir = i > 0 && hint && phase === 'answer' ? direction(phrase[i - 1].midi, p.midi) : null
                const cls = [m ?? (i < played.length ? 'got' : first ? 'hint' : ''), litSlot === i ? 'lit' : ''].filter(Boolean).join(' ')
                return (
                  <li key={i} className={cls} aria-label={label}>
                    <span aria-hidden>{got ?? (first ? placeShort(p) : phase === 'graded' ? '–' : '?')}</span>
                    {first && <small className="sk-slot-note">play this too</small>}
                    {dir && <small className="sk-slot-note">{dir === 'higher' ? '↑ higher' : dir === 'lower' ? '↓ lower' : '= same'}</small>}
                    {m && <SlotMark m={m} />}
                  </li>
                )
              })}
            </ol>
          )}
          {open && !(phase === 'idle' && fromSongs) ? (
            <OpenStrings
              first={phase !== 'graded' ? phrase[0]?.string : undefined}
              answer={
                phase === 'graded' && grade
                  ? phrase.map((p, i) => ({
                      string: p.string,
                      n: i + 1,
                      ok: grade.marks[i] === 'ok',
                    }))
                  : []
              }
              lit={sounding?.who === 'answer' ? phrase[sounding.i]?.string : undefined}
              onPick={phase === 'answer' && keyboard ? (s) => add(OPEN[s].midi) : undefined}
            />
          ) : (
            <div className="sk-board">
              <Fretboard markers={markers} maxFret={maxFret} highlightFrom={boxFrom} highlightTo={boxTo} />
            </div>
          )}
          {phase === 'answer' && keyboard && !open && (
            <div className="sk-pad" role="group" aria-label="Notes to play">
              {pool.map((p) => (
                <button key={p.midi} className="ls-btn small" onClick={() => add(p.midi)} title={midiName(p.midi)}>
                  {placeShort(p)}
                </button>
              ))}
            </div>
          )}
          <div className="sk-actions">
            {phase === 'idle' ? (
              <button className="ls-btn primary big" onClick={start} autoFocus data-pedal="go">
                Start
              </button>
            ) : waiting ? (
              <>
                <button className="ls-btn ghost" onClick={() => void playAnswer()}>
                  Play the answer <kbd>A</kbd>
                </button>
                <button className="ls-btn ghost" onClick={playMine} disabled={!played.length}>
                  Play mine <kbd>M</kbd>
                </button>
                <button className="ls-btn primary" onClick={next} data-pedal="go">
                  {count >= PHRASES ? 'See the round' : 'Next'} <kbd>Space</kbd>
                </button>
              </>
            ) : (
              <>
                <button className="ls-btn ghost" onClick={replay} disabled={phase !== 'answer'}>
                  Hear it again <kbd>R</kbd>
                </button>
                {phrase.length > 1 && (
                  <button className="ls-btn ghost" onClick={showHint} disabled={phase !== 'answer' || hint}>
                    Higher or lower? <kbd>H</kbd>
                  </button>
                )}
                <button className="ls-btn ghost" onClick={showMe} disabled={phase !== 'answer'}>
                  Show me <kbd>X</kbd>
                </button>
              </>
            )}
          </div>
          <p className="ls-caption">
            {keyboard
              ? open
                ? 'No guitar: click the strings in order.'
                : 'No guitar: click the notes in order.'
              : 'Pick each note clearly; the exact octave counts.'}{' '}
            Hear it again and the higher-or-lower hint are fine to use; that phrase just doesn't count as a first try. Stuck? Show me gives the
            answer.
          </p>
        </>
      )}
    </section>
  )
}

const STRING_LABEL = ['6 · low E', '5 · A', '4 · D', '3 · G', '2 · B', '1 · high E']

/**
 * The open-string level: six big strings instead of a fretboard nobody frets on. High E on top, as on the
 * fretboard and in tab. Click a string to answer when there is no guitar.
 */
function OpenStrings({
  first,
  answer,
  lit,
  onPick,
}: {
  first?: number
  answer: { string: number; n: number; ok: boolean }[]
  lit?: number
  onPick?: (s: number) => void
}) {
  return (
    <div className="sk-open" role="group" aria-label="Open strings">
      {[5, 4, 3, 2, 1, 0].map((s) => {
        const marks = answer.filter((a) => a.string === s)
        const cls = [
          'sk-open-row',
          s === first ? 'first' : '',
          marks.length ? (marks.every((a) => a.ok) ? 'ok' : 'miss') : '',
          lit === s ? 'lit' : '',
        ]
          .filter(Boolean)
          .join(' ')
        const body = (
          <>
            <span className="sk-open-name">{STRING_LABEL[s]}</span>
            <span className="sk-open-line" style={{ height: `${1 + (5 - s) * 0.5}px` }} aria-hidden />
            {s === first && <span className="sk-open-tag">start here</span>}
            {marks.map((a) => (
              <span key={a.n} className="sk-open-tag num">
                {a.n}
              </span>
            ))}
          </>
        )
        return onPick ? (
          <button key={s} className={cls} onClick={() => onPick(s)}>
            {body}
          </button>
        ) : (
          <div key={s} className={cls}>
            {body}
          </div>
        )
      })}
    </div>
  )
}

/** A lick of `len` notes from one of the player's song parts, at random; null when none has one that long. */
function songLick(len: number): { title: string; phrase: FretPos[] } | null {
  const all: { title: string; phrase: FretPos[] }[] = []
  for (const l of madeLessons()) {
    const notes = buildChart(l).events.flatMap((e) => (e.kind === 'note' ? [{ string: e.string, fret: e.fret, midi: e.midi, beat: e.beat }] : []))
    for (const phrase of licksFrom(notes, len, !!l.tuning)) all.push({ title: l.title, phrase })
  }
  return all.length ? all[Math.floor(Math.random() * all.length)] : null
}
