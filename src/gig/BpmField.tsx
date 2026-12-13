// The looper's tempo: type any BPM (kept as typed until Enter or leaving the box, so "120" can be typed
// digit by digit), or pick a common one from the list.
import { useState } from 'react'
import { COMMON_BPM, MAX_BPM, MIN_BPM, parseBpm } from './bpm'

export function BpmField({ value, disabled, onChange }: { value: number; disabled?: boolean; onChange: (bpm: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const v = parseBpm(draft)
    if (v !== null && v !== value) onChange(v)
    setDraft(null)
  }
  const step = (d: number) => onChange(Math.max(MIN_BPM, Math.min(MAX_BPM, value + d)))
  return (
    <span className="gig-bpm">
      <input
        type="text"
        inputMode="numeric"
        aria-label="Tempo in BPM"
        title="Type any tempo (40–240) and press Enter, or pick one from the list"
        value={draft ?? String(value)}
        disabled={disabled}
        onFocus={(ev) => ev.target.select()}
        onChange={(ev) => setDraft(ev.target.value.replace(/[^\d.,]/g, '').slice(0, 5))}
        onBlur={commit}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter') {
            commit()
            ev.currentTarget.blur()
          } else if (ev.key === 'Escape') {
            setDraft(null)
            ev.currentTarget.blur()
          } else if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
            ev.preventDefault()
            setDraft(null)
            step((ev.key === 'ArrowUp' ? 1 : -1) * (ev.shiftKey ? 10 : 1))
          }
        }}
      />
      <select
        aria-label="Common tempos"
        title="Common tempos"
        disabled={disabled}
        value=""
        onChange={(ev) => {
          const v = Number(ev.target.value)
          if (v) onChange(v)
          ev.target.blur()
        }}
      >
        <option value="" disabled>
          ▾
        </option>
        {COMMON_BPM.map((b) => (
          <option key={b} value={b}>
            {b} BPM{b === value ? ' ✓' : ''}
          </option>
        ))}
      </select>
    </span>
  )
}
