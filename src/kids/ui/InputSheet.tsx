// "What do you play today?": guitar on a cable, guitar in front of the microphone, or the screen.
import { useState } from 'react'
import type { KidInput } from '../input'
import { chooseKidInput } from '../input'

const CHOICES: { id: KidInput; icon: string; title: string; text: string }[] = [
  { id: 'mic', icon: '🎙', title: 'Guitar, no cable', text: 'The computer listens with its microphone.' },
  { id: 'cable', icon: '🔌', title: 'Guitar with a cable', text: 'Plugged into the red box.' },
  { id: 'screen', icon: '👆', title: 'No guitar', text: 'Play by tapping the screen.' },
]
const ERRORS: Record<string, string> = {
  'no-interface': "I can't find the box for the cable. Ask a grown-up to plug it in.",
  'no-mic': "I can't find a microphone. Ask a grown-up to help.",
}

export function InputSheet({ value, onPick }: { value: KidInput | null; onPick: (x: KidInput) => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const pick = async (x: KidInput) => {
    setBusy(true)
    setErr(null)
    try {
      await chooseKidInput(x)
      onPick(x)
    } catch (e) {
      setErr(ERRORS[e instanceof Error ? e.message : ''] ?? "I can't hear the guitar. The browser has to be allowed to use the microphone. Ask a grown-up.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="kd-card">
      <h2>What do you play today?</h2>
      <div className="kd-inputs">
        {CHOICES.map((c) => (
          <button key={c.id} className={`kd-input${value === c.id ? ' on' : ''}`} disabled={busy} onClick={() => void pick(c.id)}>
            <span className="kd-input-icon" aria-hidden>
              {c.icon}
            </span>
            <b>{c.title}</b>
            <span>{c.text}</span>
          </button>
        ))}
      </div>
      {err && (
        <p className="kd-err" role="alert">
          {err}
        </p>
      )}
    </section>
  )
}
