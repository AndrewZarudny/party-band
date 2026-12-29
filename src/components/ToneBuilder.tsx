import { useEffect, useReducer, useState } from 'react'
import { engine } from '../audio/engine'
import { useEngineState } from '../audio/hooks'
import type { GearRef, TonePreset } from '../audio/presets'
import { BUILT_IN, addGear, applyTone, currentSetup, deletePreset, importGearFile, loadPresets, onSetup, savePreset, setGear } from '../audio/presets'
import type { AmpModel, Tone } from '../audio/tone'
import { AMP_MODELS, isOn, modelOf } from '../audio/tone'
import { BOXES, turnKnob } from '../audio/toneBoard'
import type { SelectResult, T3kModel, T3kTone } from '../tone3000/client'
import { captureKindFor, downloadModel, getClientId, licenseLabel, startSelect } from '../tone3000/client'
import { ModelPicker, Tone3000Setup } from './ToneGear'
import { OriginalTone } from './OriginalTone'
import { Icon } from './Icon'

function Credit({ g }: { g: GearRef }) {
  return (
    <span className="gear-credit">
      {g.url ? (
        <a href={g.url} target="_blank" rel="noreferrer">
          {g.name}
        </a>
      ) : (
        g.name
      )}
      {g.creator && <> by {g.creator}</>}
      {g.license && <small> · {licenseLabel(g.license)}</small>}
    </span>
  )
}

/** Build a tone (amp or capture, cab or IR, knobs) and keep it as a named preset. */
export function ToneBuilder({ t3kResult, onT3kDone }: { t3kResult: SelectResult | null; onT3kDone: () => void }) {
  const e = useEngineState()
  const [, refresh] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onSetup(refresh), [])
  const setup = currentSetup()
  const presets = loadPresets()
  const editing = presets.find((p) => p.id === setup.presetId)
  const [name, setName] = useState(editing?.name ?? '')
  // Another preset (or a rename): the name field follows it.
  const editKey = editing ? `${editing.id}\n${editing.name}` : ''
  const [nameFor, setNameFor] = useState(editKey)
  if (nameFor !== editKey) {
    setNameFor(editKey)
    setName(editing?.name ?? '')
  }
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [setupFor, setSetupFor] = useState<'capture' | 'ir' | null>(null)
  const [picker, setPicker] = useState<string | null>(null)

  // Back from TONE3000's picker: choose a version of the tone.
  useEffect(() => {
    // "Get original tone" handles its own round trips.
    if (!t3kResult || t3kResult.context?.plan) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- takes in the one-shot result of TONE3000's picker, then onT3kDone clears it
    if ('toneId' in t3kResult) setPicker(t3kResult.toneId)
    else if ('error' in t3kResult) setError(t3kResult.error)
    onT3kDone()
  }, [t3kResult, onT3kDone])

  const setTone = (patch: Partial<Tone>) => engine.setTone({ ...e.tone, ...patch })
  const captureOn = !!setup.capture

  const goTone3000 = (slot: 'capture' | 'ir') => {
    if (!getClientId()) return setSetupFor(slot)
    setBusy('Opening TONE3000…')
    startSelect(slot, { songId: '', track: '', variant: '', slot }).catch((err) => {
      setBusy('')
      setError(String(err))
    })
  }

  const useModel = async (tone: T3kTone, model: T3kModel) => {
    const isIr = tone.format === 'ir'
    await addGear({
      id: `t3k-${tone.id}-${model.id}`,
      kind: isIr ? 'ir' : 'nam',
      name: model.name && model.name !== tone.title ? `${tone.title} · ${model.name}` : tone.title,
      gear: isIr ? undefined : captureKindFor(tone),
      creator: tone.user?.username,
      license: tone.license,
      url: tone.url ?? `https://www.tone3000.com/tones/${tone.id}`,
      addedAt: Date.now(),
      data: await downloadModel(model),
    })
  }

  const pickPreset = (p: TonePreset) => void applyTone(p).catch((err) => setError(String(err)))

  return (
    <section className="tone-builder">
      <div className="row spread">
        <h3>Tone</h3>
        <button className="link" onClick={() => window.dispatchEvent(new CustomEvent('fretwise-open-tab', { detail: 'tone' }))}>
          Open the Tone builder (pedals, gate, amp)
        </button>
        <label className="toggle-inline">
          {/* Ticked only when the amp really plays: a temporary mute shows here, and ticking lifts it. */}
          <input type="checkbox" checked={e.ampOn} onChange={(ev) => engine.setHearAmp(ev.target.checked)} /> Hear amp
          {e.hearAmp && !e.ampOn && <span className="hint"> (muted {e.mutedFor.has('tuner') ? 'while the Tuner is open' : 'for the mic in Lessons'})</span>}
        </label>
      </div>

      <OriginalTone onReady={setName} needKey={() => setSetupFor('capture')} />

      {presets.length > 0 && (
        <div className="preset-group">
          <span className="label">My tones</span>
          <div className="presets">
            {presets.map((p) => (
              <span key={p.id} className={`preset-chip ${p.id === setup.presetId ? 'on' : ''}`}>
                <button onClick={() => pickPreset(p)}>
                  {p.name}
                  {p.capture ? ' ●' : ''}
                </button>
                <button className="x" title="Delete preset" onClick={() => deletePreset(p.id)}>
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="preset-group">
        <span className="label">Starting points</span>
        <div className="presets">
          {BUILT_IN.map((p) => (
            <button key={p.id} className={`seg ${p.id === setup.presetId ? 'on' : ''}`} onClick={() => pickPreset(p)}>
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="save-row">
        <input value={name} onChange={(ev) => setName(ev.target.value)} aria-label="Tone name" placeholder="Name this tone, e.g. Livin' It Up" />
        {editing && (
          <button className="btn small primary" onClick={() => savePreset(name || editing.name, editing.id)}>
            Update “{editing.name}”
          </button>
        )}
        <button className={`btn small ${editing ? '' : 'primary'}`} disabled={!name.trim()} onClick={() => savePreset(name)}>
          Save as new
        </button>
      </div>

      <div className="gear-box">
        <div className="gear-line">
          <span className="label">Amp</span>
          {captureOn ? (
            <Credit g={setup.capture!} />
          ) : (
            <select value={modelOf(e.tone)} onChange={(ev) => setTone({ model: ev.target.value as AmpModel })}>
              {Object.entries(AMP_MODELS).map(([id, m]) => (
                <option key={id} value={id}>
                  Built-in: {m.label}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="gear-actions">
          <button className="btn small" disabled={!!busy} onClick={() => goTone3000('capture')}>
            {captureOn ? 'Change on TONE3000' : 'Find amp on TONE3000'}
          </button>
          <label className="btn small">
            Import .nam
            <input type="file" accept=".nam" hidden onChange={(ev) => ev.target.files?.[0] && void importGearFile(ev.target.files[0]).catch((x) => setError(String(x)))} />
          </label>
          {captureOn && (
            <button className="link" onClick={() => void setGear('capture', undefined)}>
              use built-in amp
            </button>
          )}
        </div>
        <div className="gear-line">
          <span className="label">Cab</span>
          {setup.ir ? <Credit g={setup.ir} /> : <span className="muted">{setup.capture?.gear === 'amp-cab' ? 'Included in the capture' : 'Built-in cabinet'}</span>}
        </div>
        <div className="gear-actions">
          <button className="btn small" disabled={!!busy} onClick={() => goTone3000('ir')}>
            {setup.ir ? 'Change IR on TONE3000' : 'Find cab IR on TONE3000'}
          </button>
          <label className="btn small">
            Import .wav
            <input type="file" accept=".wav" hidden onChange={(ev) => ev.target.files?.[0] && void importGearFile(ev.target.files[0]).catch((x) => setError(String(x)))} />
          </label>
          {setup.ir && (
            <button className="link" onClick={() => void setGear('ir', undefined)}>
              remove IR
            </button>
          )}
        </div>
        {busy && <p className="hint">{busy}</p>}
        {error && <div className="error">{error}</div>}
      </div>

      {/* Every knob of the board, in signal order, with the same ranges as the Tone builder tab. A dimmed group is
          switched off there; turning one of its knobs switches it back on. */}
      <div className="quick-board">
        {BOXES.filter((b) => b.knobs.length).map((b) => {
          // Off when switched off on the board, or when its main knob is at 0 (never set counts as 0).
          const on = b.id === 'amp' || b.id === 'cab' || (isOn(e.tone, b.id) && (!b.main || ((e.tone[b.main] as number | undefined) ?? 0) > 0))
          return (
            <div key={b.id} className={`quick-box ${on ? '' : 'off'}`}>
              <span className="label">
                {b.name}
                {!on && <small> (off)</small>}
              </span>
              <div className="knobs">
                {b.knobs.map((kn) => (
                  <Knob
                    key={kn.key}
                    label={kn.label}
                    unit={kn.unit}
                    v={(e.tone[kn.key] as number | undefined) ?? (kn.key === b.main ? 0 : kn.def)}
                    min={kn.min}
                    max={kn.max}
                    step={kn.step}
                    set={(v) => engine.setTone(turnKnob(engine.tone, b, kn.key, v))}
                    disabled={(kn.key === 'gain' && captureOn && setup.capture?.gear !== 'pedal') || (!!setup.pedal && (kn.key === 'drive' || kn.key === 'driveTone'))}
                  />
                ))}
              </div>
            </div>
          )
        })}
        <div className="quick-box">
          <span className="label">Freeze</span>
          <div className="knobs">
            <button className={`btn small ${e.frozen ? 'primary' : ''}`} aria-pressed={e.frozen} onClick={() => engine.setFreeze(!e.frozen)} title="Hold what's ringing as an endless pad (key F in the Gig tab)">
              {e.frozen ? <><Icon name="freeze" /> Frozen</> : <><Icon name="freeze" /> Freeze</>}
            </button>
            <Knob label="Level" v={e.tone.freezeLevel ?? 8} min={0} max={10} step={0.5} set={(freezeLevel) => setTone({ freezeLevel })} />
          </div>
        </div>
      </div>
      {!captureOn && !setup.ir && (
        <label className="toggle-inline">
          <input type="checkbox" checked={e.tone.cab} onChange={(ev) => setTone({ cab: ev.target.checked })} /> Built-in cabinet
        </label>
      )}
      {captureOn && <p className="hint">With a capture, gain comes from the captured amp; the EQ and effects still apply.</p>}
      <a className="t3k-badge" href="https://www.tone3000.com" target="_blank" rel="noreferrer">
        Powered by TONE3000
      </a>

      {setupFor && (
        <Tone3000Setup
          onClose={() => setSetupFor(null)}
          onDone={() => {
            const slot = setupFor
            setSetupFor(null)
            goTone3000(slot)
          }}
        />
      )}
      {picker && <ModelPicker toneId={picker} onUse={useModel} onClose={() => setPicker(null)} />}
    </section>
  )
}

function Knob({ label, v, min, max, step = 1, unit, set, disabled }: { label: string; v: number; min: number; max: number; step?: number; unit?: string; set: (v: number) => void; disabled?: boolean }) {
  return (
    <label className={`knob ${disabled ? 'disabled' : ''}`}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={v} disabled={disabled} onChange={(e) => set(Number(e.target.value))} />
      <b>
        {Number.isInteger(v) ? v : v.toFixed(1)}
        {unit && <small> {unit}</small>}
      </b>
    </label>
  )
}
