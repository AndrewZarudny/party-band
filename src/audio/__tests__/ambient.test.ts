import { describe, expect, it } from 'vitest'
import { PROCESSORS, delayFeedback, hallImpulse } from '../ambient'
import { liveTone, withBlock, presetByName } from '../tone'

// A tiny stand-in for an AudioContext's buffers.
const ctx = {
  sampleRate: 48000,
  createBuffer: (ch: number, len: number, rate: number) => {
    const data = Array.from({ length: ch }, () => new Float32Array(len))
    return { sampleRate: rate, length: len, numberOfChannels: ch, getChannelData: (c: number) => data[c] }
  },
} as unknown as BaseAudioContext

const rms = (d: Float32Array, a: number, b: number) => {
  let s = 0
  for (let i = a; i < b; i++) s += d[i] * d[i]
  return Math.sqrt(s / (b - a))
}
const db = (x: number) => 20 * Math.log10(x)

describe('hall reverb', () => {
  it('lasts the decay asked for: about 60 dB down at the end', () => {
    for (const sec of [2.4, 12]) {
      const b = hallImpulse(ctx, sec)
      const d = b.getChannelData(0)
      const n = d.length
      const early = rms(d, Math.round(0.02 * 48000), Math.round(0.12 * 48000))
      const late = rms(d, n - 4800, n)
      expect(db(early / late)).toBeGreaterThan(45)
      expect(n / 48000).toBeCloseTo(sec, 1)
    }
  })

  it('is stereo: the two sides differ', () => {
    const b = hallImpulse(ctx, 3)
    const l = b.getChannelData(0)
    const r = b.getChannelData(1)
    let same = 0
    for (let i = 1000; i < 2000; i++) if (l[i] === r[i]) same++
    expect(same).toBeLessThan(10)
  })
})

describe('delay repeats', () => {
  it('never runs away', () => {
    expect(delayFeedback(10)).toBeLessThan(1)
    expect(delayFeedback(0)).toBe(0)
    expect(delayFeedback(3.7)).toBeCloseTo(0.344, 2)
  })
})

describe('tone blocks', () => {
  it('tremolo and shimmer switched off play as 0', () => {
    const t = { ...presetByName('Clean'), trem: 5, shimmer: 5 }
    expect(liveTone(withBlock(withBlock(t, 'trem', false), 'shimmer', false))).toMatchObject({ trem: 0, shimmer: 0 })
    expect(presetByName('Shimmer pad').shimmer).toBeGreaterThan(0)
  })
})

// Runs the worklet code with a stand-in for the audio thread.
function processors() {
  const reg: Record<string, new () => { process: (i: Float32Array[][], o: Float32Array[][]) => boolean; port: { onmessage?: (e: { data: unknown }) => void } }> = {}
  class Base {
    port: { onmessage?: (e: { data: unknown }) => void } = {}
  }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', PROCESSORS)(Base, (n: string, c: (typeof reg)[string]) => (reg[n] = c), 48000)
  return reg
}

function run(p: { process: (i: Float32Array[][], o: Float32Array[][]) => boolean }, input: (i: number) => number, frames: number) {
  const out = new Float32Array(frames)
  for (let at = 0; at < frames; at += 128) {
    const x = Float32Array.from({ length: 128 }, (_, i) => input(at + i))
    const o = [new Float32Array(128), new Float32Array(128)]
    p.process([[x, x]], [o])
    out.set(o[0].subarray(0, Math.min(128, frames - at)), at)
  }
  return out
}

/** Strength of one frequency in a stretch of signal. */
function tone(d: Float32Array, f: number, a: number, b: number) {
  let re = 0
  let im = 0
  for (let i = a; i < b; i++) {
    re += d[i] * Math.cos((2 * Math.PI * f * i) / 48000)
    im += d[i] * Math.sin((2 * Math.PI * f * i) / 48000)
  }
  return Math.hypot(re, im) / (b - a)
}

describe('shimmer shifter', () => {
  it('moves a note up an octave', () => {
    const P = processors()['fretwise-octave-up']
    const out = run(new P(), (i) => Math.sin((2 * Math.PI * 220 * i) / 48000) * 0.5, 48000)
    // The window's restarts put the octave in a narrow band around 440 Hz (the "digital shimmer" grain).
    const band = (lo: number, hi: number) => {
      let e = 0
      for (let f = lo; f <= hi; f += 1) e += tone(out, f, 12000, 48000) ** 2
      return e
    }
    expect(band(400, 480)).toBeGreaterThan(band(180, 260) * 10)
  })
})

describe('freeze', () => {
  it('keeps sounding after the guitar stops, and fades when let go', () => {
    const P = processors()['fretwise-freeze']
    const f = new P()
    // 1.5 s of a note, then freeze and silence.
    run(f, (i) => Math.sin((2 * Math.PI * 330 * i) / 48000) * 0.5, 72000)
    f.port.onmessage!({ data: { frozen: true } })
    const held = run(f, () => 0, 48000 * 4)
    const level = rms(held, 48000 * 3, 48000 * 4)
    expect(level).toBeGreaterThan(0.1)
    expect(tone(held, 330, 48000 * 3, 48000 * 4)).toBeGreaterThan(0.05)
    f.port.onmessage!({ data: { frozen: false } })
    const after = run(f, () => 0, 48000)
    expect(rms(after, 24000, 48000)).toBeLessThan(1e-4)
  })
})

describe('hall cache', () => {
  it('gives back the same hall for the same decay, and keeps only the last four', () => {
    const c = { ...ctx, createBuffer: (ctx as unknown as { createBuffer: (...a: number[]) => AudioBuffer }).createBuffer } as unknown as BaseAudioContext
    const a = hallImpulse(c, 5, 3)
    expect(hallImpulse(c, 5, 3)).toBe(a)
    for (const s of [6, 7, 8, 9]) hallImpulse(c, s, 3)
    expect(hallImpulse(c, 5, 3)).not.toBe(a)
  })
})
