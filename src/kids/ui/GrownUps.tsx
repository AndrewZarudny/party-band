// The way out of Kids mode and the grown-up's page: behind a button that has to be held, so a child doesn't end up in
// the grown-up's lessons by a stray click.
import { useEffect, useRef, useState } from 'react'
import type { KidsProgress } from '../progress'
import { cleanName, isDone, kidWeek, totalStars } from '../progress'
import { KID_LESSONS } from '../lessons'

const HOLD_MS = 1200

export function HoldButton({ onHeld }: { onHeld: () => void }) {
  const [down, setDown] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const start = () => {
    window.clearTimeout(timer.current)
    setDown(true)
    timer.current = window.setTimeout(() => {
      setDown(false)
      onHeld()
    }, HOLD_MS)
  }
  const stop = () => {
    window.clearTimeout(timer.current)
    setDown(false)
  }
  const isKey = (k: string) => k === 'Enter' || k === ' '
  return (
    <button
      className={`kd-hold${down ? ' down' : ''}`}
      style={{ '--hold': `${HOLD_MS}ms` } as React.CSSProperties}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(ev) => ev.preventDefault()}
      onKeyDown={(ev) => isKey(ev.key) && !ev.repeat && start()}
      onKeyUp={(ev) => isKey(ev.key) && stop()}
      onBlur={stop}
    >
      <span>Grown-ups: hold</span>
    </button>
  )
}

const DAY = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export function GrownUps({ p, onChange, onClose, onExit }: { p: KidsProgress; onChange: (x: Partial<Pick<KidsProgress, 'name' | 'openAll'>>) => void; onClose: () => void; onExit: () => void }) {
  const [name, setName] = useState(p.name)
  const [week] = useState(() => kidWeek(p))
  const max = Math.max(600, ...week.map((d) => d.sec))
  const done = KID_LESSONS.filter((l) => isDone(p, l.id)).length
  const saveName = () => {
    const n = cleanName(name)
    if (n && n !== p.name) onChange({ name: n })
  }
  return (
    <section className="kd-card kd-grown">
      <h2>For grown-ups</h2>
      <p>
        <b>
          {done} of {KID_LESSONS.length}
        </b>{' '}
        lessons done, <b>{totalStars(p)}</b> of {KID_LESSONS.length * 3} stars.
      </p>
      <div className="kd-week" role="img" aria-label={`Minutes played, last 7 days: ${week.map((d) => Math.round(d.sec / 60)).join(', ')}`}>
        {week.map((d) => (
          <div key={d.day}>
            <small>{d.sec >= 30 ? `${Math.round(d.sec / 60)} min` : ''}</small>
            <i style={{ height: `${Math.round((60 * d.sec) / max)}px` }} />
            <span>{DAY[new Date(`${d.day}T12:00`).getDay()]}</span>
          </div>
        ))}
      </div>
      <ul>
        <li>Five to ten minutes a day works better than one long session.</li>
        <li>Sore fingertips are normal at first. Stop when they hurt; the open-string games need no pressing.</li>
        <li>Tune the guitar before each session, or the app won't recognise the notes.</li>
        <li>This progress and time are kept apart from yours.</li>
      </ul>
      <label className="kd-field">
        Name
        <input type="text" value={name} maxLength={20} onChange={(ev) => setName(ev.target.value)} onBlur={saveName} />
      </label>
      <label className="kd-field">
        <input type="checkbox" checked={p.openAll} onChange={(ev) => onChange({ openAll: ev.target.checked })} />
        Open all lessons (no need to go in order)
      </label>
      <div className="kd-actions">
        <button className="kd-small" onClick={onClose}>
          Stay in Kids mode
        </button>
        <button className="kd-big go" onClick={onExit}>
          Back to Fretwise
        </button>
      </div>
    </section>
  )
}
