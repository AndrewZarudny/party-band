// Kids mode: a guitar course for a child of about 8, on the whole screen. Its progress is its own (kids/progress.ts):
// nothing here writes to the grown-up's lessons, skills or practice log.
import { useCallback, useEffect, useRef, useState } from 'react'
import '../kids/ui/kids.css'
import { holdReload } from '../account/activity'
import { engine } from '../audio/engine'
import { useEngineState } from '../audio/hooks'
import type { KidInput } from '../kids/input'
import { enterKids, loadKidInput } from '../kids/input'
import { KID_LESSONS, PLANETS, kidLesson, planetOf } from '../kids/lessons'
import type { KidsProgress } from '../kids/progress'
import { KIDS_KEY, addKidSeconds, cleanName, hasSticker, isDone, isOpen, kidDay, loadKids, nextKidLesson, recordKid, starsFor, totalStars, updateKids } from '../kids/progress'
import { cheer, hush } from '../kids/sound'
import { Pick } from '../kids/ui/Art'
import { GrownUps, HoldButton } from '../kids/ui/GrownUps'
import { InputSheet } from '../kids/ui/InputSheet'
import { LessonPlayer } from '../kids/ui/LessonPlayer'
import { TuneUp } from '../kids/ui/TuneUp'

type Screen =
  | { at: 'home' }
  | { at: 'input'; then: string | null } // then: the lesson to start once the input is picked
  | { at: 'tune' }
  | { at: 'grown' }
  | { at: 'lesson'; id: string }
  | { at: 'done'; id: string; stars: number; sticker: boolean }

const TICK_SEC = 5
const IDLE_MS = 60000 // away from the guitar and the screen this long: the clock stops
const REST_SEC = 15 * 60 // a day's playing after which Pick suggests a rest

export function KidsMode({ onExit }: { onExit: () => void }) {
  const [p, setP] = useState<KidsProgress>(loadKids)
  const [input, setInput] = useState<KidInput | null>(loadKidInput)
  const [screen, setScreen] = useState<Screen>({ at: 'home' })
  const e = useEngineState()
  const inLesson = screen.at === 'lesson'

  useEffect(() => enterKids(), [])
  useEffect(() => hush, [])

  // The account may bring a newer copy, or another window may have changed it.
  useEffect(() => {
    const on = (ev: StorageEvent) => {
      if (ev.key === null || ev.key === KIDS_KEY) setP(loadKids())
    }
    const fresh = () => setP(loadKids())
    window.addEventListener('storage', on)
    window.addEventListener('focus', fresh)
    return () => {
      window.removeEventListener('storage', on)
      window.removeEventListener('focus', fresh)
    }
  }, [])

  // Time played, in lessons only, while something is going on.
  const touched = useRef(0)
  useEffect(() => {
    if (!inLesson) return
    holdReload('kids', true)
    const touch = () => void (touched.current = performance.now())
    touch()
    const offNote = engine.notes.on(touch)
    window.addEventListener('pointerdown', touch, true)
    window.addEventListener('keydown', touch, true)
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || performance.now() - touched.current > IDLE_MS) return
      setP(updateKids((x) => addKidSeconds(x, TICK_SEC)))
    }, TICK_SEC * 1000)
    return () => {
      holdReload('kids', false)
      offNote()
      window.removeEventListener('pointerdown', touch, true)
      window.removeEventListener('keydown', touch, true)
      window.clearInterval(id)
    }
  }, [inLesson])

  const home = useCallback(() => setScreen({ at: 'home' }), [])
  const change = (x: Partial<KidsProgress>) => setP(updateKids((o) => ({ ...o, ...x, setAt: Date.now() })))
  // Guitar chosen but not connected (unplugged, or a new day): ask again before a lesson.
  const ready = input === 'screen' || (input !== null && e.running)
  const open = (id: string) => setScreen(ready ? { at: 'lesson', id } : { at: 'input', then: id })

  const finish = (id: string, scores: number[]) => {
    const stars = starsFor(scores)
    const planet = planetOf(id)
    const had = planet ? hasSticker(p, planet.id) : true
    const next = updateKids((x) => recordKid(x, id, stars))
    setP(next)
    setScreen({ at: 'done', id, stars, sticker: !had && planet !== undefined && hasSticker(next, planet.id) })
    void cheer()
  }

  if (!p.name) return <Hello onName={(name) => change({ name })} onExit={onExit} />

  const lesson = screen.at === 'lesson' ? kidLesson(screen.id) : undefined
  return (
    <div className="kids">
      {lesson ? (
        <LessonPlayer key={lesson.id} lesson={lesson} input={input ?? 'screen'} voice={p.voice} onFinish={(s) => finish(lesson.id, s)} onQuit={home} />
      ) : (
        <>
          <header className="kd-top">
            <button className="kd-home" onClick={home} aria-label="Home">
              <Pick size={44} />
              <b>{p.name}</b>
            </button>
            <span className="kd-stars" aria-label={`${totalStars(p)} stars`}>
              ★ {totalStars(p)}
            </span>
            <div className="kd-top-right">
              <button className="kd-small" onClick={() => setScreen({ at: 'input', then: null })}>
                {input === 'screen' ? '👆 Screen' : ready ? '🎸 Guitar on' : '🎸 Connect guitar'}
              </button>
              {input !== 'screen' && ready && (
                <button className="kd-small" onClick={() => setScreen({ at: 'tune' })}>
                  Tune up
                </button>
              )}
              <button className="kd-small" aria-pressed={p.voice} onClick={() => change({ voice: !p.voice })}>
                {p.voice ? '🔊 Reading on' : '🔈 Reading off'}
              </button>
              <HoldButton onHeld={() => setScreen({ at: 'grown' })} />
            </div>
          </header>
          {screen.at === 'home' && <Home p={p} onOpen={open} />}
          {screen.at === 'input' && (
            <InputSheet
              value={input}
              onPick={(x) => {
                setInput(x)
                setScreen(screen.then ? { at: 'lesson', id: screen.then } : { at: 'home' })
              }}
            />
          )}
          {screen.at === 'tune' && <TuneUp onDone={home} />}
          {screen.at === 'grown' && <GrownUps p={p} onChange={change} onClose={home} onExit={onExit} />}
          {screen.at === 'done' && <Done p={p} s={screen} onOpen={open} onHome={home} />}
        </>
      )}
    </div>
  )
}

function Hello({ onName, onExit }: { onName: (n: string) => void; onExit: () => void }) {
  const [name, setName] = useState('')
  const ok = cleanName(name)
  return (
    <div className="kids">
      <header className="kd-top">
        <div className="kd-top-right">
          <button className="kd-small" onClick={onExit}>
            Back to Fretwise
          </button>
        </div>
      </header>
      <form
        className="kd-card kd-hello"
        onSubmit={(ev) => {
          ev.preventDefault()
          if (ok) onName(ok)
        }}
      >
        <Pick size={150} />
        <h2>Hi, I'm Pick! What's your name?</h2>
        <input type="text" value={name} maxLength={20} autoFocus aria-label="Your name" onChange={(ev) => setName(ev.target.value)} />
        <button className="kd-big go" disabled={!ok}>
          Let's go!
        </button>
      </form>
    </div>
  )
}

const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)

function Home({ p, onOpen }: { p: KidsProgress; onOpen: (id: string) => void }) {
  const next = nextKidLesson(p)
  const nextL = next ? kidLesson(next) : undefined
  return (
    <div className="kd-map">
      <div className="kd-hero">
        {nextL ? (
          <button className="kd-big go huge" onClick={() => onOpen(nextL.id)} autoFocus>
            <span aria-hidden>▶</span> {Object.keys(p.lessons).length ? 'Next' : 'Start'}: {nextL.title}
          </button>
        ) : (
          <p className="kd-all">You visited every planet! Play any song again.</p>
        )}
      </div>
      {PLANETS.map((pl) => (
        <section key={pl.id} className="kd-planet" style={{ '--planet': pl.colour } as React.CSSProperties} aria-label={pl.title}>
          <div className="kd-globe" aria-hidden>
            <span className={hasSticker(p, pl.id) ? 'won' : ''}>{pl.sticker}</span>
          </div>
          <div className="kd-planet-main">
            <h2>{pl.title}</h2>
            <ul>
              {pl.lessons.map((l) => {
                const r = p.lessons[l.id]
                const canOpen = isOpen(p, l.id)
                return (
                  <li key={l.id}>
                    <button className={`kd-node${r ? ' got' : ''}${l.id === next ? ' next' : ''}`} disabled={!canOpen} onClick={() => onOpen(l.id)}>
                      <b>{l.title}</b>
                      <span aria-label={r ? `${r.stars} of 3 stars` : canOpen ? 'open' : 'locked'}>{r ? starText(r.stars) : canOpen ? '▶' : '🔒'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      ))}
    </div>
  )
}

const DONE_WORDS = ['', 'You did it', 'Well played', 'Amazing']

function Done({ p, s, onOpen, onHome }: { p: KidsProgress; s: Extract<Screen, { at: 'done' }>; onOpen: (id: string) => void; onHome: () => void }) {
  const planet = planetOf(s.id)
  const next = nextKidLesson(p)
  const nextL = next ? kidLesson(next) : undefined
  const [today] = useState(() => kidDay(new Date()))
  const rest = (p.days[today] ?? 0) >= REST_SEC
  const all = KID_LESSONS.every((l) => isDone(p, l.id))
  return (
    <section className="kd-card kd-done" aria-live="polite">
      <Pick mood="wow" size={120} />
      <h2>
        {DONE_WORDS[s.stars]}, {p.name}!
      </h2>
      <p className="kd-done-stars" aria-label={`${s.stars} of 3 stars`}>
        {[1, 2, 3].map((n) => (
          <span key={n} className={n <= s.stars ? 'on' : ''} style={{ animationDelay: `${n * 0.18}s` }}>
            ★
          </span>
        ))}
      </p>
      {s.sticker && planet && (
        <p className="kd-won">
          <span aria-hidden>{planet.sticker}</span> {planet.stickerName} joined your band!
        </p>
      )}
      {s.sticker && all && <p className="kd-won">You finished the whole tour!</p>}
      {rest && <p>You played a lot today. Give your fingers a rest!</p>}
      <div className="kd-actions">
        <button className="kd-big listen" onClick={() => onOpen(s.id)}>
          Again
        </button>
        {nextL && !rest ? (
          <button className="kd-big go" onClick={() => onOpen(nextL.id)} autoFocus>
            Next: {nextL.title}
          </button>
        ) : (
          <button className="kd-big go" onClick={onHome} autoFocus>
            Home
          </button>
        )}
        {nextL && !rest && (
          <button className="kd-small" onClick={onHome}>
            Home
          </button>
        )}
      </div>
    </section>
  )
}
