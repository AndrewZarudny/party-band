// The Gig tab's ideas card: ready-made recipes for a set, Prev/Next through them, and after the last one
// Next asks Claude for a new idea built on the set that's going on (tone, loops, pads, tempo).
import { useState } from 'react'
import type { TonePreset } from '../audio/presets'
import { applyTone } from '../audio/presets'
import { costTag, useAiStatus } from '../aiCost'
import { BUILT_IN_IDEAS, fetchIdea, loadSavedIdeas, saveIdeas, tokens } from './ideas'
import type { GigIdea, SetSummary } from './ideas'
import { setLoopPrefs } from './tracks'
import type { GigLoopView } from './tracks'
import type { PadMeta } from './pads'

function Rich({ text }: { text: string }) {
  return (
    <>
      {tokens(text).map((k, i) =>
        k.t === 'b' ? <b key={i}>{k.s}</b> : k.t === 'i' ? <i key={i}>{k.s}</i> : k.t === 'kbd' ? <kbd key={i}>{k.s}</kbd> : <span key={i}>{k.s}</span>,
      )}
    </>
  )
}

const readAt = () => {
  try {
    return Math.max(0, Number(localStorage.getItem('gig-idea-at')) || 0)
  } catch {
    return 0
  }
}

interface Props {
  lp: GigLoopView
  pads: PadMeta[]
  looping: boolean[]
  presets: TonePreset[]
  favorites: TonePreset[]
  presetId: string | null | undefined
  open: boolean
  onOpen: (open: boolean) => void
}

export function IdeasCard({ lp, pads, looping, presets, favorites, presetId, open, onOpen }: Props) {
  const [saved, setSaved] = useState<GigIdea[]>(loadSavedIdeas)
  const ideas = [...BUILT_IN_IDEAS, ...saved]
  const [at, setAtState] = useState(() => Math.min(readAt(), ideas.length - 1))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wish, setWish] = useState('')
  const ai = useAiStatus()
  const idea = ideas[Math.min(at, ideas.length - 1)]
  const last = at >= ideas.length - 1
  const hasLoops = lp.tracks.some((t) => t.layers > 0)

  const setAt = (i: number) => {
    setAtState(i)
    setError(null)
    try {
      localStorage.setItem('gig-idea-at', String(i))
    } catch {
      /* storage unavailable */
    }
  }

  const summary = (): SetSummary => ({
    tone: presets.find((p) => p.id === presetId)?.name ?? null,
    favoriteTones: favorites.map((p) => p.name),
    looper: {
      mode: lp.mode,
      bars: lp.bars,
      bpm: lp.bpm,
      loopSeconds: Math.round(lp.loopSec * 100) / 100,
      tracks: lp.tracks.map((t, i) => ({ track: i + 1, layers: t.layers, muted: t.muted })),
    },
    pads: pads.map((p, i) => ({ key: i + 1, name: p.name || 'empty', mode: p.mode, pitch: p.pitch ?? 0, playing: !!looping[i] })),
    ideasSoFar: ideas.map((i) => i.title),
    wish: wish.trim() || undefined,
  })

  const next = async () => {
    if (!last) return setAt(at + 1)
    setBusy(true)
    setError(null)
    const r = await fetchIdea(summary())
    setBusy(false)
    if (!r.idea) return setError(r.error ?? 'No idea came back.')
    const all = [...saved, r.idea]
    saveIdeas(all)
    setSaved(all.slice(-30))
    setWish('')
    setAt(BUILT_IN_IDEAS.length + Math.min(all.length, 30) - 1)
  }

  const tone = presets.find((p) => p.name.toLowerCase() === idea.tone.toLowerCase())
  const use = () => {
    if (tone) void applyTone(tone)
    if (!hasLoops) setLoopPrefs({ mode: 'bars', bars: idea.bars, bpm: idea.bpm, click: true })
  }
  const tag = costTag(ai, ai?.estimates['gig-idea'] ?? 0.012)

  return (
    <details className="gig-card gig-guide gig-o1" open={open} onToggle={(ev) => onOpen((ev.target as HTMLDetailsElement).open)}>
      <summary>
        <h3 style={{ display: 'inline' }}>{idea.title}</h3>
        <span className="gig-idea-count">
          {' '}
          · idea {at + 1} of {ideas.length}
          {idea.ai ? ' · by Claude' : ''}
        </span>
      </summary>
      <p className="gig-idea-mood">{idea.mood}</p>
      <div className="gig-idea-setup">
        <span>
          <i>{idea.tone}</i> · {idea.bars} bar{idea.bars === 1 ? '' : 's'} · {idea.bpm} BPM
        </span>
        <button
          className="btn small"
          onClick={use}
          disabled={hasLoops && !tone}
          title={hasLoops ? 'Loops are recorded, so the tempo stays; this sets the tone only' : 'Sets the tone, Bars mode, bars, BPM and the click'}
        >
          {hasLoops ? 'Use this tone' : 'Use these settings'}
        </button>
      </div>
      <ol>
        {idea.steps.map((s, i) => (
          <li key={i}>
            <b>{s.head}</b> <Rich text={s.text} />
          </li>
        ))}
      </ol>
      {idea.tip && <p className="hint">{idea.tip}</p>}
      <div className="gig-idea-nav">
        <button className="btn small" disabled={at === 0 || busy} onClick={() => setAt(at - 1)}>
          ← Prev
        </button>
        {last && (
          <input
            className="gig-idea-wish"
            value={wish}
            maxLength={160}
            placeholder="Optional: what you'd like next (darker, more groove, in E…)"
            onChange={(ev) => setWish(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter' && !busy) void next()
            }}
          />
        )}
        <button className={`btn small ${last ? 'primary' : ''}`} disabled={busy || (last && ai !== null && !ai.ai)} onClick={() => void next()}>
          {busy ? 'Writing an idea for your set…' : last ? `New idea with AI${tag ? ` ${tag}` : ''} →` : 'Next →'}
        </button>
      </div>
      {last && ai !== null && !ai.ai && <p className="hint">New ideas need Claude: install Claude Code on this computer and sign in (AI teacher at the top).</p>}
      {last && ai?.ai && !busy && !error && <p className="hint">Claude writes the next idea from what's going on now: your tone, the recorded tracks, the pads and the tempo.</p>}
      {error && <p className="gig-err">{error}</p>}
    </details>
  )
}
