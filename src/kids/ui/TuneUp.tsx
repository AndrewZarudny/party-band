// Kids mode tuner: one string at a time, thick to thin, with "tighter" and "looser" instead of cents.
import { useEffect, useRef, useState } from 'react'
import { engine } from '../../audio/engine'
import { STANDARD_TUNING, freqToMidiFloat } from '../../music/theory'
import { STRING_LETTERS, STRING_WORDS } from '../lessons'
import { deaf, playMidis } from '../sound'

const OK_CENTS = 8
const HOLD_FRAMES = 14 // in tune this long (about a quarter second) before it counts
const NEAR = 350 // cents: further away is another string or a wrong octave

export function TuneUp({ onDone }: { onDone: () => void }) {
  const [s, setS] = useState(0)
  const [cents, setCents] = useState<number | null>(null)
  const smooth = useRef<number | null>(null)
  const good = useRef(0)

  // Tuning is easier without the amp.
  useEffect(() => {
    engine.muteFor('kids-tuner', true)
    return () => engine.muteFor('kids-tuner', false)
  }, [])

  useEffect(() => {
    if (s > 5) return
    let last = 0
    smooth.current = null
    good.current = 0
    return engine.pitch.on((f) => {
      const now = performance.now()
      if (!f || deaf()) {
        if (now - last > 600) {
          smooth.current = null
          setCents(null)
        }
        return
      }
      const c = (freqToMidiFloat(f.freq) - STANDARD_TUNING[s]) * 100
      if (Math.abs(c) > NEAR) return
      last = now
      smooth.current = smooth.current === null ? c : smooth.current * 0.75 + c * 0.25
      setCents(Math.round(smooth.current))
      good.current = Math.abs(smooth.current) <= OK_CENTS ? good.current + 1 : 0
      if (good.current >= HOLD_FRAMES) {
        setCents(null)
        setS(s + 1)
      }
    })
  }, [s])

  const done = s > 5
  const at = Math.max(-100, Math.min(100, cents ?? 0))
  return (
    <section className="kd-card kd-tune">
      <h2>{done ? 'All in tune!' : 'Tune up'}</h2>
      {!done && (
        <>
          <p>
            Pluck the <b>{STRING_WORDS[s]}</b> string and let it ring. Ask a grown-up to help you turn the peg.
          </p>
          <div className="kd-tune-row" aria-hidden>
            {STRING_LETTERS.map((n, i) => (
              <span key={i} className={i < s ? 'got' : i === s ? 'now' : ''}>
                {i < s ? '✓' : n}
              </span>
            ))}
          </div>
          <div className="kd-tune-bar" aria-hidden>
            <i className="mid" />
            {cents !== null && <i className={`dot${Math.abs(cents) <= OK_CENTS ? ' in' : ''}`} style={{ left: `${50 + at * 0.45}%` }} />}
          </div>
          <p className="kd-tune-say" aria-live="polite">
            {cents === null ? 'Pluck!' : Math.abs(cents) <= OK_CENTS ? 'Just right, let it ring!' : cents < 0 ? 'Too low: make it tighter' : 'Too high: make it looser'}
          </p>
        </>
      )}
      <div className="kd-actions">
        {!done && (
          <>
            <button className="kd-big listen" onClick={() => void playMidis([STANDARD_TUNING[s]])}>
              <span aria-hidden>🔊</span> Hear it
            </button>
            <button className="kd-small" onClick={() => setS(s + 1)}>
              Next string
            </button>
          </>
        )}
        <button className={done ? 'kd-big go' : 'kd-small'} onClick={onDone}>
          {done ? "Let's play" : 'Close'}
        </button>
      </div>
    </section>
  )
}
