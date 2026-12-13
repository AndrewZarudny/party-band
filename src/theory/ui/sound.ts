// Plays notes for the Theory lessons with the same plucked voice as the ear game.
import { engine } from '../../audio/engine'
import { LeadVoice } from '../../lessons/synth'

let voice: LeadVoice | null = null
const GAP = 0.55 // seconds between notes of a melody
const RING = 1.4 // how long a chord's notes ring

/** One after another, or together as a chord (lightly strummed, low to high). */
export async function playNotes(midis: number[], together = false): Promise<void> {
  const ctx = await engine.ensureContext()
  voice ??= new LeadVoice(ctx)
  voice.stopAll()
  const t0 = ctx.currentTime + 0.05
  midis.forEach((m, i) => {
    if (together) voice?.note(t0 + i * 0.03, m, RING, 0.8)
    else voice?.note(t0 + i * GAP, m, GAP * 0.95)
  })
}

export function stopNotes(): void {
  voice?.stopAll()
}
