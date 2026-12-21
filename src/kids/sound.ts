// Kids mode sounds: the plucked voice of the lessons, a soft tick, and reading aloud. On a microphone the app must not
// mistake its own sounds for the player, so everything here says how long it will be heard (see `deaf`).
import { engine } from '../audio/engine'
import { LeadVoice } from '../lessons/synth'
import { onMicInput } from '../lessons/source'
import type { KidNote } from './lessons'
import { midiOf } from './judge'

let voice: LeadVoice | null = null
let voiceCtx: AudioContext | null = null
let soundUntil = 0 // performance.now() when the last sound has died away
const TAIL_MS = 450

async function lead(): Promise<{ v: LeadVoice; ctx: AudioContext }> {
  const ctx = await engine.ensureContext()
  if (!voice || voiceCtx !== ctx) {
    voice = new LeadVoice(ctx)
    voiceCtx = ctx
  }
  return { v: voice, ctx }
}

/** Sound of ours in the room for the next `sec` seconds. */
function heardFor(sec: number) {
  soundUntil = Math.max(soundUntil, performance.now() + sec * 1000 + TAIL_MS)
}

/** True while a microphone would hear the app itself: what comes in then isn't the player. */
export function deaf(): boolean {
  if (!engine.running || !onMicInput()) return false
  return performance.now() < soundUntil || (typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking)
}

/** Plays a tune in its own rhythm. Returns the length in ms. */
export async function playTune(notes: KidNote[], bpm = 100): Promise<number> {
  const { v, ctx } = await lead()
  v.stopAll()
  let t = 0.08
  for (const n of notes) {
    const d = ((n.b ?? 1) * 60) / bpm
    v.note(ctx.currentTime + t, midiOf(n), d * 0.95, 0.9)
    t += d
  }
  heardFor(t)
  return t * 1000
}

/** Notes together (a strum) or one after another. */
export async function playMidis(midis: number[], gap = 0.7): Promise<number> {
  const { v, ctx } = await lead()
  v.stopAll()
  const t0 = ctx.currentTime + 0.05
  midis.forEach((m, i) => v.note(t0 + i * gap, m, Math.max(gap * 0.95, 0.9), 0.85))
  const sec = 0.05 + midis.length * gap + (gap < 0.1 ? 1.2 : 0.2)
  heardFor(sec)
  return sec * 1000
}

/** A happy run up for a finished lesson. */
export const cheer = () => playMidis([67, 71, 74, 79, 83], 0.11)

export function hush(): void {
  voice?.stopAll()
  soundUntil = Math.min(soundUntil, performance.now() + TAIL_MS)
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
}

/** Soft ticks at the given audio times. Returns a stop. (Not the metronome: its level is the grown-up's.) */
export function ticks(ctx: AudioContext, times: number[], accents: number): () => void {
  const out = engine.mainOut ?? ctx.destination
  const oscs = times.map((t, i) => {
    const o = ctx.createOscillator()
    o.type = 'triangle'
    o.frequency.value = i % accents === 0 ? 1200 : 900
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07)
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + 0.09)
    return o
  })
  return () => oscs.forEach((o) => o.stop())
}

export const canSpeak = () => typeof speechSynthesis !== 'undefined'

/** Reads the words aloud, a little slower than usual. */
export function readAloud(text: string): void {
  if (!canSpeak()) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = 0.9
  u.pitch = 1.15
  speechSynthesis.speak(u)
}
