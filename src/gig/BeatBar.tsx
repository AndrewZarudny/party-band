// The looper's drum beat row: pick a beat, play or stop it, set its volume. It plays at the looper's tempo and,
// with a loop, locked to it (see beats.ts).
import { BEATS, BEAT_STYLES, beatById, fitBars } from './beatPatterns'
import { pickBeat, setBeatVolume, toggleBeat, useBeat } from './beats'
import { setLoopPrefs, useGigLoop } from './tracks'
import { Icon } from '../components/Icon'

export function BeatBar({ hasLoop }: { hasLoop: boolean }) {
  const bt = useBeat()
  const lp = useGigLoop()
  const def = beatById(bt.id)
  const fit = lp.loopSec > 0 && lp.origin !== null ? fitBars(lp.loopSec, lp.bpm) : null
  const status = bt.error
    ? bt.error
    : !bt.on
      ? def
        ? `${def.desc}. Suits about ${def.bpm} BPM.`
        : ''
      : lp.countIn !== null
        ? 'Comes in on the loop\'s top after the count-in.'
        : fit
        ? lp.playing
          ? `Locked to the loop: ${fit.bars} bar${fit.bars > 1 ? 's' : ''} at ${fit.bpm.toFixed(1)} BPM.`
          : 'Waits for Play all.'
        : `Playing at ${lp.bpm} BPM. Record a loop and it locks to it.`
  return (
    <div className="gig-beat">
      <span className="gig-beat-label">Drums</span>
      <select value={bt.id} onChange={(ev) => pickBeat(ev.target.value)} aria-label="Drum beat">
        {BEAT_STYLES.map((s) => (
          <optgroup key={s} label={s}>
            {BEATS.filter((b) => b.style === s).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <button className={`btn small ${bt.on ? 'primary' : ''}`} aria-pressed={bt.on} onClick={() => void toggleBeat()} title="Play the beat at the looper's tempo (key D)">
        {bt.loading ? '…' : bt.on ? <><Icon name="stop" /> Stop drums</> : <><Icon name="play" /> Drums</>} <kbd>D</kbd>
      </button>
      <label className="gig-beat-vol" title="The beat's own volume (the Loops fader turns it down too)">
        <input type="range" min={0} max={1.5} step={0.01} value={bt.vol} onChange={(ev) => setBeatVolume(Number(ev.target.value))} aria-label="Drum volume" />
        {Math.round(bt.vol * 100)}%
      </label>
      {def && !hasLoop && Math.abs(def.bpm - lp.bpm) > 6 && (
        <button className="btn small ghost" onClick={() => setLoopPrefs({ bpm: def.bpm })} title="Set the looper's tempo to the one this beat suits">
          Use {def.bpm} BPM
        </button>
      )}
      <span className={`hint ${bt.error ? 'gig-err' : ''}`}>{status}</span>
    </div>
  )
}
