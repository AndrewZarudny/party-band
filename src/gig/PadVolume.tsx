// A pad's own volume, along the bottom of its tile: drag, scroll the mouse wheel over it (Shift for fine
// steps), arrow keys, double-click for 0 dB. The same 0–1.5 gain as the editor's Pad volume fader.
import { useEffect, useRef } from 'react'

const dbText = (v: number) => (v <= 0.0005 ? '−∞' : `${(20 * Math.log10(v)).toFixed(1).replace('-', '−')} dB`)

export function PadVolume({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const live = useRef({ value, onChange })
  useEffect(() => {
    live.current = { value, onChange }
  }, [value, onChange])

  // Non-passive, so the wheel turns the volume instead of scrolling the page.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const wheel = (ev: WheelEvent) => {
      ev.preventDefault()
      const l = live.current
      const notches = Math.max(-5, Math.min(5, -ev.deltaY / 50 || -Math.sign(ev.deltaY)))
      const step = ev.shiftKey ? 0.0075 : 0.045
      l.onChange(Math.min(1.5, Math.max(0, Math.round((l.value + notches * step) * 1000) / 1000)))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const fromX = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect()
    return Math.min(1.5, Math.max(0, Math.round(((clientX - r.left) / r.width) * 1.5 * 1000) / 1000))
  }

  return (
    <div
      ref={ref}
      className="gig-pad-vol"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={1.5}
      aria-valuenow={value}
      aria-valuetext={dbText(value)}
      title={`${label}: ${dbText(value)} (drag or scroll; double-click for 0 dB)`}
      onPointerDown={(ev) => {
        ev.stopPropagation()
        ;(ev.target as HTMLElement).setPointerCapture?.(ev.pointerId)
        onChange(fromX(ev.clientX))
      }}
      onPointerMove={(ev) => {
        if (ev.buttons & 1) onChange(fromX(ev.clientX))
      }}
      onDoubleClick={() => onChange(1)}
      onKeyDown={(ev) => {
        // The pad keys (1–8, Z…) and the arrows stay with the slider while it has the focus.
        ev.stopPropagation()
        const d = ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -1 : 0
        if (d) {
          ev.preventDefault()
          onChange(Math.min(1.5, Math.max(0, Math.round((value + d * (ev.shiftKey ? 0.0075 : 0.045)) * 1000) / 1000)))
        }
      }}
    >
      <div className="gig-pad-vol-track">
        <div className="gig-pad-vol-fill" style={{ width: `${(value / 1.5) * 100}%` }} />
        <div className="gig-pad-vol-unity" style={{ left: `${100 / 1.5}%` }} />
      </div>
      <span className="gig-pad-vol-val">{dbText(value)}</span>
    </div>
  )
}
