// A chord name anywhere in the app: point at it (or tab to it) and a small box shows how to hold it, with a button
// that strums it. One card for the whole app (ChordCard, mounted in App), placed by the name, inside the window.
import type { ReactNode } from 'react'
import { useEffect, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ChordDiagram } from './PartViews'
import { holdChord, splitChords } from '../music/chordNames'
import { strum } from '../audio/strum'
import { Icon } from './Icon'

// ---- The one card ---------------------------------------------------------------------------

interface Tip {
  symbol: string
  rect: { left: number; top: number; right: number; bottom: number }
}

let tip: Tip | null = null
let hideTimer = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function show(symbol: string, el: HTMLElement) {
  window.clearTimeout(hideTimer)
  const r = el.getBoundingClientRect()
  tip = { symbol, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }
  emit()
}
/** Hides after a short wait, so the pointer can move from the name onto the card. */
function hideSoon() {
  window.clearTimeout(hideTimer)
  hideTimer = window.setTimeout(() => {
    tip = null
    emit()
  }, 220)
}
function keep() {
  window.clearTimeout(hideTimer)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

const W = 180
const H = 270

/** The card itself: mounted once, in App. */
export function ChordCard() {
  const t = useSyncExternalStore(subscribe, () => tip)
  useEffect(() => {
    if (!t) return
    const close = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        tip = null
        emit()
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [t])
  if (!t) return null
  const held = holdChord(t.symbol)
  if (!held) return null
  // Below the name, or above it when there's no room; never off the side of the window.
  const vw = window.innerWidth
  const vh = window.innerHeight
  const left = Math.min(vw - W - 8, Math.max(8, (t.rect.left + t.rect.right) / 2 - W / 2))
  const below = t.rect.bottom + 6 + H < vh
  const top = below ? t.rect.bottom + 6 : Math.max(8, t.rect.top - 6 - H)
  const played1 = held.frets.filter((f) => f > 0)
  const low = played1.length ? Math.min(...played1) : 0
  const hear = () => void strum(held.midis)
  return createPortal(
    <div className="chord-card" role="tooltip" style={{ left, top, width: W }} onMouseEnter={keep} onMouseLeave={hideSoon}>
      <ChordDiagram shape={{ frets: held.frets }} name={held.name} size={1.1} fingers={held.fingers} />
      <p className="hint">
        {held.simplified ? `Shown as ${held.simplified}, the easier chord. ` : ''}
        {held.bass ? `Add ${held.bass} in the bass if you can. ` : ''}
        {held.barre ? `Barre fret ${held.barre.fret} with your index. ` : low > 4 ? `Starts at fret ${low}. ` : ''}
        1 index … 4 pinky · × skip · ○ open
      </p>
      <button type="button" className="btn small chord-card-play" onClick={hear} onFocus={keep}>
        <Icon name="play" /> Hear it
      </button>
    </div>,
    document.body,
  )
}

// ---- Chord names --------------------------------------------------------------------------

/**
 * A chord name you can point at to see how to hold it. Children default to the name. Clicking the name strums it,
 * unless `noStrum` (the name sits inside a button that does something else).
 */
export function ChordName({ symbol, children, className, noStrum }: { symbol: string; children?: ReactNode; className?: string; noStrum?: boolean }) {
  const held = holdChord(symbol)
  if (!held) return <>{children ?? symbol}</>
  return (
    <>
      <span
        className={`chord-name${className ? ` ${className}` : ''}`}
        tabIndex={noStrum ? undefined : 0}
        aria-label={`${symbol}: point to see how to hold it`}
        onMouseEnter={(ev) => show(held.name, ev.currentTarget)}
        onMouseLeave={hideSoon}
        onFocus={(ev) => show(held.name, ev.currentTarget)}
        onBlur={hideSoon}
        onClick={
          noStrum
            ? undefined
            : (ev) => {
                ev.stopPropagation()
                void strum(held.midis)
              }
        }
        onKeyDown={
          noStrum
            ? undefined
            : (ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault()
                  void strum(held.midis)
                }
              }
        }
      >
        {children ?? symbol}
      </span>
    </>
  )
}

/** Prose with every chord name in it made pointable (see splitChords for which words count). */
export function ChordText({ text, bare, noStrum }: { text: string; bare?: boolean; noStrum?: boolean }) {
  return (
    <>
      {splitChords(text, { bare }).map((p, i) =>
        p.chord ? (
          <ChordName key={i} symbol={p.chord} noStrum={noStrum}>
            {p.s}
          </ChordName>
        ) : (
          <span key={i}>{p.s}</span>
        ),
      )}
    </>
  )
}

/** A list of chord names joined by `sep` ("C → G → Am"). */
export function ChordList({ symbols, sep = ' → ' }: { symbols: string[]; sep?: string }) {
  return (
    <>
      {symbols.map((s, i) => (
        <span key={i}>
          {i > 0 && sep}
          <ChordName symbol={s} />
        </span>
      ))}
    </>
  )
}
