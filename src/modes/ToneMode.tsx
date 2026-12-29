import { useEffect, useReducer, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { engine } from '../audio/engine'
import { useEngineState, useLevel } from '../audio/hooks'
import type { GearRef, TonePreset } from '../audio/presets'
import { BUILT_IN, applyTone, currentSetup, deletePreset, favoritePresets, importGearFile, isFavorite, loadPresets, onSetup, savePreset, setGear, toggleFavorite } from '../audio/presets'
import type { AmpModel, Tone } from '../audio/tone'
import { AMP_MODELS, isOn, modelOf, withBlock } from '../audio/tone'
import type { CaptureEntry } from '../music/library'
import { listCaptures } from '../music/library'
import { BOXES, type BoxDef, type KnobDef, type Slot, turnKnob } from '../audio/toneBoard'
import { Icon } from '../components/Icon'

const AMP_SHORT: Record<AmpModel, { name: string; hint: string }> = {
  clean: { name: 'US Clean', hint: 'Sparkly, lots of headroom' },
  chime: { name: 'British Chime', hint: 'Jangly, bright breakup' },
  crunch: { name: 'British Crunch', hint: 'Classic rock grit' },
  highgain: { name: 'Modern High Gain', hint: 'Tight, heavy, metal' },
  fuzz: { name: 'Fuzz', hint: 'Woolly, 60s, stoner' },
  acoustic: { name: 'Acoustic / DI', hint: 'No amp colour' },
  bass: { name: 'Bass Amp', hint: 'Deep, round lows' },
}

/** Is the box doing something right now? */
function boxOn(t: Tone, b: BoxDef, pedal = false): boolean {
  if (b.id === 'amp') return true
  if (!isOn(t, b.id)) return false
  if (b.id === 'cab') return t.cab
  // A captured pedal plays whenever the overdrive box is switched on.
  if (b.id === 'drive' && pedal) return true
  return ((t[b.main!] as number | undefined) ?? 0) > 0
}

const fmt = (v: number, unit?: string) => `${Number.isInteger(v) ? v : v.toFixed(1)}${unit ? ` ${unit}` : ''}`

/** One line under a box: what it's set to. */
function boxSummary(t: Tone, b: BoxDef, setup: ReturnType<typeof currentSetup>): string {
  if (b.id === 'amp') return setup.capture ? setup.capture.name : AMP_SHORT[modelOf(t)].name
  if (b.id === 'cab') return setup.capture?.gear === 'amp-cab' ? 'In the capture' : setup.ir ? setup.ir.name : boxOn(t, b) || setup.capture ? 'Built-in 4x12' : 'Off'
  if (!boxOn(t, b, !!setup.pedal)) return 'Off'
  if (b.id === 'drive' && setup.pedal) return `${setup.pedal.name} · Level ${fmt(t.driveLevel ?? 5)}`
  return b.knobs.map((kn) => `${kn.label} ${fmt((t[kn.key] as number | undefined) ?? kn.def, kn.unit)}`).join(' · ')
}

/** The boxes a tone uses, for the starting-point cards. */
const chainOf = (t: Tone) =>
  BOXES.filter((b) => b.id !== 'cab' && b.id !== 'gate' && boxOn(t, b)).map((b) => (b.id === 'amp' ? AMP_SHORT[modelOf(t)].name : b.name))

// ---- The tab ------------------------------------------------------------------------------

/** Tone builder: a pedalboard to build a tone from a gate, pedals, an amp and a cab, starting from a preset. */
export function ToneMode({ onConnect }: { onConnect: () => void }) {
  const e = useEngineState()
  const [, refresh] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onSetup(refresh), [])
  const setup = currentSetup()
  const presets = loadPresets()
  const t = e.tone
  const [sel, setSel] = useState<Slot>('amp')
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const editing = presets.find((p) => p.id === setup.presetId)
  // A new tone picked: the name field follows it.
  const editKey = editing ? `${editing.id}\n${editing.name}` : (setup.presetId ?? '')
  const [nameFor, setNameFor] = useState<string | null>(null)
  if (nameFor !== editKey) {
    setNameFor(editKey)
    setName(editing?.name ?? '')
  }
  const [saved, setSaved] = useState('')

  const set = (patch: Partial<Tone>) => engine.setTone({ ...engine.tone, ...patch })
  const toggle = (b: BoxDef) => {
    if (b.id === 'amp') return
    const on = !boxOn(t, b, !!setup.pedal)
    let next = withBlock(engine.tone, b.id, on)
    if (on && b.id === 'cab') next = { ...next, cab: true }
    else if (on && b.main && !((next[b.main] as number | undefined) ?? 0)) next = { ...next, ...b.start }
    engine.setTone(next)
  }
  const pick = (p: TonePreset) => {
    setError('')
    void applyTone(p).catch((err) => setError(String(err)))
  }
  const box = BOXES.find((b) => b.id === sel)!
  const favs = favoritePresets()

  return (
    <div className="tone-mode">
      <div className="tm-head">
        <div>
          <h2>Tone builder</h2>
          <p className="hint">Pick a starting point, then click any box on the board to shape it. Click a footswitch to turn a pedal on or off.</p>
        </div>
        <div className="tm-head-right">
          {!e.running ? (
            <button className="btn primary" onClick={onConnect}>
              Connect guitar to hear it
            </button>
          ) : (
            <label className="toggle-inline">
              <input type="checkbox" checked={e.ampOn} onChange={(ev) => engine.setHearAmp(ev.target.checked)} /> Hear amp
              {e.hearAmp && !e.ampOn && <span className="hint"> (muted)</span>}
            </label>
          )}
        </div>
      </div>

      <section className="tm-section">
        {favs.length > 0 && (
          <>
            <h3>★ Favorites</h3>
            <div className="presets tm-favs">
              {favs.map((p) => (
                <span key={p.id} className={`preset-chip ${p.id === setup.presetId ? 'on' : ''}`}>
                  <button onClick={() => pick(p)}>{p.name}</button>
                  <Star id={p.id} />
                </span>
              ))}
            </div>
          </>
        )}
        <h3>Start from</h3>
        <div className="tm-cards">
          {BUILT_IN.map((p) => (
            <div key={p.id} className={`tm-card amp-${modelOf(p.settings)} ${p.id === setup.presetId ? 'on' : ''}`}>
              <button className="tm-card-pick" onClick={() => pick(p)}>
                <b>{p.name}</b>
                <small>{chainOf(p.settings).join(' → ')}</small>
              </button>
              <Star id={p.id} />
            </div>
          ))}
        </div>
        {presets.length > 0 && (
          <>
            <h3>My tones</h3>
            <div className="presets">
              {presets.map((p) => (
                <span key={p.id} className={`preset-chip ${p.id === setup.presetId ? 'on' : ''}`}>
                  <button onClick={() => pick(p)}>
                    {p.name}
                    {p.capture ? ' ●' : ''}
                  </button>
                  <Star id={p.id} />
                  <button className="x" title="Delete this tone" onClick={() => deletePreset(p.id)}>
                    ×
                  </button>
                </span>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="tm-section">
        <h3>
          Signal chain <span className="muted tm-now">{t.name}</span>
        </h3>
        <Board tone={t} setup={setup} sel={sel} onSelect={setSel} onToggle={toggle} />
      </section>

      <section className={`tm-section tm-detail box-${box.id}`}>
        <div className="row spread">
          <h3>{box.name}</h3>
          {box.id !== 'amp' && (
            <button className={`toggle ${boxOn(t, box, !!setup.pedal) ? 'on' : ''}`} onClick={() => toggle(box)}>
              <span className="dot" /> {boxOn(t, box, !!setup.pedal) ? 'On' : 'Off'}
            </button>
          )}
        </div>
        <p className="hint">{box.what}</p>
        {box.id === 'amp' && <AmpPicker tone={t} setup={setup} onModel={(model) => set({ model })} onError={setError} />}
        {box.id === 'cab' && <CabInfo setup={setup} onError={setError} />}
        {box.id === 'drive' && <PedalPicker setup={setup} onError={setError} />}
        {box.knobs.length > 0 && (
          <div className={`tm-knobs ${box.id !== 'amp' && !boxOn(t, box, !!setup.pedal) ? 'dim' : ''}`}>
            {box.knobs.map((kn) => (
              <Knob
                key={kn.key}
                def={kn}
                value={(t[kn.key] as number | undefined) ?? kn.def}
                disabled={(kn.key === 'gain' && !!setup.capture && setup.capture.gear !== 'pedal') || (!!setup.pedal && (kn.key === 'drive' || kn.key === 'driveTone'))}
                onChange={(v) => engine.setTone(turnKnob(engine.tone, box, kn.key, v))}
              />
            ))}
          </div>
        )}
        {(box.id === 'reverb' || box.id === 'shimmer') && <FreezeControl tone={t} frozen={e.frozen} onLevel={(v) => set({ freezeLevel: v })} />}
        {box.id === 'amp' && setup.capture && setup.capture.gear !== 'pedal' && <p className="hint">With a captured amp, gain comes from the capture; the EQ and master still apply.</p>}
        {error && <div className="error">{error}</div>}
      </section>

      <section className="tm-section tm-save">
        <h3>Keep this tone</h3>
        <div className="save-row">
          <input value={name} onChange={(ev) => setName(ev.target.value)} aria-label="Tone name" placeholder="Name it, e.g. My blues lead" />
          {editing && (
            <button
              className="btn small primary"
              onClick={() => {
                savePreset(name || editing.name, editing.id)
                setSaved(`Updated “${name || editing.name}”.`)
              }}
            >
              Update “{editing.name}”
            </button>
          )}
          <button
            className={`btn small ${editing ? '' : 'primary'}`}
            disabled={!name.trim()}
            onClick={() => {
              savePreset(name)
              setSaved(`Saved “${name.trim()}” to My tones. It's in the guitar panel and Learn a song too.`)
            }}
          >
            Save as new
          </button>
        </div>
        {saved && <p className="hint">{saved}</p>}
      </section>
    </div>
  )
}

/** A star to add a tone to Favorites, or take it off. */
function Star({ id }: { id: string }) {
  const on = isFavorite(id)
  return (
    <button
      className={`tm-star ${on ? 'on' : ''}`}
      title={on ? 'Remove from favorites' : 'Add to favorites'}
      aria-label={on ? 'Remove from favorites' : 'Add to favorites'}
      aria-pressed={on}
      onClick={(ev) => {
        ev.stopPropagation()
        toggleFavorite(id)
      }}
    >
      {on ? '★' : '☆'}
    </button>
  )
}

/** Freeze: hold what's ringing as a pad and play over it. Also on the Gig tab (key F). */
function FreezeControl({ tone, frozen, onLevel }: { tone: Tone; frozen: boolean; onLevel: (v: number) => void }) {
  return (
    <div className="tm-freeze">
      <button className={`btn ${frozen ? 'primary' : ''}`} aria-pressed={frozen} onClick={() => engine.setFreeze(!frozen)}>
        {frozen ? <><Icon name="freeze" /> Frozen: click to let go</> : <><Icon name="freeze" /> Freeze</>}
      </button>
      <label>
        Level <input type="range" min={0} max={10} step={0.5} value={tone.freezeLevel ?? 8} onChange={(ev) => onLevel(Number(ev.target.value))} />
      </label>
      <p className="hint">Play a chord and press Freeze: the sound holds as an endless pad while you play over it. Press again and it fades away.</p>
    </div>
  )
}

// ---- The pedalboard ------------------------------------------------------------------------

/** How each box is drawn: a stompbox's face lettering, or the amp head and the speaker cab. */
const FACE: Partial<Record<Slot, { title: string; sub: string }>> = {
  gate: { title: 'Silencer', sub: 'noise gate' },
  comp: { title: 'Squeeze', sub: 'compressor' },
  octave: { title: 'Sub', sub: 'octave down' },
  drive: { title: 'Overdrive', sub: 'od-9' },
  chorus: { title: 'Chorus', sub: 'stereo' },
  delay: { title: 'Echo', sub: 'stereo delay' },
  reverb: { title: 'Hall', sub: 'reverb' },
  trem: { title: 'Pulse', sub: 'tremolo' },
  shimmer: { title: 'Halo', sub: 'shimmer' },
}

const SHORT: Record<string, string> = { Threshold: 'Thresh', Presence: 'Pres', Middle: 'Mid' }

/** A small knob printed on a pedal or amp: its pointer shows the setting. */
function MiniKnob({ def, value, kind }: { def: KnobDef; value: number; kind: 'pedal' | 'amp' }) {
  const angle = -135 + ((value - def.min) / (def.max - def.min)) * 270
  return (
    <span className={`mk mk-${kind}`}>
      <svg viewBox="0 0 24 24" aria-hidden>
        {kind === 'amp' ? (
          // A chicken-head knob.
          <g transform={`rotate(${angle} 12 12)`}>
            <circle cx="12" cy="12" r="7" className="mk-body" />
            <path d="M12 1.5 L15 12 L12 15 L9 12 Z" className="mk-head" />
          </g>
        ) : (
          <>
            <circle cx="12" cy="12" r="10" className="mk-skirt" />
            <circle cx="12" cy="12" r="7.5" className="mk-body" />
            <line x1="12" y1="12" x2="12" y2="3" className="mk-line" transform={`rotate(${angle} 12 12)`} />
          </>
        )}
      </svg>
      <small>{SHORT[def.label] ?? def.label}</small>
    </span>
  )
}

function Board(props: { tone: Tone; setup: ReturnType<typeof currentSetup>; sel: Slot; onSelect: (s: Slot) => void; onToggle: (b: BoxDef) => void }) {
  const { tone, setup } = props
  const value = (kn: KnobDef) => (tone[kn.key] as number | undefined) ?? kn.def
  return (
    <div className="tm-board" role="list">
      <InJack />
      {BOXES.map((b) => {
        // A captured amp head always gets a cab (built-in or IR); a full-rig capture has its own.
        const fixedCab = b.id === 'cab' && (setup.capture?.gear === 'amp' || setup.capture?.gear === 'amp-cab' || !!setup.ir)
        const on = fixedCab || boxOn(tone, b, !!setup.pedal)
        const cls = `tm-unit unit-${b.id} box-${b.id} ${b.id === 'amp' ? 'amp-' + modelOf(tone) : ''} ${on ? 'on' : 'off'} ${props.sel === b.id ? 'sel' : ''}`
        const label = `${b.name}: ${boxSummary(tone, b, setup)}`
        return (
          <div key={b.id} role="listitem" className={cls} onClick={() => props.onSelect(b.id)} title={label}>
            {b.id === 'amp' ? (
              <div className="amp-head">
                <span className="amp-handle" />
                <div className="amp-panel">
                  <span className="amp-jewel" />
                  {b.knobs.map((kn) => (
                    <MiniKnob key={kn.key} def={kn} value={value(kn)} kind="amp" />
                  ))}
                </div>
                <div className="amp-grille">
                  <span className="amp-logo">{setup.capture ? 'Captured' : AMP_SHORT[modelOf(tone)].name}</span>
                </div>
              </div>
            ) : b.id === 'cab' ? (
              <div className="cab-box">
                <div className="cab-grille">
                  <span className="cab-logo">{setup.capture?.gear === 'amp-cab' ? 'in capture' : setup.ir ? 'IR' : '4x12'}</span>
                </div>
              </div>
            ) : (
              <div className="stomp">
                <span className="screw s1" />
                <span className="screw s2" />
                <span className="screw s3" />
                <span className="screw s4" />
                <span className="stomp-jack l" />
                <span className="stomp-jack r" />
                <div className={`stomp-knobs n${b.knobs.length}`}>
                  {b.knobs.map((kn) => (
                    <MiniKnob key={kn.key} def={kn} value={value(kn)} kind="pedal" />
                  ))}
                </div>
                <span className={`tm-led ${on ? 'on' : ''}`} />
                <span className="stomp-title">{b.id === 'drive' && setup.pedal ? 'Captured' : FACE[b.id]?.title}</span>
                <span className="stomp-sub">{b.id === 'drive' && setup.pedal ? 'real pedal' : FACE[b.id]?.sub}</span>
                <button
                  className="tm-foot"
                  title={on ? `Turn ${b.name.toLowerCase()} off` : `Turn ${b.name.toLowerCase()} on`}
                  aria-pressed={on}
                  onClick={(ev) => {
                    ev.stopPropagation()
                    props.onToggle(b)
                  }}
                />
                <span className="stomp-brand">fretwise</span>
              </div>
            )}
            <span className="unit-cap">{b.id === 'amp' || b.id === 'cab' ? b.name : on ? 'On' : 'Off'}</span>
          </div>
        )
      })}
      <div className="tm-jack" title="Your headphones or speakers">
        <span className="tm-jack-icon"><Icon name="headphones" /></span>
        <small>Out</small>
      </div>
    </div>
  )
}

/** The input jack glows while the guitar sounds (its own component: the level changes every frame). */
function InJack() {
  const hot = useLevel() > 0.004
  return (
    <div className={`tm-jack ${hot ? 'hot' : ''}`} title="Your guitar">
      <span className="tm-jack-icon"><Icon name="guitar" /></span>
      <small>In</small>
    </div>
  )
}

// ---- Amp and cab ---------------------------------------------------------------------------

function useCaptures() {
  const [list, setList] = useState<CaptureEntry[]>([])
  const [, bump] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onSetup(bump), [])
  const setup = currentSetup()
  const key = `${setup.capture?.id ?? ''}|${setup.ir?.id ?? ''}`
  useEffect(() => {
    let live = true
    listCaptures()
      .then((l) => live && setList(l.sort((a, b) => b.addedAt - a.addedAt)))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [key])
  return list
}

const refOf = (c: CaptureEntry): GearRef => ({ id: c.id, name: c.name, gear: c.gear, creator: c.creator, license: c.license, url: c.url })

function AmpPicker(props: { tone: Tone; setup: ReturnType<typeof currentSetup>; onModel: (m: AmpModel) => void; onError: (s: string) => void }) {
  const caps = useCaptures().filter((c) => c.kind === 'nam')
  const capture = props.setup.capture
  const model = modelOf(props.tone)
  return (
    <div className="tm-amps">
      <div className="tm-amp-grid">
        {(Object.keys(AMP_MODELS) as AmpModel[]).map((m) => (
          <button
            key={m}
            className={`tm-amp amp-${m} ${!capture && m === model ? 'on' : ''}`}
            onClick={() => {
              if (capture) void setGear('capture', undefined).catch((x) => props.onError(String(x)))
              props.onModel(m)
            }}
          >
            <b>{AMP_SHORT[m].name}</b>
            <small>{AMP_SHORT[m].hint}</small>
          </button>
        ))}
      </div>
      <div className="tm-captures">
        <span className="label">Real amp captures</span>
        {caps.length > 0 ? (
          <select
            value={capture?.id ?? ''}
            onChange={(ev) => {
              const c = caps.find((x) => x.id === ev.target.value)
              void setGear('capture', c ? refOf(c) : undefined).catch((x) => props.onError(String(x)))
            }}
          >
            <option value="">None: use the amp above</option>
            {caps.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.gear === 'pedal' ? ' (pedal)' : c.gear === 'amp-cab' ? ' (amp + cab)' : ''}
              </option>
            ))}
          </select>
        ) : (
          <span className="muted">None yet. Find one on TONE3000 from the guitar panel (the button at the top right), or import a .nam file.</span>
        )}
        <label className="btn small">
          Import .nam
          <input type="file" accept=".nam" hidden onChange={(ev) => ev.target.files?.[0] && void importGearFile(ev.target.files[0]).catch((x) => props.onError(String(x)))} />
        </label>
      </div>
    </div>
  )
}

/** A real pedal (NAM capture) in the overdrive's place: the most faithful drive sound the app can make. */
function PedalPicker(props: { setup: ReturnType<typeof currentSetup>; onError: (s: string) => void }) {
  const caps = useCaptures().filter((c) => c.kind === 'nam')
  const pedals = caps.filter((c) => c.gear === 'pedal')
  const others = caps.filter((c) => c.gear !== 'pedal')
  return (
    <div className="tm-captures tm-pedal-cap">
      <span className="label">Real pedal capture</span>
      <select
        value={props.setup.pedal?.id ?? ''}
        onChange={(ev) => {
          const c = caps.find((x) => x.id === ev.target.value)
          void setGear('pedal', c ? refOf(c) : undefined).catch((x) => props.onError(String(x)))
        }}
      >
        <option value="">None: built-in overdrive</option>
        {pedals.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
        {others.length > 0 && (
          <optgroup label="Other captures">
            {others.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <label className="btn small">
        Import pedal .nam
        <input type="file" accept=".nam" hidden onChange={(ev) => ev.target.files?.[0] && void importGearFile(ev.target.files[0], true).catch((x) => props.onError(String(x)))} />
      </label>
      {props.setup.pedal && <span className="hint">The capture replaces Drive and Tone; Level still sets how hard it hits the amp.</span>}
    </div>
  )
}

function CabInfo(props: { setup: ReturnType<typeof currentSetup>; onError: (s: string) => void }) {
  const irs = useCaptures().filter((c) => c.kind === 'ir')
  const { setup } = props
  if (setup.capture?.gear === 'amp-cab') return <p className="hint">The captured amp already includes its cabinet.</p>
  return (
    <div className="tm-captures">
      <span className="label">Cab IR</span>
      <select
        value={setup.ir?.id ?? ''}
        onChange={(ev) => {
          const c = irs.find((x) => x.id === ev.target.value)
          void setGear('ir', c ? refOf(c) : undefined).catch((x) => props.onError(String(x)))
        }}
      >
        <option value="">Built-in 4x12</option>
        {irs.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <label className="btn small">
        Import .wav
        <input type="file" accept=".wav" hidden onChange={(ev) => ev.target.files?.[0] && void importGearFile(ev.target.files[0]).catch((x) => props.onError(String(x)))} />
      </label>
    </div>
  )
}

// ---- A round knob ------------------------------------------------------------------------

/** Drag up or down (or scroll, or use the arrow keys) to turn; double-click puts it back to its default. */
function Knob({ def, value, onChange, disabled }: { def: KnobDef; value: number; onChange: (v: number) => void; disabled?: boolean }) {
  const drag = useRef<{ y: number; v: number } | null>(null)
  const span = def.max - def.min
  const clamp = (v: number) => Math.max(def.min, Math.min(def.max, Math.round(v / def.step) * def.step))
  const frac = (value - def.min) / span
  const angle = -135 + frac * 270
  const change = (v: number) => {
    const c = clamp(v)
    if (c !== value) onChange(Number(c.toFixed(3)))
  }
  const down = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return
    ev.currentTarget.setPointerCapture(ev.pointerId)
    drag.current = { y: ev.clientY, v: value }
  }
  const move = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    // 160 px of travel turns the knob end to end; hold Shift for fine moves.
    const per = span / (ev.shiftKey ? 640 : 160)
    change(drag.current.v + (drag.current.y - ev.clientY) * per)
  }
  const up = () => {
    drag.current = null
  }
  const key = (ev: ReactKeyboardEvent<HTMLDivElement>) => {
    const big = span / 10
    const steps: Record<string, number> = { ArrowUp: def.step, ArrowRight: def.step, ArrowDown: -def.step, ArrowLeft: -def.step, PageUp: big, PageDown: -big }
    if (ev.key in steps) {
      ev.preventDefault()
      change(value + steps[ev.key])
    } else if (ev.key === 'Home') change(def.min)
    else if (ev.key === 'End') change(def.max)
  }
  // Wheel needs a non-passive listener to keep the page from scrolling.
  const ref = useRef<HTMLDivElement>(null)
  const latest = useRef({ value, change, disabled })
  useEffect(() => {
    latest.current = { value, change, disabled }
  })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const wheel = (ev: WheelEvent) => {
      if (latest.current.disabled) return
      ev.preventDefault()
      latest.current.change(latest.current.value + (ev.deltaY < 0 ? 1 : -1) * Math.max(def.step, span / 40))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [def.step, span])
  const r = 22
  const arc = (a0: number, a1: number) => {
    const p = (a: number) => {
      const rad = ((a - 90) * Math.PI) / 180
      return `${28 + r * Math.cos(rad)} ${28 + r * Math.sin(rad)}`
    }
    return `M ${p(a0)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p(a1)}`
  }
  // Knobs that go both ways (EQ) light up from the middle.
  const from = def.min < 0 ? 0 : -135
  return (
    <div
      ref={ref}
      className={`tm-knob ${disabled ? 'disabled' : ''}`}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={def.label}
      aria-valuemin={def.min}
      aria-valuemax={def.max}
      aria-valuenow={value}
      aria-disabled={disabled}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
      onDoubleClick={() => !disabled && change(def.def)}
      title="Drag up or down, scroll, or use the arrow keys. Double-click to reset."
    >
      <svg viewBox="0 0 56 56" width="64" height="64" aria-hidden>
        <path d={arc(-135, 135)} className="tm-knob-track" />
        {Math.abs(angle - from) > 0.5 && <path d={angle > from ? arc(from, angle) : arc(angle, from)} className="tm-knob-fill" />}
        <circle cx="28" cy="28" r="15" className="tm-knob-cap" />
        <line x1="28" y1="28" x2="28" y2="16" className="tm-knob-mark" transform={`rotate(${angle} 28 28)`} />
      </svg>
      <span className="tm-knob-val">{fmt(value, def.unit)}</span>
      <span className="tm-knob-label">{def.label}</span>
    </div>
  )
}
