// A chord preview: one down strum of the shape, low string to high, with the lessons' plucked-string voice.
// Goes to the speakers only, never into the input or the looper.
import { engine } from './engine'
import { LeadVoice } from '../lessons/synth'

let voice: LeadVoice | null = null
let voiceCtx: AudioContext | null = null
const SPREAD = 0.022 // seconds between strings: a relaxed pick stroke
const RING = 1.5

/** Strums the notes (MIDI, low string first). `up` strums high to low. */
export async function strum(midis: number[], up = false): Promise<void> {
  if (!midis.length) return
  const ctx = await engine.ensureContext()
  if (!voice || voiceCtx !== ctx) {
    voice = new LeadVoice(ctx)
    voiceCtx = ctx
  }
  voice.stopAll()
  const t0 = ctx.currentTime + 0.03
  const order = up ? [...midis].reverse() : midis
  // The first strings hit a little harder, as a real stroke does; the top strings are a touch softer.
  order.forEach((m, i) => voice?.note(t0 + i * SPREAD, m, RING, 0.85 - i * 0.04))
}

export function stopStrum(): void {
  voice?.stopAll()
}
