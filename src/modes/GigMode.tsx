// The Gig tab: everything for a one-person live looping set on one screen. Tones from the Tone builder as
// one-tap buttons, a four-track looper locked to one length, an eight-pad sampler, tempo and click, and a
// recorder for the whole set. Keys: Q W E R the tracks, 1–8 and Z–, the pads, Space play/stop, Esc stop everything.
import { useEffect, useReducer, useRef, useState } from 'react'
import { useEngineState, useLevel } from '../audio/hooks'
import type { TonePreset } from '../audio/presets'
import { BUILT_IN, applyTone, currentSetup, favoritePresets, loadPresets, onSetup } from '../audio/presets'
import { masterPeak, setBusLevel } from '../gig/bus'
import { PAD_KEYS, THEMES, clearPad, setPadCount, setPadSample, setTheme, hitPad, isEmpty, loadPadFile, recordPad, setPad, stopPads, usePads, warmPads } from '../gig/pads'
import { renameSample, saveSample } from '../gig/samples'
import { soundName } from '../gig/sounds'
import { engine } from '../audio/engine'
import { useSetRecorder, startSet, stopSet } from '../gig/recorder'
import { clock, tapBpm } from '../gig/timing'
import { TRACKS, canUndoTrim, clearAll, clearTrack, getTrackMix, gigLoop, selectTrack, setLoopPrefs, setTrackMix, setTrackSource, stopAll, togglePlay, trackMain, trackPeaks, undoTrack, undoTrim, useGigLoop, warmUp } from '../gig/tracks'
import type { TrackView } from '../gig/tracks'
import { Fader } from '../gig/Fader'
import { IdeasCard } from '../gig/IdeasCard'
import { GigFretboard } from '../gig/GigFretboard'
import { Visualizer } from '../gig/Visualizer'
import { PadVolume } from '../gig/PadVolume'
import { BpmField } from '../gig/BpmField'
import { SampleBrowser } from '../gig/SampleBrowser'
import { AutoMix } from '../gig/AutoMixPanel'
import { GigFx } from '../gig/GigFx'
import { PAD_COUNTS } from '../gig/themes'
import { BeatBar } from '../gig/BeatBar'
import { stopBeat, toggleBeat, warmBeat } from '../gig/beats'
import type { ThemeId } from '../gig/themes'
import { VoiceCard } from '../gig/VoiceCard'
import { stopTake, stopTakes, toggleTake } from '../gig/voiceTakes'
import '../gig/gig.css'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/Icon'

const TRACK_KEYS = ['q', 'w', 'e', 'r']
const TRACK_COLORS = ['#d0a85c', '#5fbca5', '#86a8e8', '#c88ec8']


/** The big button's words: what pressing it does now, and a second line on how it stops. */
function trackLabel(t: TrackView, first: boolean, lp: ReturnType<typeof useGigLoop>, now: number, key: string): { main: string; icon?: IconName; sub?: string } {
  if (t.armed) return { main: 'Waiting for the top', sub: 'starts at the loop\'s next turn' }
  const k = key.toUpperCase()
  switch (t.state) {
    case 'idle':
      return { icon: 'record', main: 'Record', sub: `click or ${k}` }
    case 'recording': {
      if (first && lp.mode === 'free') return { icon: 'stop', main: 'Stop recording', sub: `click again or press ${k}: that closes the loop` }
      // Bars mode, or a track after the first: it stops by itself at the loop's end.
      if (lp.origin !== null && lp.loopSec > 0) {
        const into = (((now - lp.origin) % lp.loopSec) + lp.loopSec) % lp.loopSec
        if (lp.mode === 'bars') {
          const bar = Math.min(lp.bars, Math.floor(into / (lp.loopSec / lp.bars)) + 1)
          return { main: `Recording bar ${bar} of ${lp.bars}`, sub: 'stops by itself at the end' }
        }
        return { main: 'Recording…', sub: `stops by itself in ${Math.max(0, lp.loopSec - into).toFixed(1)} s` }
      }
      return { main: 'Recording…', sub: lp.mode === 'bars' ? `stops by itself after ${lp.bars} bar${lp.bars > 1 ? 's' : ''}` : 'stops by itself at the loop\'s end' }
    }
    case 'playing':
      return { main: '＋ Overdub', sub: `click or ${k} to add a layer` }
    case 'overdubbing':
      return { icon: 'stop', main: 'Stop overdub', sub: `click again or press ${k}` }
    case 'stopped':
      return { icon: 'play', main: 'Play', sub: `click or ${k}` }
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
  const [m, setM] = useState<{ peaks: number[]; silent: boolean[]; master: number }>(() => ({ peaks: Array(TRACKS).fill(0), silent: Array(TRACKS).fill(false), master: 0 }))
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
      setM({ peaks, silent, master: masterPeak() })
    }, 50)
    return () => window.clearInterval(id)
  }, [])
  return m
}

/** The audio clock, read about 20 times a second (for the loop timers). */
function useAudioNow(): number {
  const [now, setNow] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setNow(engine.ctx?.currentTime ?? 0), 50)
    return () => window.clearInterval(id)
  }, [])
  return now
}

const secs = (t: number) => `${t.toFixed(1)} s`

/** Where the loop is: a big running timer for the looper. */
function LoopClock({ lp, now }: { lp: ReturnType<typeof useGigLoop>; now: number }) {
  if (lp.countIn !== null) return <div className="gig-clock count">Count-in {lp.countIn}</div>
  if (lp.recStart !== null) return <div className="gig-clock rec"><Icon name="record" /> {secs(Math.max(0, now - lp.recStart))}</div>
  if (!lp.loopSec || lp.origin === null) return <div className="gig-clock idle">0.0 s</div>
  const pos = lp.playing ? (((now - lp.origin) % lp.loopSec) + lp.loopSec) % lp.loopSec : 0
  if (lp.mode === 'bars') {
    const b = 60 / lp.bpm
    const beat = Math.floor(pos / b)
    return (
      <div className="gig-clock">
        Bar {Math.floor(beat / 4) + 1}/{lp.bars} · Beat {(beat % 4) + 1}
        <small>
          {secs(pos)} / {secs(lp.loopSec)}
        </small>
      </div>
    )
  }
  return (
    <div className="gig-clock">
      {secs(pos)} <small>/ {secs(lp.loopSec)}</small>
    </div>
  )
}

/** A track's place in the loop as a bar, with the time: counts up on the free first take, else position / length. */
function TrackProgress({ t, first, lp, now }: { t: TrackView; first: boolean; lp: ReturnType<typeof useGigLoop>; now: number }) {
  if (first && t.state === 'recording' && lp.recStart !== null)
    return (
      <div className="gig-progress">
        <div className="gig-progress-bar free">
          <div />
        </div>
        <div className="gig-progress-time">
          <span><Icon name="record" /> {secs(Math.max(0, now - lp.recStart))}</span>
          <span>press again to close</span>
        </div>
      </div>
    )
  const loop = lp.loopSec > 0 && lp.origin !== null
  const running = loop && lp.playing && t.state !== 'idle' && !t.armed && now >= lp.origin!
  const pos = running ? (((now - lp.origin!) % lp.loopSec) + lp.loopSec) % lp.loopSec : 0
  const bars = lp.mode === 'bars' ? lp.bars : 0
  return (
    <div className="gig-progress">
      <div className={`gig-progress-bar ${t.state === 'recording' ? 'rec' : ''}`}>
        <div style={{ width: `${loop ? (pos / lp.loopSec) * 100 : 0}%` }} />
        {bars > 1 && Array.from({ length: bars - 1 }, (_, k) => <span key={k} className="beat" style={{ left: `${((k + 1) / bars) * 100}%` }} />)}
      </div>
      <div className="gig-progress-time">
        <span>{t.armed ? 'waiting for the top' : loop && t.state !== 'idle' ? secs(pos) : '—'}</span>
        <span>{loop ? secs(lp.loopSec) : ''}</span>
      </div>
    </div>
  )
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


const THEME_ICON: Record<ThemeId, string> = { ambient: '☾ ', xmas: '🎄 ', scifi: '🚀 ', jazz: '🎷 ', blues: '🎸 ', altrock: '🤘 ', pop: '🎤 ', party: '🪩 ' }
const FX_LABEL: Record<ThemeId, string> = {
  ambient: '✧ Aurora and lake',
  xmas: '❄ Cabin in the snow',
  scifi: '✦ Ringed planet and neon valley',
  jazz: '✧ Piano in the spotlight',
  blues: '✧ Rainy street and neon',
  altrock: '✧ Stage, amps and beams',
  pop: '✧ Bubbles, hearts and stars',
  party: '✧ Mirror balls and dance floor',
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
  const [browsing, setBrowsing] = useState<number | null>(null)
  const [mix, setMix] = useState(() => {
    try {
      return { loops: 1, pads: 1, ...(JSON.parse(localStorage.getItem('gig-mix') ?? '{}') as { loops?: number; pads?: number }) }
    } catch {
      return { loops: 1, pads: 1 }
    }
  })
  const [ideaText, setIdeaText] = useState('')
  // A track just saved as a sample ("My loops"): rename it, or put it on a pad, from the note under the tracks.
  const [saved, setSaved] = useState<{ id: string; name: string; track: number; pad: number | null } | null>(null)
  const [savingTrack, setSavingTrack] = useState<number | null>(null)
  const saveTrack = async (i: number) => {
    setSavingTrack(i)
    try {
      const mixed = await getTrackMix(i)
      if (!mixed.length) return
      const s = await saveSample([mixed], engine.ctx?.sampleRate ?? 48000)
      setSaved({ id: s.id, name: s.name, track: i, pad: null })
    } catch {
      setSaved(null)
    } finally {
      setSavingTrack(null)
    }
  }
  const [guideOpen, setGuideOpen] = useState(() => {
    try {
      return localStorage.getItem('gig-guide') !== 'closed'
    } catch {
      return true
    }
  })
  // Christmas effects (snow, lights): on unless switched off; this browser only.
  const [fx, setFx] = useState(() => {
    try {
      return localStorage.getItem('gig-fx') !== 'off'
    } catch {
      return true
    }
  })
  const meters = useTrackMeters(lp)
  const now = useAudioNow()
  const taps = useRef<number[]>([])
  const fileIn = useRef<HTMLInputElement>(null)

  useEffect(() => {
    warmUp()
    warmBeat()
    void warmPads().then(() => {
      setBusLevel('loops', mix.loops)
      setBusLevel('pads', mix.pads)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const changeMix = (k: 'loops' | 'pads', v: number) => setMixes({ [k]: v })
  const setMixes = (p: Partial<{ loops: number; pads: number }>) => {
    for (const [k, v] of Object.entries(p)) setBusLevel(k as 'loops' | 'pads', v)
    setMix((old) => {
      const m = { ...old, ...p }
      try {
        localStorage.setItem('gig-mix', JSON.stringify(m))
      } catch {
        /* storage unavailable */
      }
      return m
    })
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
      else if (key === 'f') engine.setFreeze(!engine.frozen)
      else if (key === 'd') void toggleBeat()
      else if (key === 'a') void toggleTake()
      else if (key === 'escape') {
        stopAll()
        stopPads()
        stopBeat()
        stopTakes()
        void stopTake()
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
    <div className={`gig theme-${pads.theme} ${fx ? 'fx' : ''}`}>
      <div className="gig-sky" aria-hidden="true" />
      {fx && <GigFx scene={pads.theme} />}
      {/* ---- Theme: picks the pad sounds and the ideas ---- */}
      <div className="gig-theme" role="radiogroup" aria-label="Gig theme">
        <span className="gig-label">Theme</span>
        {THEMES.map((t) => (
          <button key={t.id} role="radio" aria-checked={pads.theme === t.id} className={`btn small gig-theme-btn ${pads.theme === t.id ? 'on' : ''}`} title={t.blurb} onClick={() => setTheme(t.id)}>
            {THEME_ICON[t.id]}
            {t.name}
          </button>
        ))}
        <button
          className={`btn small gig-fx-btn ${fx ? 'on' : ''}`}
          title={`${FX_LABEL[pads.theme]}. They run on the graphics chip, not in the way of the audio.`}
          onClick={() => {
            setFx(!fx)
            try {
              localStorage.setItem('gig-fx', fx ? 'off' : 'on')
            } catch {
              /* storage unavailable */
            }
          }}
        >
          {FX_LABEL[pads.theme]}: {fx ? 'on' : 'off'}
        </button>
        <span className="hint">{THEMES.find((t) => t.id === pads.theme)?.blurb} Pad sounds and ideas follow the theme; your own recorded pads stay.</span>
      </div>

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
              <Icon name="guitar" /> Connect your guitar
            </button>
          )}
        </div>
        <div className="gig-set">
          {rec.on ? (
            <button className="btn gig-rec on" onClick={() => void stopSet()}>
              <Icon name="stop" /> Stop recording · {clock(rec.sec)}
            </button>
          ) : (
            <button className="btn gig-rec" onClick={() => void startSet()} title="Records guitar, loops and pads together as a 24-bit WAV">
              <Icon name="record" /> Record the set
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

      {/* Wide screens (over 1920 px): the looper and tones on the left, pads and the guide on the right. */}
      <div className="gig-cols">
        <div className="gig-col">
          {/* ---- Tones ---- */}
          <section className="gig-card gig-o2">
            <div className="gig-head">
              <h3>Tone</h3>
              <button className={`btn small ${e.frozen ? 'primary' : ''}`} aria-pressed={e.frozen} title="Hold what's ringing as an endless pad (key F)" onClick={() => engine.setFreeze(!e.frozen)}>
                {e.frozen ? <><Icon name="freeze" /> Frozen</> : <><Icon name="freeze" /> Freeze</>} <kbd>F</kbd>
              </button>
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
          <section className="gig-card gig-o3">
            <div className="gig-head">
              <h3>Looper</h3>
              <LoopClock lp={lp} now={now} />
              <div className="gig-transport">
                <div className="seg" role="group" aria-label="Loop length">
                  <button className={lp.mode === 'free' ? 'on' : ''} disabled={hasLoop} onClick={() => setLoopPrefs({ mode: 'free' })} title="Free: you decide the loop's length. Press a track to start recording and press it again to stop; that length becomes the loop.">
                    Free
                  </button>
                  <button className={lp.mode === 'bars' ? 'on' : ''} disabled={hasLoop} onClick={() => setLoopPrefs({ mode: 'bars' })} title="Bars: the loop is a set number of bars at a set tempo. A bar is 4 beats (4 clicks of the metronome). After a count-in of 4 clicks it records exactly that long and stops by itself.">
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
                  <BpmField value={lp.bpm} disabled={hasLoop} onChange={(bpm) => setLoopPrefs({ bpm })} />
                  BPM
                </label>
                <button className="btn small" disabled={hasLoop} onClick={tap}>
                  Tap
                </button>
                {lp.mode === 'free' && (
                  <label className="gig-check" title="After the first loop: cut the silence before your first note and fit the end to the beat">
                    <input type="checkbox" checked={lp.autoTrim} onChange={(ev) => setLoopPrefs({ autoTrim: ev.target.checked })} />
                    Auto-trim
                  </label>
                )}
                <label className="gig-check">
                  <input type="checkbox" checked={lp.click} onChange={(ev) => setLoopPrefs({ click: ev.target.checked })} />
                  Click (metronome)
                </label>
                <button className="btn gig-play" data-pedal="next" disabled={!lp.loopSec} onClick={togglePlay}>
                  {lp.playing ? <><Icon name="stop" /> Stop all</> : <><Icon name="play" /> Play all</>} <kbd>Space</kbd>
                </button>
                <button className="btn small ghost" disabled={!hasLoop} onClick={clearAll}>
                  Clear all
                </button>
              </div>
            </div>
            <BeatBar hasLoop={hasLoop} />
            {lp.error && <p className="hint gig-err">{lp.error}</p>}
            {meters.silent.some(Boolean) && (
              <p className="hint gig-err">
                {meters.silent.some((s, i) => s && lp.tracks[i].source === 'guitar')
                  ? 'A track is playing but it recorded silence. Check the Guitar meter at the top moves when you play (if not, open the guitar button at the top right and pick Input 2 / inst), then clear the track and record again.'
                  : 'A voice track is playing but it recorded silence. Check the Voice meter under the tracks moves when you sing (if not, pick another mic), then clear the track and record again.'}
              </p>
            )}
            <p className="hint gig-help">
              {!hasLoop
                ? lp.mode === 'free'
                  ? 'Free: press a track (or Q W E R) to start recording, play, then press it again to stop. That length becomes the loop for every track. Prefer a fixed length? Pick Bars.'
                  : `Bars: a bar is 4 beats (4 clicks). Press a track: four clicks count you in, then it records ${lp.bars} bar${lp.bars > 1 ? 's' : ''} at ${lp.bpm} BPM (${((lp.bars * 4 * 60) / lp.bpm).toFixed(1)} s) and stops by itself.`
                : !lp.loopSec
                  ? lp.mode === 'free'
                    ? 'Recording the first loop: press the track again (or its key) to stop. That sets the loop length.'
                    : 'Recording the first loop: it stops by itself at the end of the last bar.'
                  : `Loop: ${lp.loopSec.toFixed(2)} s. New takes start at the top of the loop. Press a playing track to overdub on it.`}
            </p>
            {lp.trimNote && (
              <p className="hint gig-trim">
                <Icon name="scissors" /> {lp.trimNote}{' '}
                {canUndoTrim() && lp.tracks.filter((t) => t.state !== 'idle').length === 1 && (
                  <button className="btn small ghost" onClick={undoTrim}>
                    Undo trim
                  </button>
                )}
              </p>
            )}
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
                    <div className="seg gig-track-src" role="group" aria-label={`What track ${i + 1} records`}>
                      {(['guitar', 'voice'] as const).map((s) => (
                        <button
                          key={s}
                          className={t.source === s ? 'on' : ''}
                          aria-pressed={t.source === s}
                          disabled={t.state === 'recording' || t.state === 'overdubbing'}
                          title={s === 'guitar' ? 'This track records the guitar' : 'This track records your voice from the mic'}
                          onClick={(ev) => {
                            ev.stopPropagation()
                            setTrackSource(i, s)
                          }}
                        >
                          {s === 'guitar' ? <><Icon name="guitar" /> Guitar</> : <><Icon name="mic" /> Voice</>}
                        </button>
                      ))}
                    </div>
                    <div className="gig-track-body">
                      <button
                        className="gig-main"
                        data-pedal={lp.selected === i ? 'go' : undefined}
                        disabled={!e.running && t.source === 'guitar' && t.state === 'idle'}
                        onClick={(ev) => {
                          ev.stopPropagation()
                          void trackMain(i)
                        }}
                      >
                        <Ring pos={t.state === 'recording' ? 0 : t.pos} color={color} active={active} />
                        {lp.countIn !== null && t.state === 'recording' && i === firstIdx ? (
                          <span className="gig-main-label">
                            {lp.countIn}
                            <span className="gig-main-sub">count-in: get ready</span>
                          </span>
                        ) : (
                          (() => {
                            const l = trackLabel(t, i === firstIdx, lp, now, TRACK_KEYS[i])
                            return (
                              <span className="gig-main-label">
                                <span>
                                  {l.icon && <Icon name={l.icon} />} {l.main}
                                </span>
                                {l.sub && <span className="gig-main-sub">{l.sub}</span>}
                              </span>
                            )
                          })()
                        )}
                      </button>
                      <Fader label="Vol" value={t.volume} onChange={(v) => setTrackMix(i, { volume: v })} color={color} height={150} level={meters.peaks[i]} />
                    </div>
                    <TrackProgress t={t} first={i === firstIdx} lp={lp} now={now} />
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
                      <button
                        className="btn small"
                        disabled={!t.layers || t.state === 'recording' || savingTrack !== null}
                        onClick={() => void saveTrack(i)}
                        title="Save this track's loop as a sample (My loops), to put on a pad"
                      >
                        {savingTrack === i ? 'Saving…' : 'Save'}
                      </button>
                      <button className="btn small ghost" disabled={t.state === 'idle'} onClick={() => clearTrack(i)}>
                        Clear
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
            {saved && (
              <div className="gig-saved" role="status">
                <span>
                  ✓ Track {saved.track + 1} saved to <b>My loops</b> as
                </span>
                <input
                  aria-label="Name of the saved loop"
                  value={saved.name}
                  maxLength={40}
                  onChange={(ev) => setSaved({ ...saved, name: ev.target.value })}
                  onBlur={() => void renameSample(saved.id, saved.name)}
                  onKeyDown={(ev) => {
                    ev.stopPropagation()
                    if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur()
                  }}
                />
                <label>
                  Put it on pad
                  <select
                    value={saved.pad ?? ''}
                    onChange={(ev) => {
                      const p = Number(ev.target.value)
                      if (!Number.isInteger(p)) return
                      void renameSample(saved.id, saved.name).then(() => setPadSample(p, saved.id))
                      setSaved({ ...saved, pad: p })
                    }}
                  >
                    <option value="">choose…</option>
                    {pads.pads.slice(0, pads.count).map((pd, k) => (
                      <option key={k} value={k}>
                        {PAD_KEYS[k].toUpperCase()}: {pd.name || 'empty'}
                      </option>
                    ))}
                  </select>
                </label>
                {saved.pad !== null && <span className="hint">On pad {PAD_KEYS[saved.pad].toUpperCase()}, in Loop mode.</span>}
                <button className="btn small ghost" onClick={() => setSaved(null)} aria-label="Close">
                  ✕
                </button>
              </div>
            )}
            <VoiceCard />
          </section>

          {/* ---- Mix ---- */}
          <section className="gig-card gig-mix gig-o5">
            <h3>Mix</h3>
            <AutoMix mix={mix} onMix={setMixes} />
            <div className="gig-mix-row">
              <div className="gig-mixer">
                {lp.tracks.map((t, i) => (
                  <Fader key={i} label={`Track ${i + 1}`} value={t.volume} onChange={(v) => setTrackMix(i, { volume: v })} color={TRACK_COLORS[i]} height={120} level={meters.peaks[i]} />
                ))}
                <Fader label="Loops" value={mix.loops} onChange={(v) => changeMix('loops', v)} height={120} />
                <Fader label="Pads" value={mix.pads} onChange={(v) => changeMix('pads', v)} height={120} />
                <Fader label="Click" value={e.metronomeLevel} onChange={(v) => engine.setMetronomeLevel(v)} min={0} max={3} def={1} height={120} format={(v) => `${Math.round(v * 100)}%`} />
                <div className="gig-master">
                  <Fader label="Master" value={e.masterVolume} onChange={(v) => engine.setMasterVolume(v)} height={120} level={meters.master} color="var(--accent)" />
                </div>
              </div>
              <Visualizer theme={pads.theme} lp={lp} />
            </div>
            <span className="hint">Guitar level: the amp's Master in the Tone builder. Master sets the speakers (guitar, click, loops, pads); set recordings are taken before it. Keys: Q W E R tracks · 1–8 pads (9–16: Z X C V B N M ,) · Space play/stop · A record voice · D drums · F freeze · Esc stop everything · ← → pick the pedal's track.</span>
          </section>
        </div>
        <div className="gig-col">
          {/* ---- Ideas for the set (the first one is the step-by-step first loop) ---- */}
          <IdeasCard
            key={pads.theme}
            theme={pads.theme}
            count={pads.count}
            lp={lp}
            pads={pads.pads}
            looping={pads.looping}
            presets={presets}
            favorites={favs}
            presetId={setup.presetId}
            open={guideOpen}
            onOpen={(o) => {
              setGuideOpen(o)
              try {
                localStorage.setItem('gig-guide', o ? 'open' : 'closed')
              } catch {
                /* storage unavailable */
              }
            }}
            onIdea={setIdeaText}
          />

          {/* ---- A fretboard to peek at, folded by default ---- */}
          <GigFretboard ideaText={ideaText} />

          {/* ---- Pads ---- */}
          <section className="gig-card gig-o4">
            <div className="gig-head">
              <h3>Pads</h3>
              <div className="gig-transport">
                <label className="gig-check" title="How many pads the board shows. Pads you hide keep their sounds.">
                  <select
                    value={pads.count}
                    onChange={(ev) => {
                      const n = Number(ev.target.value)
                      setPadCount(n)
                      if (editing !== null && editing >= n) setEditing(null)
                      ev.target.blur()
                    }}
                  >
                    {PAD_COUNTS.map((n) => (
                      <option key={n} value={n}>
                        {n} pads
                      </option>
                    ))}
                  </select>
                </label>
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
              {pads.pads.slice(0, pads.count).map((p, i) => {
                const empty = isEmpty(p)
                return (
                  <div key={i} className="gig-pad-wrap">
                  <button
                    className={`gig-pad ${pads.hot[i] ? 'hot' : ''} ${pads.looping[i] ? 'looping' : ''} ${empty ? 'empty' : ''} ${editing === i ? 'sel' : ''} ${pads.recording === i ? 'rec' : ''}`}
                    onPointerDown={(ev) => {
                      if (editing !== null) return setEditing(i)
                      ev.preventDefault()
                      void hitPad(i)
                    }}
                    onKeyDown={(ev) => ev.key === 'Enter' && (editing !== null ? setEditing(i) : void hitPad(i))}
                  >
                    <kbd>{PAD_KEYS[i].toUpperCase()}</kbd>
                    <span className="gig-pad-name">{p.name}</span>
                    <span className="gig-pad-mode">{empty ? '' : p.mode === 'loop' ? '⟳ loop' : 'one shot'}</span>
                  </button>
                  <button className="gig-pad-change" title={`Choose another sound for pad ${i + 1}`} onClick={() => setBrowsing(i)}>
                    Change
                  </button>
                  {!empty && <PadVolume label={`Pad ${PAD_KEYS[i].toUpperCase()} volume`} value={p.vol} onChange={(v) => setPad(i, { vol: v })} />}
                  </div>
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
                  <Fader label="Pad volume" value={ed.vol} onChange={(v) => setPad(editing, { vol: v })} height={90} />
                </div>
                <div className="gig-edit-row">
                  <button className={`btn ${pads.recording === editing ? 'gig-rec on' : ''}`} onClick={() => void recordPad(editing)}>
                    {pads.recording === editing ? <><Icon name="stop" /> Stop ({pads.recSec.toFixed(1)} s)</> : <><Icon name="record" /> Record from guitar</>}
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
                  <button className="btn small ghost" onClick={() => clearPad(editing)}>
                    Empty the pad
                  </button>
                </div>
                <div className="gig-edit-row">
                  <span className="gig-label">Sound: {ed.sound ? soundName(ed.sound) : ed.user ? 'your own' : 'none'}</span>
                  <button className="btn" onClick={() => setBrowsing(editing)}>
                    <Icon name="search" /> Browse sounds…
                  </button>
                </div>
                <div className="gig-edit-row">
                  <label className="gig-edit-vol">
                    Pitch <input type="range" min={-12} max={12} step={1} value={ed.pitch ?? 0} onChange={(ev) => setPad(editing, { pitch: Number(ev.target.value) })} />
                    <span className="gig-label">{(ed.pitch ?? 0) > 0 ? `+${ed.pitch}` : (ed.pitch ?? 0)} semitones</span>
                  </label>
                  <span className="hint">Pads, drones and vocals are in A minor: move them to your song's key (C is +3, E is −5 or +7, G is −2).</span>
                </div>
                <p className="hint">
                  Record from guitar: press, play one sound (a body hit, a chord, a riff), press Stop. The silence before it is cut off so it plays the moment you hit the pad. Your sounds stay in this browser.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
      {browsing !== null && <SampleBrowser pad={browsing} meta={pads.pads[browsing]} onClose={() => setBrowsing(null)} />}
      <p className="hint gig-foot">{pads.count} pads · {TRACKS} tracks · loops up to 90 s · set recording as 24-bit / 48 kHz WAV</p>
    </div>
  )
}
