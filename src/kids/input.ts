// Kids mode's own choice of input: the guitar cable, the computer's microphone (an acoustic guitar), or the screen.
// Kept apart from the grown-up's choice, which comes back when Kids mode closes.
import { engine } from '../audio/engine'
import { connectSource, onMicInput } from '../lessons/source'
import { loadPrefs } from '../lessons/prefs'

export type KidInput = 'cable' | 'mic' | 'screen'
const KEY = 'kids-input' // this browser only
const MUTE = 'kids-mic'

let openNow = false // Kids mode is on screen

export function loadKidInput(): KidInput | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'cable' || v === 'mic' || v === 'screen' ? v : null
  } catch {
    return null
  }
}

/** Opens the input and remembers it. Throws (as connectSource does) when there is nothing to connect to. */
export async function chooseKidInput(x: KidInput): Promise<void> {
  if (x === 'mic') {
    // The amp must be off before a microphone opens, or the speakers feed back.
    engine.muteFor(MUTE, true)
    if (!(engine.running && onMicInput())) await connectSource('mic', loadPrefs().micId)
  } else if (x === 'cable') {
    if (!engine.running || onMicInput()) await connectSource('cable', null)
    engine.muteFor(MUTE, false)
  }
  try {
    localStorage.setItem(KEY, x)
  } catch {
    /* storage unavailable */
  }
}

/** Kids mode opened: back to the input used last time. Returns what to run when it closes. */
export function enterKids(): () => void {
  openNow = true
  const saved = loadKidInput()
  if (saved === 'mic') void chooseKidInput('mic').catch(() => {})
  return () => {
    openNow = false
    // Opened again at once (React mounts twice in development): nothing to undo.
    window.setTimeout(() => {
      if (openNow) return
      const off = () => {
        if (!openNow) engine.muteFor(MUTE, false)
      }
      if (loadKidInput() !== 'mic' || !engine.running || !onMicInput() || loadPrefs().input === 'mic') off()
      // No interface to go back to: stay on the microphone with the amp off rather than feed back.
      else connectSource('cable', null).then(off, () => {})
    }, 0)
  }
}
