// A vertical mixer fader: drag the cap, scroll the mouse wheel over it (Shift for fine steps), arrow keys,
// double-click for its default. Optionally a level meter beside it.
import { useEffect, useRef } from 'react'

export interface FaderProps {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  def?: number
  color?: string
  height?: number
  /** Live level 0–1 for the meter beside the fader; leave out for no meter. */
  level?: number
  /** How the value reads: gain (dB, the default) or plain numbers with a unit. */
  format?: (v: number) => string
}

const dbText = (v: number) => (v <= 0.0005 ? '−∞' : `${(20 * Math.log10(v)).toFixed(1).replace('-', '−')} dB`)

export function Fader({ label, value, onChange, min = 0, max = 1.5, def = 1, color, height = 140, level, format = dbText }: FaderProps) {
  const ref = useRef<HTMLDivElement>(null)
  const live = useRef({ value, onChange, min, max })
  useEffect(() => {
    live.current = { value, onChange, min, max }
  })
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  const frac = (value - min) / (max - min)

  // The wheel needs a non-passive listener to keep the page from scrolling.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const wheel = (ev: WheelEvent) => {
      ev.preventDefault()
      const l = live.current
      const step = ((l.max - l.min) / 100) * (ev.shiftKey ? 0.5 : 3)
      const notches = Math.max(-5, Math.min(5, -ev.deltaY / 50 || -Math.sign(ev.deltaY)))
      l.onChange(Math.min(l.max, Math.max(l.min, Math.round((l.value + notches * step) * 1000) / 1000)))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const fromY = (clientY: number) => {
    const r = ref.current!.getBoundingClientRect()
    const f = 1 - (clientY - r.top - 8) / (r.height - 16)
    onChange(clamp(Math.round((min + f * (max - min)) * 1000) / 1000))
  }

  return (
    <div className="fader" style={{ ['--fc' as string]: color ?? 'var(--accent)' }}>
      <div
        ref={ref}
        className="fader-slot"
        style={{ height }}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={format(value)}
        title={`${label}: drag, or scroll over it (Shift for fine). Double-click resets.`}
        onPointerDown={(ev) => {
          ev.stopPropagation()
          ev.currentTarget.setPointerCapture(ev.pointerId)
          fromY(ev.clientY)
        }}
        onPointerMove={(ev) => {
          if (ev.currentTarget.hasPointerCapture(ev.pointerId)) fromY(ev.clientY)
        }}
        onClick={(ev) => ev.stopPropagation()}
        onDoubleClick={() => onChange(def)}
        onKeyDown={(ev) => {
          const step = (max - min) / (ev.shiftKey ? 400 : 50)
          if (ev.key === 'ArrowUp' || ev.key === 'ArrowRight') onChange(clamp(value + step))
          else if (ev.key === 'ArrowDown' || ev.key === 'ArrowLeft') onChange(clamp(value - step))
          else return
          ev.preventDefault()
          ev.stopPropagation()
        }}
      >
        <div className="fader-groove">
          <div className="fader-fill" style={{ height: `${frac * 100}%` }} />
        </div>
        {def > min && def < max && <div className="fader-unity" style={{ bottom: `calc(8px + ${((def - min) / (max - min)) * 100}% - ${((def - min) / (max - min)) * 16}px)` }} />}
        <div className="fader-cap" style={{ bottom: `calc(${frac * 100}% - ${frac * 16}px)` }} />
        {level !== undefined && (
          <div className="fader-meter">
            <div style={{ height: `${Math.min(1, Math.sqrt(level)) * 100}%` }} className={level > 0.9 ? 'hot' : ''} />
          </div>
        )}
      </div>
      <div className="fader-val">{format(value)}</div>
      <div className="fader-label">{label}</div>
    </div>
  )
}
