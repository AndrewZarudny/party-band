// The looper's voice section: the mic (which one, its level), a take of any length sung over the loops, and the
// takes kept so far. To loop a phrase instead, a looper track's own Guitar / Voice switch records from this mic.
import { useEffect, useState } from 'react'
import { PAD_KEYS, setPadSample, usePads } from './pads'
import { isVoiceId, refreshSamples, renameSample, useSamples } from './samples'
import type { SavedSample } from './samples'
import { clock } from './timing'
import { gigLoop, useGigLoop } from './tracks'
import { autoVoiceDelayMs, closeMic, micPeak, openMic, setMicDevice, setMicPrefs, setVoiceDelay, useMic, voiceDelayMs } from './voiceMic'
import { looksBluetooth } from './voiceMath'
import { MAX_TAKE_SEC, deleteTake, downloadTake, fitsLoop, playTake, setVoiceVolume, stopTake, toggleTake, useVoice } from './voiceTakes'
import { Icon } from '../components/Icon'

/** The mic's level about 20 times a second; "too loud" stays lit for a second and a half. */
function MicMeter() {
  const [m, setM] = useState({ peak: 0, clip: false })
  useEffect(() => {
    let last = -1e9
    const id = window.setInterval(() => {
      const peak = micPeak()
      if (peak >= 0.99) last = performance.now()
      setM({ peak, clip: performance.now() - last < 1500 })
    }, 50)
    return () => window.clearInterval(id)
  }, [])
  return (
    <>
      <div className="gig-meter gig-voice-meter" role="meter" aria-label="Voice level" aria-valuemin={0} aria-valuemax={1} aria-valuenow={Math.round(Math.min(1, m.peak) * 100) / 100}>
        <div style={{ width: `${Math.min(1, Math.sqrt(m.peak)) * 100}%` }} className={m.clip ? 'hot' : ''} />
      </div>
      {m.clip && <span className="gig-err">Too loud: turn the gain down</span>}
    </>
  )
}

function TakeRow({ s, state }: { s: SavedSample; state?: 'waiting' | 'playing' }) {
  const pads = usePads()
  const [name, setName] = useState(s.name)
  const [sure, setSure] = useState(false)
  const [pad, setPad] = useState('')
  return (
    <li className="gig-take">
      <button className={`gig-browser-play ${state ? 'on' : ''}`} aria-label={state ? `Stop ${s.name}` : `Play ${s.name}`} onClick={() => void playTake(s.id)}>
        {state ? <Icon name="stop" /> : <Icon name="play" />}
      </button>
      <input
        aria-label="Name of the take"
        value={name}
        maxLength={40}
        onChange={(ev) => setName(ev.target.value)}
        onBlur={() => (name.trim() ? void renameSample(s.id, name) : setName(s.name))}
        onKeyDown={(ev) => {
          ev.stopPropagation()
          if (ev.key === 'Enter') ev.currentTarget.blur()
        }}
      />
      <span className="hint">
        {clock(s.sec)}
        {state === 'waiting' ? ' · comes in at its place in the loop' : fitsLoop(s.id) ? ' · in time with the loop' : ''}
      </span>
      <select
        aria-label={`Put ${s.name} on a pad`}
        value={pad}
        onChange={(ev) => {
          setPad(ev.target.value)
          if (ev.target.value) void setPadSample(Number(ev.target.value), s.id)
        }}
      >
        <option value="">Put on a pad…</option>
        {pads.pads.slice(0, pads.count).map((p, k) => (
          <option key={k} value={k}>
            {PAD_KEYS[k].toUpperCase()}: {p.name}
          </option>
        ))}
      </select>
      <button className="btn small" onClick={() => void downloadTake(s.id)} title="Save as a 24-bit WAV file">
        ⤓ WAV
      </button>
      <button className={`btn small ${sure ? 'primary' : 'ghost'}`} aria-label={`Delete ${s.name}`} onBlur={() => setSure(false)} onClick={() => (sure ? void deleteTake(s.id) : setSure(true))}>
        {sure ? 'Delete?' : <Icon name="trash" />}
      </button>
    </li>
  )
}

export function VoiceCard() {
  const m = useMic()
  const v = useVoice()
  const lp = useGigLoop()
  const takes = useSamples().filter((s) => isVoiceId(s.id))
  useEffect(() => {
    void refreshSamples()
    // Leaving the tab ends a take (it is kept) and lets go of the mic, unless a track is recording the voice.
    return () => {
      const busy = gigLoop().tracks.some((t) => t.source === 'voice' && (t.state === 'recording' || t.state === 'overdubbing'))
      void Promise.resolve(stopTake()).then(() => !busy && closeMic())
    }
  }, [])
  const delay = voiceDelayMs()
  const handSet = m.timing[m.label] !== undefined
  const running = lp.loopSec > 0

  return (
    <div className="gig-voice">
      <div className="gig-voice-row">
        <span className="gig-voice-title"><Icon name="mic" /> Voice</span>
        <button className={`btn gig-rec ${v.recording ? 'on' : ''}`} disabled={v.saving || m.opening} onClick={() => void toggleTake()} title={`Records the microphone, up to ${MAX_TAKE_SEC / 60} minutes, while the loops play (key A)`}>
          {v.recording ? <><Icon name="stop" /> Stop · {clock(v.sec)}</> : v.saving ? 'Saving…' : m.opening ? 'Starting the mic…' : <><Icon name="record" /> Record voice</>} <kbd>A</kbd>
        </button>
        {m.on ? (
          <>
            <MicMeter />
            <button className="btn small ghost" disabled={v.recording} onClick={closeMic}>
              Mic off
            </button>
          </>
        ) : (
          <button className="btn small" disabled={m.opening} onClick={() => void openMic()}>
            Turn the mic on
          </button>
        )}
      </div>
      {m.on && (
        <div className="gig-voice-row">
          <select aria-label="Microphone" value={m.inputs.some((d) => d.id === m.deviceId) ? m.deviceId : ''} disabled={v.recording} onChange={(ev) => void setMicDevice(ev.target.value)}>
            <option value="">Default mic{m.deviceId ? '' : `: ${m.label}`}</option>
            {m.inputs
              .filter((d) => d.id && d.id !== 'default')
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
          </select>
          {m.channels > 1 && (
            <div className="seg" role="group" aria-label="Which input the mic is in">
              {([0, 1] as const).map((c) => (
                <button key={c} className={m.channel === c ? 'on' : ''} aria-pressed={m.channel === c} disabled={v.recording} onClick={() => setMicPrefs({ channel: c })}>
                  Input {c + 1}
                </button>
              ))}
            </div>
          )}
          <label className="gig-voice-range">
            Gain
            <input type="range" min={0} max={30} step={1} value={m.gainDb} onChange={(ev) => setMicPrefs({ gainDb: Number(ev.target.value) })} aria-label="Mic gain" />+{m.gainDb} dB
          </label>
          <label className="gig-check" title="Takes out rumble and breath thumps below 80 Hz, under the voice">
            <input type="checkbox" checked={m.lowCut} onChange={(ev) => setMicPrefs({ lowCut: ev.target.checked })} />
            Low cut
          </label>
          <label className="gig-voice-range" title="How much earlier the voice is placed, to make up for the sound's trip through the computer. If your voice sits late on the loop, raise it; early, lower it. Counts from the next recording.">
            Timing
            <input type="range" min={0} max={300} step={5} value={delay} onChange={(ev) => setVoiceDelay(Number(ev.target.value))} aria-label="Voice timing" />
            {delay} ms
          </label>
          {handSet && (
            <button className="btn small ghost" onClick={() => setVoiceDelay(null)}>
              Auto ({autoVoiceDelayMs()} ms)
            </button>
          )}
        </div>
      )}
      {m.error && <p className="hint gig-err">{m.error}</p>}
      {v.error && (
        <p className="hint gig-err">
          {v.error}{' '}
          {v.rescue && (
            <a className="gig-last" href={v.rescue.url} download={v.rescue.name}>
              ⤓ {v.rescue.name}
            </a>
          )}
        </p>
      )}
      {m.on && looksBluetooth(m.label) && <p className="hint gig-err">This looks like a Bluetooth mic: those record in phone-call quality. The Mac's own mic or a wired one sounds much better.</p>}
      <p className="hint gig-help">
        {running ? 'Sing over the loops for as long as you like; the take remembers its place in the loop.' : 'Sing on your own, or record a loop first and sing over it.'} To loop a phrase, switch a track to Voice. Wear headphones, or the
        mic records the loops too.
      </p>
      {takes.length > 0 && (
        <>
          <ul className="gig-takes" aria-label="Voice takes">
            {takes.map((s) => (
              <TakeRow key={s.id} s={s} state={v.playing[s.id]} />
            ))}
          </ul>
          <label className="gig-voice-range">
            Takes volume
            <input type="range" min={0} max={1.5} step={0.01} value={v.volume} onChange={(ev) => setVoiceVolume(Number(ev.target.value))} aria-label="Takes volume" />
            {Math.round(v.volume * 100)}%
          </label>
        </>
      )}
    </div>
  )
}
