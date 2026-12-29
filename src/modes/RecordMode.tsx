// The Record tab: a whole song on a timeline. Pieces (loops, drum beats, sounds, recordings, takes played here) sit on
// tracks against the bars; sections (Verse, Chorus…) run along the top and move with everything in them. A loaded song
// can be cut into sections and put back together in another order. Keys: Space play, R record, S split, Delete,
// ⌘D duplicate, ⌘Z undo, ← → a bar, Home the start.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { engine } from '../audio/engine'
import { useEngineState } from '../audio/hooks'
import { BpmField } from '../gig/BpmField'
import { clock, tapBpm } from '../gig/timing'
import { ClipView } from '../timeline/ClipView'
import type { Grab } from '../timeline/ClipView'
import { PIECE_TYPE, PiecesPanel } from '../timeline/PiecesPanel'
import * as M from '../timeline/model'
import type { Snap, Song } from '../timeline/model'
import { downbeatShift, pieceFor, pieceFromFile } from '../timeline/sources'
import type { Piece } from '../timeline/sources'
import { exportSong, play, player, position, record, seek, setClick, stop, toggle, usePlayer } from '../timeline/player'
import { createTimeline, deleteTimeline, edit, endMerge, openTimeline, redo, saveNow, setError, timeline, undo, useTimeline } from '../timeline/store'
import '../timeline/timeline.css'
import { Icon } from '../components/Icon'

const TRACK_COLORS = ['#d0a85c', '#5fbca5', '#86a8e8', '#c88ec8', '#dc7464', '#a6c77f']
const LANE = 72 // a track's height, as in timeline.css
const BAR = M.BEATS_PER_BAR
const ZOOMS = [3, 5, 8, 12, 18, 28, 44, 70] // pixels a beat

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null
  if (!el) return false
  if (el.tagName === 'INPUT') return !/^(checkbox|radio|range|button|submit)$/.test((el as HTMLInputElement).type)
  return el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName)
}

type Sel = { kind: 'clip' | 'section'; id: string } | null

const posText = (beat: number, bpm: number) => {
  const b = Math.floor(beat + 1e-6)
  return { bar: `${Math.floor(b / BAR) + 1}.${(b % BAR) + 1}`, time: clock(beat * M.beatSec(bpm)) }
}

/** The playhead line and the clock: moved straight on the page every frame, without redrawing the timeline. */
function usePlayhead(px: number, bpm: number, scroller: React.RefObject<HTMLDivElement | null>) {
  const line = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let id = 0
    let last = -1
    const draw = () => {
      const p = position()
      if (p !== last) {
        last = p
        if (line.current) line.current.style.transform = `translateX(${p * px}px)`
        const t = posText(p, bpm)
        if (text.current) text.current.textContent = `Bar ${t.bar}  ${t.time}`
        const s = scroller.current
        if (s && player().playing) {
          const x = p * px - s.scrollLeft
          if (x > s.clientWidth * 0.85 || x < 0) s.scrollLeft = Math.max(0, p * px - s.clientWidth * 0.15)
        }
      }
      id = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [px, bpm, scroller])
  return { line, text }
}

export function RecordMode({ onConnect }: { onConnect: () => void }) {
  const e = useEngineState()
  const { song, songs, canUndo, canRedo, error } = useTimeline()
  const pl = usePlayer()
  const [sel, setSel] = useState<Sel>(null)
  const [track, setTrackSel] = useState(song.tracks[0].id)
  const [zoom, setZoom] = useState(3)
  const [snap, setSnap] = useState<Snap>('bar')
  const [busy, setBusy] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const lanes = useRef<HTMLDivElement>(null)
  const taps = useRef<number[]>([])
  const px = ZOOMS[zoom]
  const { line, text } = usePlayhead(px, song.bpm, scroller)

  const onTrack = song.tracks.some((t) => t.id === track) ? track : song.tracks[0].id
  const clip = sel?.kind === 'clip' ? song.clips.find((c) => c.id === sel.id) : undefined
  const clipSrc = clip && M.sourceOf(song, clip)
  const secIdx = sel?.kind === 'section' ? song.sections.findIndex((s) => s.id === sel.id) : -1
  const section = secIdx >= 0 ? song.sections[secIdx] : undefined
  const end = M.songEnd(song)
  const bars = Math.max(32, Math.ceil(end / BAR) + 8)
  const width = bars * BAR * px
  // Bar numbers every 1, 2, 4… bars, so they never touch.
  const every = [1, 2, 4, 8, 16].find((n) => n * BAR * px >= 44) ?? 16

  // Leaving the tab stops the song and saves it.
  useEffect(
    () => () => {
      void stop()
      saveNow()
    },
    [],
  )

  /** Another song: stop this one (keeping a take being recorded), and start the next from its top. */
  const leave = (go: () => void) => {
    setSel(null)
    void stop().then(() => {
      go()
      seek(0)
    })
  }

  const place = useCallback((p: Piece, at: number | null, to: string) => {
    let id = ''
    const empty = timeline().song.clips.length === 0
    edit((s0) => {
      // The first piece with a tempo of its own sets the song's.
      const s = empty && p.bpm ? M.setBpm(s0, Math.round(p.bpm * 100) / 100) : s0
      // In the song's own beats: a recording keeps its speed, so at another tempo its first beat falls elsewhere on the grid.
      const start = (at ?? M.snapTo(position(), 'beat')) + (p.firstBeat !== undefined && p.bpm ? downbeatShift(p.firstBeat, s.bpm) : 0)
      const r = M.addClip(s, p.source, start, to, p.loop)
      id = r.id
      return r.song
    })
    const c = timeline().song.clips.find((x) => x.id === id)
    if (c) {
      setSel({ kind: 'clip', id })
      setTrackSel(c.track)
    }
  }, [])

  const add = async (get: (ctx: BaseAudioContext, s: Song) => Promise<Piece>, at: number | null, to: string) => {
    setBusy(true)
    setError(null)
    try {
      const s = timeline().song
      const p = await get(await engine.ensureContext(false), s)
      if (timeline().song.id === s.id) place(p, at, to)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }
  const addFiles = async (files: File[], at: number | null, to: string) => {
    for (const f of files) await add((ctx, s) => pieceFromFile(ctx, s, f), at, to)
  }

  // ---- Dragging a clip or its edges ----
  const beatAt = useCallback((clientX: number) => Math.max(0, (clientX - (lanes.current?.getBoundingClientRect().left ?? 0)) / px), [px])
  const trackAt = useCallback((clientY: number) => {
    const s = timeline().song
    const i = Math.floor((clientY - (lanes.current?.getBoundingClientRect().top ?? 0)) / LANE)
    return s.tracks[Math.max(0, Math.min(s.tracks.length - 1, i))].id
  }, [])

  const selectClip = useCallback((id: string) => {
    setSel({ kind: 'clip', id })
    const c = timeline().song.clips.find((x) => x.id === id)
    if (c) setTrackSel(c.track)
  }, [])

  const grab = useCallback(
    (ev: React.PointerEvent, id: string, how: Grab) => {
      if (ev.button !== 0) return
      ev.stopPropagation()
      selectClip(id)
      const c = timeline().song.clips.find((x) => x.id === id)
      if (!c) return
      const x0 = ev.clientX
      const key = `drag:${id}:${x0}:${ev.timeStamp}`
      const from = how === 'end' ? c.start + c.len : c.start
      let moved = false
      const move = (m: PointerEvent) => {
        if (!moved && Math.abs(m.clientX - x0) < 4 && Math.abs(m.clientY - ev.clientY) < 6) return
        moved = true
        // Alt (Option) moves freely, off the grid.
        const to = M.snapTo(from + (m.clientX - x0) / px, m.altKey ? 'off' : snap)
        const lane = how === 'move' ? trackAt(m.clientY) : ''
        edit((s) => (how === 'move' ? M.moveClip(s, id, to, lane) : how === 'start' ? M.trimStart(s, id, to) : M.trimEnd(s, id, to)), key)
      }
      const up = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', up)
        endMerge()
        selectClip(id)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', up)
    },
    [px, snap, selectClip, trackAt],
  )

  // ---- Edits on what's selected ----
  const split = useCallback(() => {
    const at = M.snapTo(position(), snap === 'off' ? 'off' : 'beat')
    if (sel?.kind === 'section') edit((s) => M.splitSection(s, at))
    else edit((s) => M.splitAt(s, at, sel?.id))
  }, [sel, snap])
  const remove = useCallback(() => {
    if (!sel) return
    edit((s) => (sel.kind === 'clip' ? M.removeClip(s, sel.id) : M.removeSection(s, sel.id)))
    setSel(null)
  }, [sel])
  const duplicate = useCallback(() => {
    if (!sel) return
    if (sel.kind === 'section') return edit((s) => M.duplicateSection(s, sel.id))
    let id = sel.id
    edit((s) => {
      const r = M.duplicateClip(s, sel.id)
      id = r.id
      return r.song
    })
    setSel({ kind: 'clip', id })
  }, [sel])

  useEffect(() => {
    const down = (ev: KeyboardEvent) => {
      if (isTyping(ev.target)) return
      const key = ev.key.toLowerCase()
      const cmd = ev.metaKey || ev.ctrlKey
      if (cmd && key === 'z') (ev.shiftKey ? redo : undo)()
      else if (cmd && key === 'd') duplicate()
      else if (cmd || ev.altKey) return
      else if (key === ' ') {
        if (!ev.repeat) void toggle()
      } else if (key === 'r') {
        if (!ev.repeat && e.running) void record(onTrack)
      } else if (key === 's') split()
      else if (key === 'delete' || key === 'backspace') remove()
      else if (key === 'home') seek(0)
      else if (key === 'arrowleft' || key === 'arrowright') {
        if ((ev.target as HTMLElement).tagName === 'INPUT') return // a slider moves itself
        const g = ev.shiftKey ? 1 : BAR
        const p = position()
        seek(key === 'arrowleft' ? Math.max(0, Math.ceil(p / g - 1e-6) - 1) * g : (Math.floor(p / g + 1e-6) + 1) * g)
      } else if (key === 'escape') setSel(null)
      else return
      ev.preventDefault()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [duplicate, split, remove, onTrack, e.running])

  const tap = () => {
    const now = performance.now() / 1000
    taps.current = [...taps.current.filter((t) => now - t < 4), now]
    const bpm = tapBpm(taps.current)
    if (bpm) edit((s) => M.setBpm(s, bpm), 'tap')
  }

  const drift = clip?.loop && clipSrc && clipSrc.kind === 'audio' && M.offGrid(clipSrc, song.bpm) ? clipSrc : null
  const starts = useMemo(() => song.sections.map((_, i) => M.sectionStart(song, i)), [song])
  const slider = (label: string, value: number, max: number, onChange: (v: number) => void, text: string) => (
    <label className="tl-slide">
      {label}
      <input type="range" min={0} max={max} step={max > 4 ? 0.1 : 0.01} value={value} onChange={(ev) => onChange(Number(ev.target.value))} onPointerUp={endMerge} />
      <span>{text}</span>
    </label>
  )

  return (
    <div className="tl">
      {/* ---- The song ---- */}
      <div className="tl-bar">
        <select aria-label="Open a song" value={song.id} onChange={(ev) => {
            const id = ev.target.value // read now: the menu shows the open song again before the take is saved
            leave(() => openTimeline(id))
          }}>
          {songs.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input className="tl-name" aria-label="Song name" value={song.name} maxLength={60} onChange={(ev) => edit((s) => ({ ...s, name: ev.target.value }), 'name')} onBlur={(ev) => (endMerge(), !ev.target.value.trim() && edit((s) => ({ ...s, name: 'Song' })))} />
        <button className="btn small" onClick={() => leave(createTimeline)}>
          New song
        </button>
        <button
          className={`btn small ${confirmDel ? 'primary' : 'ghost'}`}
          onBlur={() => setConfirmDel(false)}
          onClick={() => {
            if (!confirmDel) return setConfirmDel(true)
            setConfirmDel(false)
            leave(() => void deleteTimeline())
          }}
        >
          {confirmDel ? 'Delete this song for good?' : 'Delete'}
        </button>
        <span className="tl-gap" />
        <button className="btn small" disabled={!canUndo} onClick={undo} title="⌘Z">
          Undo
        </button>
        <button className="btn small" disabled={!canRedo} onClick={redo} title="⇧⌘Z">
          Redo
        </button>
        <button className="btn small" disabled={pl.exporting || !song.clips.length} onClick={() => void exportSong()} title="The whole song as a 24-bit stereo WAV">
          {pl.exporting ? 'Exporting…' : 'Export WAV'}
        </button>
      </div>

      {/* ---- Transport ---- */}
      <div className="tl-bar">
        <button className="btn small" onClick={() => seek(0)} aria-label="Back to the start" title="Home">
          <Icon name="rewind" />
        </button>
        <button className="btn primary tl-play" disabled={pl.recording !== null} onClick={() => void toggle()}>
          {pl.loading ? 'Loading…' : pl.playing ? <><Icon name="stop" /> Stop</> : <><Icon name="play" /> Play</>} <kbd>Space</kbd>
        </button>
        {e.running ? (
          <button className={`btn tl-rec ${pl.recording ? 'on' : ''}`} onClick={() => void record(onTrack)} title="Records your guitar from the playhead onto the chosen track, after four clicks">
            {pl.recording ? <><Icon name="stop" /> Stop recording</> : <><Icon name="record" /> Record guitar on {song.tracks.find((t) => t.id === onTrack)!.name}</>} <kbd>R</kbd>
          </button>
        ) : (
          <button className="btn" onClick={onConnect}>
            <Icon name="guitar" /> Connect your guitar to record
          </button>
        )}
        <span className="tl-clock" ref={text} />
        <label className="tl-field">
          <BpmField value={Math.round(song.bpm * 10) / 10} onChange={(bpm) => edit((s) => M.setBpm(s, bpm))} />
          BPM
        </label>
        <button className="btn small" onClick={tap}>
          Tap
        </button>
        <label className="tl-field">
          <input type="checkbox" checked={pl.click} onChange={(ev) => setClick(ev.target.checked)} />
          Click
        </label>
        <span className="tl-gap" />
        <label className="tl-field">
          Snap to
          <select value={snap} onChange={(ev) => setSnap(ev.target.value as Snap)}>
            <option value="bar">bars</option>
            <option value="beat">beats</option>
            <option value="off">nothing</option>
          </select>
        </label>
        <label className="tl-field">
          Zoom
          <input type="range" min={0} max={ZOOMS.length - 1} step={1} value={zoom} onChange={(ev) => setZoom(Number(ev.target.value))} />
        </label>
      </div>
      {error && (
        <p className="tl-err" role="alert">
          {error}{' '}
          <button className="btn small ghost" onClick={() => setError(null)}>
            Close
          </button>
        </p>
      )}

      {/* ---- The timeline ---- */}
      <div className="tl-grid">
        <div className="tl-heads">
          <div className="tl-corner">Sections</div>
          {song.tracks.map((t, i) => (
            <div key={t.id} className={`tl-head ${t.id === onTrack ? 'sel' : ''}`} style={{ ['--trk' as string]: TRACK_COLORS[i % TRACK_COLORS.length] }} onPointerDown={() => setTrackSel(t.id)}>
              <div className="tl-head-top">
                <input aria-label={`Name of track ${i + 1}`} value={t.name} maxLength={24} onChange={(ev) => edit((s) => M.setTrack(s, t.id, { name: ev.target.value }), `tn:${t.id}`)} onBlur={endMerge} />
                <button className={t.mute ? 'on' : ''} aria-pressed={t.mute} aria-label={`Mute ${t.name}`} title="Mute" onClick={() => edit((s) => M.setTrack(s, t.id, { mute: !t.mute }))}>
                  M
                </button>
                <button className={t.solo ? 'on' : ''} aria-pressed={t.solo} aria-label={`Solo ${t.name}`} title="Solo" onClick={() => edit((s) => M.setTrack(s, t.id, { solo: !t.solo }))}>
                  S
                </button>
                <button
                  aria-label={`Remove ${t.name}`}
                  title="Remove the track and its clips (Undo brings it back)"
                  disabled={song.tracks.length < 2}
                  onClick={() => edit((s) => M.removeTrack(s, t.id))}
                >
                  ✕
                </button>
              </div>
              <input type="range" aria-label={`Volume of ${t.name}`} min={0} max={1.5} step={0.01} value={t.vol} onChange={(ev) => edit((s) => M.setTrack(s, t.id, { vol: Number(ev.target.value) }), `tv:${t.id}`)} onPointerUp={endMerge} />
            </div>
          ))}
          <button className="btn small tl-addtrack" onClick={() => edit(M.addTrack)}>
            ＋ Track
          </button>
        </div>
        <div className="tl-scroll" ref={scroller}>
          <div className="tl-inner" style={{ width, ['--bar' as string]: `${BAR * px}px`, ['--beat' as string]: `${px}px` }}>
            <div
              className="tl-ruler"
              onPointerDown={(ev) => {
                seek(M.snapTo(beatAt(ev.clientX), ev.altKey ? 'off' : 'beat'))
              }}
            >
              {Array.from({ length: Math.ceil(bars / every) }, (_, i) => (
                <span key={i} style={{ left: i * every * BAR * px }}>
                  {i * every + 1}
                </span>
              ))}
            </div>
            <div className="tl-sections">
              {song.sections.map((s, i) => (
                <button key={s.id} className={`tl-section c${i % 6} ${sel?.id === s.id ? 'sel' : ''}`} style={{ left: starts[i] * px, width: s.len * px }} onClick={() => setSel({ kind: 'section', id: s.id })} title={`${s.name}: ${s.len / BAR} bars`}>
                  {s.name}
                </button>
              ))}
              <span className="tl-addsec" style={{ left: M.sectionsEnd(song) * px + 6 }}>
                <select
                  aria-label="Add a section"
                  value=""
                  onChange={(ev) => {
                    const v = ev.target.value
                    if (v) edit((s) => (v === 'form' ? M.addForm(s) : M.addSection(s, v)))
                  }}
                >
                  <option value="">＋ Section</option>
                  {!song.sections.length && <option value="form">A whole form (intro, verses, choruses, outro)</option>}
                  {M.SECTION_NAMES.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </span>
            </div>
            <div
              ref={lanes}
              className={`tl-lanes ${px >= 12 ? 'beats' : ''}`}
              onPointerDown={(ev) => {
                setSel(null)
                setTrackSel(trackAt(ev.clientY))
                seek(M.snapTo(beatAt(ev.clientX), ev.altKey ? 'off' : 'beat'))
              }}
              onDragOver={(ev) => {
                if (ev.dataTransfer.types.includes(PIECE_TYPE) || ev.dataTransfer.types.includes('Files')) {
                  ev.preventDefault()
                  ev.dataTransfer.dropEffect = 'copy'
                }
              }}
              onDrop={(ev) => {
                ev.preventDefault()
                const raw = beatAt(ev.clientX)
                // The bar (or beat) it was dropped in.
                const g = snap === 'bar' ? BAR : 1
                const at = snap === 'off' ? raw : Math.floor(raw / g) * g
                const to = trackAt(ev.clientY)
                const id = ev.dataTransfer.getData(PIECE_TYPE)
                if (id) void add((ctx, s) => pieceFor(ctx, s, id), at, to)
                else if (ev.dataTransfer.files.length) void addFiles([...ev.dataTransfer.files], at, to)
              }}
            >
              {song.tracks.map((t, i) => (
                <div key={t.id} className={`tl-lane ${t.id === onTrack ? 'sel' : ''} ${M.audible(song, t) ? '' : 'quiet'}`}>
                  {song.clips
                    .filter((c) => c.track === t.id)
                    .map((c) => {
                      const src = M.sourceOf(song, c)!
                      return <ClipView key={c.id} clip={c} src={src} bpm={song.bpm} pxPerBeat={px} color={TRACK_COLORS[i % TRACK_COLORS.length]} selected={sel?.id === c.id} missing={pl.missing.includes(src.name)} onGrab={grab} onSelect={selectClip} />
                    })}
                </div>
              ))}
              {!song.clips.length && <p className="tl-empty">Drag a loop, a beat or an audio file here to start your song.</p>}
            </div>
            {section && <div className="tl-secshade" style={{ left: starts[secIdx] * px, width: section.len * px }} />}
            <div className="tl-playhead" ref={line} />
          </div>
        </div>
      </div>

      {/* ---- What's selected ---- */}
      <div className="tl-bar tl-sel">
        {clip && clipSrc ? (
          <>
            <b>{clipSrc.name}</b>
            <button className="btn small" onClick={split} title="Cuts it at the playhead">
              Split <kbd>S</kbd>
            </button>
            <button className="btn small" onClick={duplicate} title="⌘D">
              Duplicate
            </button>
            <button className="btn small" onClick={remove}>
              Delete
            </button>
            <label className="tl-field">
              <input type="checkbox" checked={clip.loop} onChange={(ev) => edit((s) => M.setLoop(s, clip.id, ev.target.checked))} />
              Repeat
            </label>
            {slider('Volume', clip.gain, 2, (v) => edit((s) => M.setClip(s, clip.id, { gain: v }), `g:${clip.id}`), `${Math.round(clip.gain * 100)}%`)}
            {slider('Fade in', clip.fadeIn, 10, (v) => edit((s) => M.setClip(s, clip.id, { fadeIn: v }), `fi:${clip.id}`), `${clip.fadeIn.toFixed(1)} s`)}
            {slider('Fade out', clip.fadeOut, 10, (v) => edit((s) => M.setClip(s, clip.id, { fadeOut: v }), `fo:${clip.id}`), `${clip.fadeOut.toFixed(1)} s`)}
            {drift && (
              <span className="hint">
                This loop doesn't fit the bars at {Math.round(song.bpm * 10) / 10} BPM.{' '}
                <button
                  className="btn small ghost"
                  onClick={() => {
                    const beats = Math.max(1, Math.round(drift.sec / M.beatSec(song.bpm)))
                    edit((s) => M.setBpm(s, Math.round(((beats * 60) / drift.sec) * 100) / 100))
                  }}
                >
                  Set the song to its tempo
                </button>
              </span>
            )}
          </>
        ) : section ? (
          <>
            <input aria-label="Section name" value={section.name} maxLength={24} onChange={(ev) => edit((s) => M.renameSection(s, section.id, ev.target.value), `sn:${section.id}`)} onBlur={endMerge} />
            <label className="tl-field">
              <input type="number" min={1} max={256} value={Math.round((section.len / BAR) * 100) / 100} onChange={(ev) => Number(ev.target.value) >= 0.25 && edit((s) => M.resizeSection(s, section.id, Number(ev.target.value) * BAR))} />
              bars
            </label>
            <button className="btn small" disabled={secIdx === 0} onClick={() => edit((s) => M.moveSection(s, section.id, -1))}>
              ← Move earlier
            </button>
            <button className="btn small" disabled={secIdx === song.sections.length - 1} onClick={() => edit((s) => M.moveSection(s, section.id, 1))}>
              Move later →
            </button>
            <button className="btn small" onClick={duplicate} title="Copies the section with everything in it (⌘D)">
              Duplicate
            </button>
            <button className="btn small" onClick={split} title="Makes two sections, cut at the playhead">
              Split at playhead <kbd>S</kbd>
            </button>
            <button className="btn small" onClick={remove} title="Takes out the section with everything in it">
              Delete
            </button>
            <button className="btn small" onClick={() => (seek(starts[secIdx]), void play())}>
              <Icon name="play" /> Play from here
            </button>
          </>
        ) : (
          <>
            <button className="btn small" onClick={() => edit((s) => M.splitSection(s, M.snapTo(position(), 'beat')))} title="Everything before the playhead becomes one section, to move or repeat as a block">
              Cut a section at the playhead
            </button>
            <button className="btn small" onClick={split} title="Cuts every track at the playhead">
              Split all tracks <kbd>S</kbd>
            </button>
            <span className="hint">Click a clip or a section to change it. Drag a clip's right edge to repeat a loop. Hold Option to drag off the grid.</span>
          </>
        )}
      </div>

      <PiecesPanel busy={busy} onAdd={(id) => void add((ctx, s) => pieceFor(ctx, s, id), null, onTrack)} onFiles={(f) => void addFiles(f, null, onTrack)} />
    </div>
  )
}
