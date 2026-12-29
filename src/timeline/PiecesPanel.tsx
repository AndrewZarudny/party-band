// The pieces to build a song from: your loops, drum beats, sounds, the recordings in Songs, and audio files. Press ▶ to
// hear one, Add to put it at the playhead, or drag it onto a track.
import { useEffect, useRef, useState } from 'react'
import { BEATS } from '../gig/beatPatterns'
import { onPreview, previewSound, stopPreview } from '../gig/pads'
import { refreshSamples, searchSamples, useSamples } from '../gig/samples'
import { searchSounds } from '../gig/sounds'
import { listRecordingIds } from './sources'
import { Icon } from '../components/Icon'

/** What a dragged piece carries: its id. */
export const PIECE_TYPE = 'application/x-fretwise-piece'

const TABS = ['My loops', 'Drum beats', 'Sounds', 'Songs'] as const
type Tab = (typeof TABS)[number]

interface Row {
  id: string
  name: string
  desc: string
  preview: boolean
}

export function PiecesPanel({ onAdd, onFiles, busy }: { onAdd: (id: string) => void; onFiles: (files: File[]) => void; busy: boolean }) {
  const [tab, setTab] = useState<Tab>('My loops')
  const [query, setQuery] = useState('')
  const [playing, setPlaying] = useState<string | null>(null)
  const [recs, setRecs] = useState<string[]>([])
  const samples = useSamples()
  const fileIn = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void refreshSamples()
    void listRecordingIds().then(setRecs, () => {})
    const off = onPreview(setPlaying)
    return () => {
      off()
      stopPreview()
    }
  }, [])

  const has = (text: string) => query.toLowerCase().split(/\s+/).every((w) => text.toLowerCase().includes(w))
  const rows: Row[] =
    tab === 'My loops'
      ? searchSamples(query, samples).map((s) => ({ id: s.id, name: s.name, desc: `${s.sec.toFixed(1)} s`, preview: true }))
      : tab === 'Drum beats'
        ? BEATS.filter((b) => has(`${b.name} ${b.style} ${b.desc}`)).map((b) => ({ id: `beat:${b.id}`, name: b.name, desc: `${b.style}, suits ${b.bpm} BPM`, preview: true }))
        : tab === 'Sounds'
          ? searchSounds(query, 'All')
              .filter((s) => !s.id.startsWith('beat:'))
              .map((s) => ({ id: s.id, name: s.name, desc: `${s.group}, ${s.loops ? 'loop' : 'one shot'}`, preview: true }))
          : recs.filter(has).map((id) => {
              const [title, artist] = id.split('|')
              return { id: `rec:${id}`, name: title || id, desc: artist ?? '', preview: false }
            })

  const empty = query
    ? `Nothing matches "${query}".`
    : tab === 'My loops'
      ? 'No saved loops yet. Record a track in the Gig tab and press Save on it: it shows here.'
      : 'No recordings yet. Add one to a song in the Songs tab, or load an audio file here.'

  return (
    <section className="tl-pieces" aria-label="Pieces">
      <div className="tl-pieces-head">
        <h3>Pieces</h3>
        <div className="tl-seg" role="group" aria-label="Kind of piece">
          {TABS.map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <input type="search" placeholder="Search" aria-label="Search the pieces" value={query} onChange={(ev) => setQuery(ev.target.value)} />
        <button className="btn small" disabled={busy} onClick={() => fileIn.current?.click()} title="A whole song or any sound: WAV, FLAC, AIFF, M4A, MP3…">
          Load an audio file…
        </button>
        <input
          ref={fileIn}
          type="file"
          accept="audio/*"
          multiple
          hidden
          onChange={(ev) => {
            const f = [...(ev.target.files ?? [])]
            ev.target.value = ''
            if (f.length) onFiles(f)
          }}
        />
        <span className="hint">{busy ? 'Adding…' : 'Drag a piece onto a track, or press Add to put it at the playhead.'}</span>
      </div>
      <div className="tl-rows">
        {rows.length === 0 && <p className="hint">{empty}</p>}
        {rows.map((r) => (
          <div
            key={r.id}
            className="tl-row"
            draggable
            onDragStart={(ev) => {
              ev.dataTransfer.setData(PIECE_TYPE, r.id)
              ev.dataTransfer.effectAllowed = 'copy'
            }}
            onDoubleClick={() => onAdd(r.id)}
          >
            {r.preview && (
              <button className={`tl-row-play ${playing === r.id ? 'on' : ''}`} aria-label={`${playing === r.id ? 'Stop' : 'Play'} ${r.name}`} onClick={() => void previewSound(r.id)}>
                {playing === r.id ? <Icon name="stop" /> : <Icon name="play" />}
              </button>
            )}
            <span className="tl-row-name">
              {r.name}
              <small>{r.desc}</small>
            </span>
            <button className="btn small" disabled={busy} aria-label={`Add ${r.name}`} onClick={() => onAdd(r.id)}>
              Add
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
