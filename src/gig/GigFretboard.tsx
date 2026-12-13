// A fretboard to peek at mid-set, folded away by default: the notes of a key and scale up to fret 15, roots
// marked. It follows the current idea's key unless you pick one yourself.
import { useState } from 'react'
import { Fretboard } from '../components/Fretboard'
import type { Marker } from '../components/Fretboard'
import { SHARP_NAMES, noteName, pc, positionsFor, prefersFlats } from '../music/theory'
import { FB_SCALES, keyFromText } from './fretKey'
import type { FbKey } from './fretKey'

interface Saved extends FbKey {
  open: boolean
  follow: boolean
}

function load(): Saved {
  try {
    const o = JSON.parse(localStorage.getItem('gig-fretboard') ?? '{}')
    return {
      open: o.open === true,
      follow: o.follow !== false,
      root: Number.isInteger(o.root) ? pc(o.root) : 9,
      scale: typeof o.scale === 'string' && FB_SCALES[o.scale] ? o.scale : 'minorPent',
    }
  } catch {
    return { open: false, follow: true, root: 9, scale: 'minorPent' }
  }
}

export function GigFretboard({ ideaText }: { ideaText: string }) {
  const [s, setS] = useState(load)
  const save = (p: Partial<Saved>) => {
    const n = { ...s, ...p }
    setS(n)
    try {
      localStorage.setItem('gig-fretboard', JSON.stringify(n))
    } catch {
      /* storage unavailable */
    }
  }
  const fromIdea = keyFromText(ideaText)
  const key: FbKey = s.follow && fromIdea ? fromIdea : s
  const def = FB_SCALES[key.scale]
  const flats = prefersFlats(key.root, def.minor)
  const pcs = def.intervals.map((i) => pc(key.root + i))
  const markers: Marker[] = positionsFor(pcs, 0, 15).map((p) => ({
    string: p.string,
    fret: p.fret,
    kind: pc(p.midi) === key.root ? 'root' : 'scale',
    label: noteName(p.midi, flats),
  }))
  const title = `${noteName(key.root, flats)} ${def.label.toLowerCase()}`

  return (
    <details className="gig-card gig-fretboard gig-o4" open={s.open} onToggle={(ev) => save({ open: (ev.target as HTMLDetailsElement).open })}>
      <summary>
        <h3 style={{ display: 'inline' }}>Fretboard</h3>
        <span className="gig-idea-count"> · {title}</span>
      </summary>
      <div className="gig-fb-controls">
        <select
          aria-label="Key"
          value={key.root}
          onChange={(e) => save({ root: Number(e.target.value), scale: key.scale, follow: false })}
        >
          {SHARP_NAMES.map((_, r) => (
            <option key={r} value={r}>
              {noteName(r, prefersFlats(r, def.minor))}
            </option>
          ))}
        </select>
        <select aria-label="Scale" value={key.scale} onChange={(e) => save({ scale: e.target.value, root: key.root, follow: false })}>
          {Object.entries(FB_SCALES).map(([id, d]) => (
            <option key={id} value={id}>
              {d.label}
            </option>
          ))}
        </select>
        <label title="Show the key of the idea on the card above">
          <input type="checkbox" checked={s.follow} onChange={(e) => save({ follow: e.target.checked, ...(fromIdea && !e.target.checked ? fromIdea : {}) })} /> Follow the idea
          {s.follow && !fromIdea ? ' (this idea names no key)' : ''}
        </label>
      </div>
      <div className="fb-scroll">
        <Fretboard markers={markers} maxFret={15} flats={flats} />
      </div>
    </details>
  )
}
