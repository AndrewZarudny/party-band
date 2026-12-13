// The Mix panel's Auto-mix button: listens for a few seconds, then sets the faders and the polish (automix.ts).
// Undo puts back the faders and the polish from before; the Polish switch turns the EQ and glue on or off.
import { useRef, useState } from 'react'
import { engine } from '../audio/engine'
import { listen, loadPolish, planMix, savePolish, type MixPlan, type Polish } from './automix'
import { gigBus, setPolish, wake } from './bus'
import { gigLoop, setTrackMix, trackSources } from './tracks'

interface Props {
  mix: { loops: number; pads: number }
  onMix: (m: Partial<{ loops: number; pads: number }>) => void
}

interface Before {
  tracks: number[]
  loops: number
  pads: number
  polish: Polish | null
}

export function AutoMix({ mix, onMix }: Props) {
  const [busy, setBusy] = useState<number | null>(null)
  const [result, setResult] = useState<MixPlan | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [polish, setPol] = useState<Polish | null>(() => loadPolish())
  const [before, setBefore] = useState<Before | null>(null)
  const [last, setLast] = useState<Polish | null>(polish) // the polish to turn back on
  const stop = useRef<AbortController | null>(null)

  const run = async () => {
    wake()
    setMsg(null)
    setResult(null)
    const b = await gigBus()
    const lp = gigLoop()
    const playing = lp.tracks.map((t) => (t.state === 'playing' || t.state === 'overdubbing') && !t.muted)
    // One full loop (4–12 s) when loops are going, so a quiet bar doesn't fool it; else 8 s of playing.
    const sec = lp.loopSec ? Math.min(12, Math.max(4, lp.loopSec + 0.3)) : 8
    const srcs = trackSources().map((n, i) => (playing[i] ? n : null))
    const ac = new AbortController()
    stop.current = ac
    setBusy(0)
    try {
      const [guitar, pads, ...tracks] = await listen(b.ctx, [engine.output, b.pads, ...srcs], sec, (f) => setBusy(f), ac.signal)
      const cur = { tracks: lp.tracks.map((t) => t.volume), loops: mix.loops, pads: mix.pads }
      const plan = planMix({ guitar, pads, tracks }, cur)
      if (!plan) {
        setMsg('Nothing to mix yet: start a loop or two (and play along), then press Auto-mix.')
        return
      }
      setBefore({ ...cur, polish })
      plan.tracks.forEach((v, i) => v !== null && setTrackMix(i, { volume: v }))
      onMix(plan.pads !== null ? { loops: plan.loops, pads: plan.pads } : { loops: plan.loops })
      setPolish(plan.polish)
      savePolish(plan.polish)
      setPol(plan.polish)
      setLast(plan.polish)
      setResult(plan)
      if (!guitar) setMsg("I didn't hear the guitar, so the loops were balanced against each other. Play along while it listens to set them under your guitar.")
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMsg("Auto-mix couldn't listen: " + (e as Error).message)
    } finally {
      setBusy(null)
      stop.current = null
    }
  }

  const undo = () => {
    const u = before
    if (!u) return
    u.tracks.forEach((v, i) => setTrackMix(i, { volume: v }))
    onMix({ loops: u.loops, pads: u.pads })
    setPolish(u.polish)
    savePolish(u.polish)
    setPol(u.polish)
    setBefore(null)
    setResult(null)
    setMsg('Back to the mix from before.')
  }

  const togglePolish = () => {
    const next = polish ? null : last
    setPolish(next)
    savePolish(next)
    setPol(next)
  }

  return (
    <div className="gig-automix">
      <div className="gig-automix-row">
        {busy === null ? (
          <button className="btn small primary" onClick={() => void run()} title="Listens to the guitar, the loops and the pads for one loop, then sets the faders and a gentle EQ and glue on the loops">
            Auto-mix
          </button>
        ) : (
          <button className="btn small" onClick={() => stop.current?.abort()}>
            Listening… {Math.round(busy * 100)}%
          </button>
        )}
        {before && busy === null && (
          <button className="btn small" onClick={undo} title="Put the faders and the polish back as they were before">
            Undo auto-mix
          </button>
        )}
        {last && (
          <label className="gig-automix-polish" title="Low cut, mud cut and a dip for the guitar on the loops; soft glue compression on loops and pads">
            <input type="checkbox" checked={!!polish} onChange={togglePolish} /> Polish
          </label>
        )}
      </div>
      {busy !== null && <span className="hint">Keep playing as you would in the set: it's listening to the guitar, each loop and the pads.</span>}
      {result && <span className="hint">{result.notes.length ? result.notes.join(' · ') : 'Already well balanced: nothing to change.'}</span>}
      {msg && <span className="hint">{msg}</span>}
    </div>
  )
}
