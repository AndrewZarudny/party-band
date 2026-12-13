// The Gig tab: everything for a one-person live looping set on one screen. Tones from the Tone builder as
// one-tap buttons, a four-track looper locked to one length, an eight-pad sampler, tempo and click, and a
// recorder for the whole set. Keys: Q W E R the tracks, 1–8 the pads, Space play/stop, Esc stop everything.
import { useEffect, useReducer, useRef, useState } from 'react'
import { useEngineState, useLevel } from '../audio/hooks'
import type { TonePreset } from '../audio/presets'
import { BUILT_IN, applyTone, currentSetup, favoritePresets, loadPresets, onSetup } from '../audio/presets'
import type { DrumPiece } from '../audio/sampler/types'
import { setBusLevel } from '../gig/bus'
import { PADS, PAD_KEYS, clearPad, hitPad, loadPadFile, recordPad, setPad, setPadKit, stopPads, usePads, warmPads } from '../gig/pads'
import { useSetRecorder, startSet, stopSet } from '../gig/recorder'
import { clock, tapBpm } from '../gig/timing'
import { TRACKS, clearAll, clearTrack, gigLoop, selectTrack, setLoopPrefs, setTrackMix, stopAll, togglePlay, trackMain, trackPeaks, undoTrack, useGigLoop, warmUp } from '../gig/tracks'
import type { TrackView } from '../gig/tracks'
import '../gig/gig.css'

const TRACK_KEYS = ['q', 'w', 'e', 'r']
const TRACK_COLORS = ['#d0a85c', '#5fbca5', '#86a8e8', '#c88ec8']

const KIT: { piece: DrumPiece; name: string }[] = [
  { piece: 'kick', name: 'Kick' },
  { piece: 'snare', name: 'Snare' },
  { piece: 'hatClosed', name: 'Hi-hat' },
  { piece: 'rimshot', name: 'Rim' },
]

function trackLabel(t: TrackView, first: boolean, freeMode: boolean): string {
  if (t.armed) return 'Waiting for the top'
  switch (t.state) {
    case 'idle':
      return '● Record'
    case 'recording':
      return first && freeMode ? '■ Close the loop' : 'Recording…'
    case 'playing':
      return '＋ Overdub'
    case 'overdubbing':
      return 'Overdub off'
    case 'stopped':
      return '▶ Play'
  }
}

function Ring({ pos, color, active }: { pos: number; color: string; active: boolean }) {
  const r = 26
  const c = 2 * Math.PI * r
  return (
    <svg className="gig-ring" viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r={r} className="gig-ring-bg" />
      {active && <circle cx="32" cy="32" r={r} stroke={color} className="gig-ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - pos)} />}
    </svg>
  )
}

/**
 * Each track's level, about 20 times a second, and which playing tracks have stayed silent for a whole loop
 * (they recorded nothing: the app wasn't getting the guitar's sound).
 */
function useTrackMeters(lp: ReturnType<typeof useGigLoop>) {
  const [m, setM] = useState<{ peaks: number[]; silent: boolean[] }>(() => ({ peaks: Array(TRACKS).fill(0), silent: Array(TRACKS).fill(false) }))
  const state = useRef(lp)
  useEffect(() => {
    state.current = lp
  })
  useEffect(() => {
    const loud: number[] = Array(TRACKS).fill(0) // last time each track made a sound (ms)
    const since: number[] = Array(TRACKS).fill(0) // when each track started playing (ms)
    const id = window.setInterval(() => {
      const lpNow = state.current
      const peaks = trackPeaks()
      const now = performance.now()
      const wait = Math.max(1500, lpNow.loopSec * 1000 + 500)
      const silent = lpNow.tracks.map((t, i) => {
        const on = t.state === 'playing' || t.state === 'overdubbing'
        if (!on) since[i] = 0
        else if (!since[i]) since[i] = now
        if (peaks[i] > 0.003) loud[i] = now
        return on && now - since[i] > wait && now - loud[i] > wait
      })
      setM({ peaks, silent })
    }, 50)
    return () => window.clearInterval(id)
  }, [])
  return m
}

function useSetup() {
  const [, force] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onSetup(force), [])
  return currentSetup()
}

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null
  if (!el) return false
  // A checkbox, slider or button keeps the keys working; only text boxes and menus take them.
  if (el.tagName === 'INPUT') return !/^(checkbox|radio|range|button|submit)$/.test((el as HTMLInputElement).type)
  return el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName)
}

export function GigMode({ onConnect }: { onConnect: () => void }) {
  const e = useEngineState()
  const level = useLevel()
  const lp = useGigLoop()
  const pads = usePads()
  const rec = useSetRecorder()
  const setup = useSetup()
  // Starred tones first (in star order), then the rest; re-read when a star changes (onSetup re-renders).
  const favs = favoritePresets()
  const presets: TonePreset[] = [...favs, ...[...loadPresets(), ...BUILT_IN].filter((p) => !favs.some((f) => f.id === p.id))]
  const [editing, setEditing] = useState<number | null>(null)
  const [mix, setMix] = useState(() => {
    try {
      return { loops: 1, pads: 1, ...(JSON.parse(localStorage.getItem('gig-mix') ?? '{}') as { loops?: number; pads?: number }) }
    } catch {
      return { loops: 1, pads: 1 }
    }
  })
  const meters = useTrackMeters(lp)
  const taps = useRef<number[]>([])
  const fileIn = useRef<HTMLInputElement>(null)

  useEffect(() => {
    warmUp()
    void warmPads().then(() => {
      setBusLevel('loops', mix.loops)
      setBusLevel('pads', mix.pads)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const changeMix = (k: 'loops' | 'pads', v: number) => {
    const m = { ...mix, [k]: v }
    setMix(m)
    setBusLevel(k, v)
    try {
      localStorage.setItem('gig-mix', JSON.stringify(m))
    } catch {
      /* storage unavailable */
    }
  }

  // The keyboard: tracks, pads, play/stop, stop everything.
  useEffect(() => {
    const down = (ev: KeyboardEvent) => {
      if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey || isTyping(ev.target)) return
      const key = ev.key.toLowerCase()
      const t = TRACK_KEYS.indexOf(key)
      const p = PAD_KEYS.indexOf(key)
      if (t >= 0) void trackMain(t)
      else if (p >= 0) void hitPad(p)
      else if (key === ' ') togglePlay()
      else if (key === 'escape') {
        stopAll()
        stopPads()
      } else if (key === 'arrowright') selectTrack(gigLoop().selected + 1)
      else if (key === 'arrowleft') selectTrack(gigLoop().selected - 1)
      else return
      ev.preventDefault()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  const tap = () => {
    const now = performance.now() / 1000
    taps.current = [...taps.current.filter((t) => now - t < 4), now]
    const bpm = tapBpm(taps.current)
    if (bpm) setLoopPrefs({ bpm })
  }

  const hasLoop = lp.loopSec > 0 || lp.tracks.some((t) => t.state !== 'idle')
  const firstIdx = lp.tracks.findIndex((t) => t.state !== 'idle')
  const ed = editing !== null ? pads.pads[editing] : null
  const meter = Math.min(1, Math.sqrt(level) * 3)

  return (
    <div className="gig">
      {/* ---- Top: input, set recorder ---- */}
      <header className="gig-top">
        <div className="gig-input">
          {e.running ? (
            <>
              <span className="gig-label">Guitar</span>
              <div className="gig-meter" aria-label="Input level">
                <div style={{ width: `${meter * 100}%` }} className={meter > 0.9 ? 'hot' : ''} />
              </div>
            </>
          ) : (
            <button className="btn primary" onClick={onConnect}>
              🎸 Connect your guitar
            </button>
          )}
        </div>
        <div className="gig-set">
          {rec.on ? (
            <button className="btn gig-rec on" onClick={() => void stopSet()}>
              ■ Stop recording · {clock(rec.sec)}
            </button>
          ) : (
            <button className="btn gig-rec" onClick={() => void startSet()} title="Records guitar, loops and pads together as a 24-bit WAV">
              ● Record the set
            </button>
          )}
          {rec.last && !rec.on && (
            <a className="gig-last" href={rec.last.url} download={rec.last.name}>
              ⤓ {rec.last.name} ({clock(rec.last.sec)})
            </a>
          )}
        </div>
      </header>
      {rec.error && <p className="hint gig-err">{rec.error}</p>}

      {/* ---- Tones ---- */}
      <section className="gig-card">
        <div className="gig-head">
          <h3>Tone</h3>
          <button className="btn small ghost" onClick={() => window.dispatchEvent(new CustomEvent('fretwise-open-tab', { detail: 'tone' }))}>
            Edit in Tone builder
          </button>
        </div>
        <div className="gig-tones">
          {presets.map((p) => (
            <button key={p.id} className={`gig-tone ${setup.presetId === p.id ? 'on' : ''}`} onClick={() => void applyTone(p)}>
              {favs.some((f) => f.id === p.id) ? '★ ' : ''}
              {p.name}
            </button>
          ))}
        </div>
      </section>

      {/* ---- Looper ---- */}
      <section className="gig-card">
        <div className="gig-head">
          <h3>Looper</h3>
          <div className="gig-transport">
            <div className="seg" role="group" aria-label="Loop length">
              <button className={lp.mode === 'free' ? 'on' : ''} disabled={hasLoop} onClick={() => setLoopPrefs({ mode: 'free' })} title="Press to start, press again to close the loop">
                Free
              </button>
              <button className={lp.mode === 'bars' ? 'on' : ''} disabled={hasLoop} onClick={() => setLoopPrefs({ mode: 'bars' })} title="A count-in, then exactly this many bars">
                Bars
              </button>
            </div>
            {lp.mode === 'bars' && (
              <label className="gig-num">
                <input type="number" min={1} max={16} value={lp.bars} disabled={hasLoop} onChange={(ev) => setLoopPrefs({ bars: Math.max(1, Math.min(16, Number(ev.target.value) || 1)) })} />
                bars
              </label>
            )}
            <label className="gig-num">
              <input type="number" min={40} max={240} value={lp.bpm} disabled={hasLoop} onChange={(ev) => setLoopPrefs({ bpm: Math.max(40, Math.min(240, Number(ev.target.value) || 90)) })} />
              BPM
            </label>
            <button className="btn small" disabled={hasLoop} onClick={tap}>
              Tap
            </button>
            <label className="gig-check">
              <input type="checkbox" checked={lp.click} onChange={(ev) => setLoopPrefs({ click: ev.target.checked })} />
              Click
            </label>
            <button className="btn gig-play" data-pedal="next" disabled={!lp.loopSec} onClick={togglePlay}>
              {lp.playing ? '■ Stop all' : '▶ Play all'} <kbd>Space</kbd>
            </button>
            <button className="btn small ghost" disabled={!hasLoop} onClick={clearAll}>
              Clear all
            </button>
          </div>
        </div>
        {lp.error && <p className="hint gig-err">{lp.error}</p>}
        {meters.silent.some(Boolean) && (
          <p className="hint gig-err">
            A track is playing but it recorded silence. Check the Guitar meter at the top moves when you play (if not, open 🎸 Connect guitar and pick Input 2 / inst),
            then clear the track and record again.
          </p>
        )}
        <p className="hint gig-help">
          {!hasLoop
            ? lp.mode === 'free'
              ? 'Press a track (or Q W E R), play guitar or pads, then press it again to close the loop. That length is the loop for every track.'
              : `Press a track: four clicks count you in, then it records ${lp.bars} bar${lp.bars > 1 ? 's' : ''} at ${lp.bpm} BPM.`
            : `Loop: ${lp.loopSec.toFixed(2)} s. New takes start at the top of the loop. Press a playing track to overdub on it.`}
        </p>
        <div className="gig-tracks">
          {lp.tracks.map((t, i) => {
            const color = TRACK_COLORS[i]
            const active = t.state === 'playing' || t.state === 'overdubbing' || (t.state === 'recording' && !t.armed)
            return (
              <div key={i} className={`gig-track ${t.state} ${t.armed ? 'armed' : ''} ${lp.selected === i ? 'sel' : ''} ${t.muted ? 'muted' : ''}`} style={{ ['--trk' as string]: color }} onClick={() => selectTrack(i)}>
                <div className="gig-track-top">
                  <span className="gig-track-name">Track {i + 1}</span>
                  <kbd>{TRACK_KEYS[i].toUpperCase()}</kbd>
                </div>
                <button
                  className="gig-main"
                  data-pedal={lp.selected === i ? 'go' : undefined}
                  disabled={!e.running && t.state === 'idle'}
                  onClick={(ev) => {
                    ev.stopPropagation()
                    void trackMain(i)
                  }}
                >
                  <Ring pos={t.state === 'recording' ? 0 : t.pos} color={color} active={active} />
                  <span className="gig-main-label">{lp.countIn !== null && t.state === 'recording' && i === firstIdx ? lp.countIn : trackLabel(t, i === firstIdx, lp.mode === 'free')}</span>
                </button>
                <div className="gig-track-meter" aria-label={`Track ${i + 1} level`}>
                  <div style={{ width: `${Math.min(1, Math.sqrt(meters.peaks[i])) * 100}%` }} />
                </div>
                <div className={`gig-track-info ${meters.silent[i] ? 'warn' : ''}`}>
                  {meters.silent[i] ? 'Silent: nothing was recorded' : t.layers ? `${t.layers} layer${t.layers > 1 ? 's' : ''}` : '\u00a0'}
                </div>
                <div className="gig-track-row">
                  <button className="btn small" disabled={t.layers < 2} onClick={() => undoTrack(i)} title="Take off the last overdub">
                    Undo
                  </button>
                  <button className={`btn small ${t.muted ? 'on' : ''}`} disabled={!t.layers} onClick={() => setTrackMix(i, { muted: !t.muted })}>
                    {t.muted ? 'Unmute' : 'Mute'}
                  </button>
                  <button className="btn small ghost" disabled={t.state === 'idle'} onClick={() => clearTrack(i)}>
                    Clear
                  </button>
                </div>
                <input className="gig-vol" type="range" min={0} max={1.5} step={0.01} value={t.volume} onChange={(ev) => setTrackMix(i, { volume: Number(ev.target.value) })} aria-label={`Track ${i + 1} volume`} />
              </div>
            )
          })}
        </div>
      </section>

      {/* ---- Pads ---- */}
      <section className="gig-card">
        <div className="gig-head">
          <h3>Pads</h3>
          <div className="gig-transport">
            <label className="gig-check" title="Pad hits are recorded into the loop you're recording or overdubbing, like the guitar">
              <input type="checkbox" checked={lp.loopPads} onChange={(ev) => setLoopPrefs({ loopPads: ev.target.checked })} />
              Record pads into loops
            </label>
            <button className="btn small" disabled={!pads.looping.some(Boolean)} onClick={stopPads}>
              Stop loops
            </button>
            <button className={`btn small ${editing !== null ? 'on' : ''}`} onClick={() => setEditing(editing === null ? 0 : null)}>
              {editing !== null ? 'Done' : 'Edit pads'}
            </button>
          </div>
        </div>
        {pads.error && <p className="hint gig-err">{pads.error}</p>}
        <div className={`gig-pads ${editing !== null ? 'editing' : ''}`}>
          {pads.pads.map((p, i) => {
            const empty = !p.kit && !p.user
            return (
              <button
                key={i}
                className={`gig-pad ${pads.hot[i] ? 'hot' : ''} ${pads.looping[i] ? 'looping' : ''} ${empty ? 'empty' : ''} ${editing === i ? 'sel' : ''} ${pads.recording === i ? 'rec' : ''}`}
                onPointerDown={(ev) => {
                  if (editing !== null) return setEditing(i)
                  ev.preventDefault()
                  void hitPad(i)
                }}
                onKeyDown={(ev) => ev.key === 'Enter' && (editing !== null ? setEditing(i) : void hitPad(i))}
              >
                <kbd>{PAD_KEYS[i]}</kbd>
                <span className="gig-pad-name">{p.name}</span>
                <span className="gig-pad-mode">{empty ? '' : p.mode === 'loop' ? '⟳ loop' : 'one shot'}</span>
              </button>
            )
          })}
        </div>
        {editing !== null && ed && (
          <div className="gig-pad-edit">
            <div className="gig-edit-row">
              <label>
                Name{' '}
                <input value={ed.name} maxLength={24} onChange={(ev) => setPad(editing, { name: ev.target.value })} />
              </label>
              <div className="seg" role="group" aria-label="Pad plays">
                <button className={ed.mode === 'shot' ? 'on' : ''} onClick={() => setPad(editing, { mode: 'shot' })}>
                  One shot
                </button>
                <button className={ed.mode === 'loop' ? 'on' : ''} onClick={() => setPad(editing, { mode: 'loop' })}>
                  Loop
                </button>
              </div>
              <label className="gig-edit-vol">
                Volume <input type="range" min={0} max={1.5} step={0.01} value={ed.vol} onChange={(ev) => setPad(editing, { vol: Number(ev.target.value) })} />
              </label>
            </div>
            <div className="gig-edit-row">
              <button className={`btn ${pads.recording === editing ? 'gig-rec on' : ''}`} onClick={() => void recordPad(editing)}>
                {pads.recording === editing ? `■ Stop (${pads.recSec.toFixed(1)} s)` : '● Record from guitar'}
              </button>
              <button className="btn" onClick={() => fileIn.current?.click()}>
                Load a sound file…
              </button>
              <input
                ref={fileIn}
                type="file"
                accept="audio/*"
                hidden
                onChange={(ev) => {
                  const f = ev.target.files?.[0]
                  if (f) void loadPadFile(editing, f)
                  ev.target.value = ''
                }}
              />
              <span className="gig-label">or a drum:</span>
              {KIT.map((k) => (
                <button key={k.piece} className={`btn small ${ed.kit === k.piece ? 'on' : ''}`} onClick={() => setPadKit(editing, k.piece, k.name)}>
                  {k.name}
                </button>
              ))}
              <button className="btn small ghost" onClick={() => clearPad(editing)}>
                Empty the pad
              </button>
            </div>
            <p className="hint">
              Record from guitar: press, play one sound (a body hit, a chord, a riff), press Stop. The silence before it is cut off so it plays the moment you hit the pad. Your sounds stay in this browser.
            </p>
          </div>
        )}
      </section>

      {/* ---- Mix ---- */}
      <section className="gig-card gig-mix">
        <h3>Mix</h3>
        <label>
          Loops <input type="range" min={0} max={1.5} step={0.01} value={mix.loops} onChange={(ev) => changeMix('loops', Number(ev.target.value))} />
        </label>
        <label>
          Pads <input type="range" min={0} max={1.5} step={0.01} value={mix.pads} onChange={(ev) => changeMix('pads', Number(ev.target.value))} />
        </label>
        <span className="hint">Guitar level: the amp's Master in the Tone builder. Keys: Q W E R tracks · 1–8 pads · Space play/stop · Esc stop everything · ← → pick the pedal's track.</span>
      </section>
      <p className="hint gig-foot">{PADS} pads · {TRACKS} tracks · loops up to 90 s · set recording as 24-bit / 48 kHz WAV</p>
    </div>
  )
}
