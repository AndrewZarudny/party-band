// The pad's sample browser: search every built-in sound (made in code, the band's drums, and the recorded CC0
// vocal pack) and your saved loops ("My loops"), hear it, put it on the pad. Search reads names, tags, moods,
// keys and tempos; quick picks under the box add a word. Keys: type to search,
// ↑ ↓ move (and play), Space plays or stops, Enter puts it on the pad, Esc closes.
import { useEffect, useMemo, useRef, useState } from 'react'
import { QUICK_SEARCHES, SOUNDS, searchSounds } from './sounds'
import type { SoundFilter } from './sounds'
import { toggleFav, useSoundFavs } from './soundFavs'
import { PAD_KEYS, getPreviewVolume, loadPadFile, onPreview, previewSound, setPadSample, setPadSound, setPreviewVolume, stopPreview } from './pads'
import type { PadMeta } from './pads'
import { deleteSample, isSampleId, isVoiceId, refreshSamples, searchSamples, useSamples } from './samples'
import type { SavedSample } from './samples'
import { Icon } from '../components/Icon'

type Group = SoundFilter | 'My loops'
const GROUPS: Group[] = ['All', 'Favorites', 'My loops', 'Vocal pack', 'Vocals', 'Ambient', 'Christmas', 'Sci-fi', 'Jazz', 'Blues', 'Alt rock', 'Pop', 'Party', 'FX', 'Drums']

interface Item {
  id: string
  name: string
  group: string
  loops?: boolean
  desc?: string
  kind?: string
  credit?: { title: string; author: string; url: string }
}

/** Built-in sounds and saved loops matching the search, starred ones first. */
function findItems(query: string, group: Group, favs: string[], samples: SavedSample[]): Item[] {
  const mine: Item[] =
    group === 'My loops' || group === 'All' || group === 'Favorites'
      ? searchSamples(query, samples)
          .filter((x) => group !== 'Favorites' || favs.includes(x.id))
          .map((x) => ({
            id: x.id,
            name: x.name,
            group: 'My loops',
            loops: !isVoiceId(x.id),
            kind: isVoiceId(x.id) ? 'Voice take' : undefined,
            desc: `${x.sec.toFixed(1)} s, saved ${new Date(x.addedAt).toLocaleDateString()}`,
          }))
      : []
  const built: Item[] = group === 'My loops' ? [] : searchSounds(query, group, favs)
  const star = (id: string) => (favs.includes(id) ? 0 : 1)
  return [...mine, ...built].sort((a, b) => star(a.id) - star(b.id))
}

export function SampleBrowser({ pad, meta, onClose }: { pad: number; meta: PadMeta; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const favs = useSoundFavs()
  const samples = useSamples()
  useEffect(() => void refreshSamples(), [])
  const [group, setGroup] = useState<Group>(() => (favs.length ? 'Favorites' : 'All'))
  const [sel, setSel] = useState(() =>
    Math.max(
      0,
      searchSounds('', favs.length ? 'Favorites' : 'All', favs).findIndex((s) => s.id === meta.sound),
    ),
  )
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  // Starring a sound doesn't reorder the list under the pointer: the order is taken when the search changes.
  const [order, setOrder] = useState(favs)
  const list = useMemo(() => findItems(query, group, group === 'Favorites' ? favs : order, samples), [query, group, favs, order, samples])
  const at = Math.min(sel, Math.max(0, list.length - 1))
  const rows = useRef<HTMLDivElement>(null)
  const fileIn = useRef<HTMLInputElement>(null)

  const box = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const [pvol, setPvol] = useState(getPreviewVolume)
  useEffect(() => onPreview(setPlaying), [])
  // A key pressed with the focus outside the popup (after clicking a row, say) still belongs to it: Esc closes,
  // anything else goes back to the search box. Never to the pads or the looper behind.
  useEffect(() => {
    const h = (ev: KeyboardEvent) => {
      if (box.current?.contains(ev.target as Node)) return
      ev.stopPropagation()
      if (ev.key === 'Escape') {
        ev.preventDefault()
        onClose()
      } else search.current?.focus()
    }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [onClose])
  useEffect(() => () => stopPreview(), [])
  // Keep the chosen row in view.
  useEffect(() => {
    rows.current?.querySelector<HTMLElement>(`[data-row="${at}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [at, list])

  const choose = (id: string) => {
    if (isSampleId(id)) void setPadSample(pad, id)
    else setPadSound(pad, id)
    stopPreview()
    onClose()
  }
  const move = (d: number) => {
    if (!list.length) return
    const n = Math.max(0, Math.min(list.length - 1, at + d))
    setSel(n)
    void previewSound(list[n].id, meta.pitch ?? 0)
  }

  return (
    <div className="gig-modal-back" onPointerDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div
        ref={box}
        tabIndex={-1}
        className="gig-modal gig-browser"
        role="dialog"
        aria-modal="true"
        aria-label={`Choose a sound for pad ${pad + 1}`}
        // The browser has its own keys: none of them reach the pads or the looper.
        onKeyDownCapture={(ev) => {
          ev.stopPropagation()
          if (ev.key === 'Escape') {
            ev.preventDefault()
            onClose()
          } else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
            ev.preventDefault()
            move(ev.key === 'ArrowDown' ? 1 : -1)
          } else if (ev.key === 'Enter' && list[at]) {
            ev.preventDefault()
            choose(list[at].id)
          } else if ((ev.key === 'f' || ev.key === 'F') && (ev.target as HTMLElement).tagName !== 'INPUT' && list[at]) {
            ev.preventDefault()
            toggleFav(list[at].id)
          } else if (ev.key === ' ' && (ev.target as HTMLElement).tagName !== 'INPUT' && list[at]) {
            ev.preventDefault()
            void previewSound(list[at].id, meta.pitch ?? 0)
          }
        }}
      >
        <div className="gig-browser-head">
          <h3>
            Pad <kbd>{PAD_KEYS[pad].toUpperCase()}</kbd> · now: {meta.name}
          </h3>
          <label className="gig-browser-vol" title="How loud previews play (half by default)">
            Preview
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(pvol * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100
                setPvol(v)
                setPreviewVolume(v)
              }}
              aria-label="Preview volume"
            />
            <span>{Math.round(pvol * 100)}%</span>
          </label>
          <button className="btn small ghost" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <input
          ref={search}
          className="gig-browser-search"
          autoFocus
          placeholder={`Search ${SOUNDS.length} sounds: choir, ooh, breath, dreamy, Am, F#, 140 bpm…`}
          value={query}
          onChange={(ev) => {
            setQuery(ev.target.value)
            setOrder(favs)
            setSel(0)
          }}
        />
        <div className="gig-browser-quick" role="group" aria-label="Quick searches">
          {QUICK_SEARCHES.map((w) => {
            const on = ` ${query.toLowerCase()} `.includes(` ${w} `)
            return (
              <button
                key={w}
                className={`gig-browser-chip ${on ? 'on' : ''}`}
                onClick={() => {
                  const q = on ? ` ${query} `.replace(new RegExp(` ${w} `, 'i'), ' ').trim() : `${query.trim()} ${w}`.trim()
                  setQuery(q)
                  setOrder(favs)
                  setSel(0)
                  search.current?.focus()
                }}
              >
                {w}
              </button>
            )
          })}
        </div>
        <div className="gig-browser-groups" role="group" aria-label="Sound groups">
          {GROUPS.map((g) => (
            <button
              key={g}
              className={`btn small ${group === g ? 'on' : ''}`}
              onClick={() => {
                setGroup(g)
                setOrder(favs)
                setSel(0)
              }}
            >
              {g === 'Favorites' ? '★ Favorites' : g}
              <span className="gig-browser-n">{findItems(query, g, favs, samples).length}</span>
            </button>
          ))}
        </div>
        <div className="gig-browser-list" ref={rows} role="listbox" aria-label="Sounds">
          {list.length === 0 &&
            (group === 'Favorites' && !query ? (
              <p className="hint">No favorites yet. Press ☆ on any sound (or F) to star it; they show here and first everywhere.</p>
            ) : group === 'My loops' && !query ? (
              <p className="hint">No saved loops yet. Record a track in the looper, then press Save on it: it shows here, ready for any pad.</p>
            ) : (
              <p className="hint">Nothing matches “{query}”. Try fewer words, another word, or All.</p>
            ))}
          {list.map((s, i) => (
            <div
              key={s.id}
              data-row={i}
              role="option"
              aria-selected={i === at}
              className={`gig-browser-row ${i === at ? 'sel' : ''} ${meta.sound === s.id ? 'current' : ''}`}
              title={s.credit ? `"${s.credit.title}" by ${s.credit.author}, Freesound, CC0 (public domain)` : undefined}
              onClick={() => {
                setSel(i)
                void previewSound(s.id, meta.pitch ?? 0)
              }}
              onDoubleClick={() => choose(s.id)}
            >
              <button
                className={`gig-browser-play ${playing === s.id ? 'on' : ''}`}
                aria-label={playing === s.id ? `Stop ${s.name}` : `Play ${s.name}`}
                onClick={(ev) => {
                  ev.stopPropagation()
                  setSel(i)
                  void previewSound(s.id, meta.pitch ?? 0)
                }}
              >
                {playing === s.id ? <Icon name="stop" /> : <Icon name="play" />}
              </button>
              <button
                className={`gig-browser-star ${favs.includes(s.id) ? 'on' : ''}`}
                aria-label={favs.includes(s.id) ? `Unstar ${s.name}` : `Star ${s.name}`}
                title={favs.includes(s.id) ? 'Remove from favorites' : 'Add to favorites'}
                onClick={(ev) => {
                  ev.stopPropagation()
                  toggleFav(s.id)
                }}
              >
                {favs.includes(s.id) ? '★' : '☆'}
              </button>
              <span className="gig-browser-name">
                {s.name}
                {meta.sound === s.id && <span className="gig-browser-tag">on this pad</span>}
              </span>
              <span className="gig-browser-desc">{s.desc}</span>
              <span className="gig-browser-kind">
                {s.kind ?? s.group} · {s.loops ? '⟳ loop' : 'one shot'}
                {isSampleId(s.id) && (
                  <button
                    className={`btn small gig-browser-del ${confirmDel === s.id ? 'primary' : 'ghost'}`}
                    title="Delete this saved loop (pads that use it keep their copy)"
                    onClick={(ev) => {
                      ev.stopPropagation()
                      if (confirmDel !== s.id) return setConfirmDel(s.id)
                      setConfirmDel(null)
                      stopPreview()
                      void deleteSample(s.id)
                    }}
                    onBlur={() => setConfirmDel(null)}
                  >
                    {confirmDel === s.id ? 'Delete?' : <Icon name="trash" />}
                  </button>
                )}
              </span>
              <button
                className={`btn small ${i === at ? 'primary' : ''}`}
                onClick={(ev) => {
                  ev.stopPropagation()
                  choose(s.id)
                }}
              >
                Use
              </button>
            </div>
          ))}
        </div>
        <div className="gig-browser-foot">
          <span className="hint">↑ ↓ move and play · Space play/stop · F star · Enter use · Esc close</span>
          <button className="btn small" onClick={() => fileIn.current?.click()}>
            Load your own file…
          </button>
          <input
            ref={fileIn}
            type="file"
            accept="audio/*"
            hidden
            onChange={(ev) => {
              const f = ev.target.files?.[0]
              ev.target.value = ''
              if (f) void loadPadFile(pad, f).then(onClose)
            }}
          />
        </div>
      </div>
    </div>
  )
}
