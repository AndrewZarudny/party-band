// Ambient effects after the amp: tremolo, a stereo ping-pong delay with long trails, a hall reverb with a decay
// control (up to 20 s), shimmer (the reverb fed back an octave up) and freeze (holds what's ringing as a pad).
// Everything ends in the engine's wet bus, so the Gig tab's loops and set recording get exactly what you hear.
import type { Tone } from './tone'

export const REVERB_SEC = { min: 1, max: 20, def: 2.4 }
export const DELAY_FB_DEF = 3.7 // the old fixed feedback (0.35)
export const TREM_RATE_DEF = 4

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Delay feedback knob (0–10) to the gain of one repeat: 10 is near-endless, never runaway. */
export const delayFeedback = (knob: number) => clamp(knob, 0, 10) * 0.093

/**
 * A stereo hall impulse: decorrelated noise for each side, dropping 60 dB over `sec`, darker as it decays
 * (high frequencies die first, like a real room), with a short fade-in so it starts smoothly.
 */
export function hallImpulse(ctx: BaseAudioContext, sec: number, seed = 1): AudioBuffer {
  // Made fresh each time a long hall costs ~100 ms of the main thread; a set flips between the same few tones,
  // so the last few halls are kept (up to ~30 MB for four 20 s halls).
  const key = `${Math.round(sec * 20) / 20}:${seed}:${ctx.sampleRate}`
  let cache = irCache.get(ctx)
  if (!cache) irCache.set(ctx, (cache = new Map()))
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const made = makeHall(ctx, sec, seed)
  cache.set(key, made)
  while (cache.size > IR_KEEP) cache.delete(cache.keys().next().value as string)
  return made
}

const IR_KEEP = 4
const irCache = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>()

function makeHall(ctx: BaseAudioContext, sec: number, seed: number): AudioBuffer {
  const rate = ctx.sampleRate
  const len = Math.max(1, Math.round(clamp(sec, 0.2, 30) * rate))
  const b = ctx.createBuffer(2, len, rate)
  let s = seed >>> 0 || 1
  const rnd = () => {
    // xorshift: the same impulse for the same settings, so a tone sounds the same every time
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) / 0xffffffff) * 2 - 1
  }
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < len; i++) {
      const t = i / rate
      // One-pole lowpass whose cutoff falls with time: about 12 kHz at the start, ~1.5 kHz by the end.
      const a = 0.08 + 0.75 * Math.exp((-3 * t) / sec)
      lp += a * (rnd() - lp)
      d[i] = lp * Math.pow(10, (-3 * t) / sec) * Math.min(1, t / 0.008)
    }
  }
  return b
}

// ---- Worklets: octave-up shifter (for shimmer) and freeze ------------------------------------------------

export const PROCESSORS = `
// Octave up: two crossfading taps read the delay line at double speed (a delay-line pitch shifter). In a
// reverb the grain of the jumps is smeared away.
class OctaveUp extends AudioWorkletProcessor {
  constructor() {
    super()
    this.size = 8192
    this.w = Math.round(sampleRate * 0.06)
    this.bufs = [new Float32Array(this.size), new Float32Array(this.size)]
    this.write = 0
    this.d = [0, this.w / 2]
  }
  process(inputs, outputs) {
    const inp = inputs[0] || []
    const out = outputs[0]
    const n = out[0].length
    const { size, w } = this
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 2; c++) this.bufs[c][this.write] = (inp[c] || inp[0] || [])[i] || 0
      let l = 0, r = 0
      for (let t = 0; t < 2; t++) {
        // The delay shrinks one sample per sample, so the tap reads at double speed.
        this.d[t] -= 1
        if (this.d[t] < 0) this.d[t] += w
        const g = Math.sin((Math.PI * this.d[t]) / w)
        const gg = g * g
        const rd = (this.write - this.d[t] - 2 + size) % size
        const i0 = Math.floor(rd), f = rd - i0, i1 = (i0 + 1) % size
        l += (this.bufs[0][i0] * (1 - f) + this.bufs[0][i1] * f) * gg
        r += (this.bufs[1][i0] * (1 - f) + this.bufs[1][i1] * f) * gg
      }
      out[0][i] = l
      if (out[1]) out[1][i] = r
      this.write = (this.write + 1) % size
    }
    return true
  }
}
registerProcessor('fretwise-octave-up', OctaveUp)

// Freeze: keeps the last 2 seconds; when frozen, plays them back as overlapping soft grains from random
// places, so the sound holds as an even pad for as long as you like. Unfrozen, it fades out and listens again.
class Freeze extends AudioWorkletProcessor {
  constructor() {
    super()
    this.len = Math.round(sampleRate * 2)
    this.bufs = [new Float32Array(this.len), new Float32Array(this.len)]
    this.write = 0
    this.frozen = false
    this.level = 0
    this.fade = 1 / (sampleRate * 0.35)
    this.voices = Array.from({ length: 5 }, (_, k) => ({ pos: 0, n: 0, at: -Math.round((k * sampleRate * 0.4) / 5) }))
    this.seed = 12345
    this.port.onmessage = (e) => {
      this.frozen = !!e.data.frozen
    }
  }
  rand() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  start(v) {
    v.n = Math.round(sampleRate * (0.28 + this.rand() * 0.24))
    // Grains come from the older part of the memory (the newest moment may still be the attack).
    v.pos = (this.write + Math.floor(this.rand() * (this.len - v.n - sampleRate * 0.1))) % this.len
    v.at = 0
  }
  process(inputs, outputs) {
    const inp = inputs[0] || []
    const out = outputs[0]
    const n = out[0].length
    const { len, bufs, voices } = this
    for (let i = 0; i < n; i++) {
      // Listening: write, unless frozen or still fading out.
      if (!this.frozen && this.level <= 0) {
        for (let c = 0; c < 2; c++) bufs[c][this.write] = (inp[c] || inp[0] || [])[i] || 0
        this.write = (this.write + 1) % len
      }
      this.level = this.frozen ? Math.min(1, this.level + this.fade) : Math.max(0, this.level - this.fade)
      let l = 0, r = 0
      if (this.level > 0) {
        for (const v of voices) {
          if (v.at < 0) { v.at++; continue }
          if (v.at >= v.n || v.n === 0) this.start(v)
          const g = Math.sin((Math.PI * v.at) / v.n)
          const k = (v.pos + v.at) % len
          l += bufs[0][k] * g * g
          r += bufs[1][k] * g * g
          v.at++
        }
      }
      // Five grains at an average window of 0.5 sum to about 2.5.
      const s = (this.level * this.level) / 2.5
      out[0][i] = l * s
      if (out[1]) out[1][i] = r * s
    }
    return true
  }
}
registerProcessor('fretwise-freeze', Freeze)
`

const loaded = new WeakMap<BaseAudioContext, Promise<void>>()

async function loadProcessors(ctx: AudioContext) {
  if (!loaded.has(ctx)) {
    const url = URL.createObjectURL(new Blob([PROCESSORS], { type: 'application/javascript' }))
    loaded.set(ctx, ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url)))
  }
  await loaded.get(ctx)
}

const stereo = { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' as const }

/** The ambient section, from `input` (after the amp and cab) into `wet`. */
export class AmbientFx {
  private ctx: AudioContext
  private trem: GainNode
  private tremDepth: GainNode
  private tremLfo: OscillatorNode
  private dL: DelayNode
  private dR: DelayNode
  private fbL: GainNode
  private fbR: GainNode
  private delayWet: GainNode
  private dIn: GainNode
  private verbIn: GainNode
  /** Two halls: a new decay loads into the idle one and the old one's tail rings out (spillover). */
  private verbs: ConvolverNode[] = []
  private sends: GainNode[] = []
  private active = 0
  private idleTimer: number | null = null
  private verbWet: GainNode
  private shimSend: GainNode
  private shimFb: GainNode
  private shimWet: GainNode
  private shimVerb: ConvolverNode
  private shimIn: GainNode
  private shimOut: GainNode
  private freezeIn: GainNode
  private freezeWet: GainNode
  private freezeNode: AudioWorkletNode | null = null
  private shifter: AudioWorkletNode | null = null
  private verbSec = 0
  private shimOn = false
  private irTimer: number | null = null
  frozen = false

  constructor(ctx: AudioContext, input: AudioNode, wet: AudioNode) {
    this.ctx = ctx
    const gain = (v = 1) => {
      const g = ctx.createGain()
      g.gain.value = v
      return g
    }
    // Lowpass/highpass Q is in dB in Web Audio: −3 dB is flat (no bump), so loops through them never gain.
    const filter = (type: BiquadFilterType, f: number, q = -3.01) => {
      const b = ctx.createBiquadFilter()
      b.type = type
      b.frequency.value = f
      b.Q.value = q
      return b
    }

    // Tremolo: a slow sine on the level, first, so the delay and reverb carry the pulse smoothly.
    this.trem = gain(1)
    this.tremDepth = gain(0)
    this.tremLfo = ctx.createOscillator()
    this.tremLfo.frequency.value = TREM_RATE_DEF
    this.tremLfo.connect(this.tremDepth).connect(this.trem.gain)
    this.tremLfo.start()
    input.connect(this.trem)
    this.trem.connect(wet) // dry

    // Ping-pong delay: the first echo on the left, the next on the right, and so on. Each repeat a little darker
    // and thinner (like tape), with a slow wobble on the time.
    this.dL = ctx.createDelay(2.5)
    this.dR = ctx.createDelay(2.5)
    this.fbL = gain(0.35)
    this.fbR = gain(0.35)
    const merge = ctx.createChannelMerger(2)
    // The mix knob sets what goes in, not what comes out: turning the delay down (or a tone without it) lets the
    // echoes already there die away instead of cutting them.
    this.delayWet = gain(1)
    this.dIn = gain(0)
    const dIn = this.dIn
    this.trem.connect(dIn).connect(this.dL)
    this.dL.connect(filter('lowpass', 3400)).connect(filter('highpass', 90)).connect(this.fbL).connect(this.dR)
    this.dR.connect(filter('lowpass', 3400)).connect(filter('highpass', 90)).connect(this.fbR).connect(this.dL)
    this.dL.connect(merge, 0, 0)
    this.dR.connect(merge, 0, 1)
    merge.connect(this.delayWet).connect(wet)
    const wob = ctx.createOscillator()
    wob.frequency.value = 0.31
    const wobDepth = gain(0.0012)
    wob.connect(wobDepth)
    wobDepth.connect(this.dL.delayTime)
    wobDepth.connect(this.dR.delayTime)
    wob.start()

    // Hall reverb (stereo), fed from the dry sound and a little of the echoes.
    // Like the delay, the reverb's mix is on its input, so tails always ring out.
    const verbIn = gain(0)
    this.verbIn = verbIn
    this.verbWet = gain(0.9)
    this.trem.connect(verbIn)
    merge.connect(gain(0.3)).connect(verbIn)
    for (let i = 0; i < 2; i++) {
      const c = ctx.createConvolver()
      const send = gain(i === 0 ? 1 : 0)
      verbIn.connect(send).connect(c).connect(this.verbWet)
      this.verbs.push(c)
      this.sends.push(send)
    }
    this.verbWet.connect(wet)

    // Shimmer: the sound an octave up into a second hall, and that hall's output fed back into the shifter, so
    // each pass climbs another octave and fades (the loop's gain stays well under 1, so it never runs away).
    this.shimSend = gain(0)
    this.shimIn = gain(1)
    this.shimOut = gain(1)
    this.shimFb = gain(0)
    this.shimWet = gain(0)
    this.shimVerb = ctx.createConvolver()
    const loopDelay = ctx.createDelay(0.1)
    loopDelay.delayTime.value = 0.03
    this.trem.connect(this.shimSend).connect(this.shimIn)
    this.shimOut.connect(this.shimWet).connect(wet)
    this.shimOut.connect(filter('highpass', 250)).connect(filter('lowpass', 7000)).connect(this.shimFb).connect(loopDelay).connect(this.shimIn)

    // Freeze: listens to the dry sound and everything ringing.
    this.freezeIn = gain(1)
    this.freezeWet = gain(0.8)
    this.trem.connect(this.freezeIn)
    this.verbWet.connect(this.freezeIn)
    this.delayWet.connect(this.freezeIn)
    this.shimWet.connect(this.freezeIn)
    this.freezeWet.connect(wet)

    void loadProcessors(ctx)
      .then(() => {
        this.shifter = new AudioWorkletNode(ctx, 'fretwise-octave-up', stereo)
        this.shimIn.connect(this.shifter).connect(this.shimVerb).connect(this.shimOut)
        this.freezeNode = new AudioWorkletNode(ctx, 'fretwise-freeze', stereo)
        this.freezeIn.connect(this.freezeNode).connect(this.freezeWet)
        if (this.frozen) this.freezeNode.port.postMessage({ frozen: true })
      })
      .catch((err) => console.warn('Ambient effects unavailable', err))
  }

  /** Applies the tone's ambient knobs (blocks switched off already count as 0). */
  set(t: Tone) {
    const now = this.ctx.currentTime
    const set = (p: AudioParam, v: number, tc = 0.03) => p.setTargetAtTime(v, now, tc)
    // Tremolo: depth 0–10 swings the level by up to ±45 %.
    const depth = (clamp(t.trem ?? 0, 0, 10) / 10) * 0.45
    set(this.trem.gain, 1 - depth)
    set(this.tremDepth.gain, depth)
    set(this.tremLfo.frequency, clamp(t.tremRate ?? TREM_RATE_DEF, 0.5, 12))
    // Delay
    const sec = clamp(t.delayMs, 20, 2000) / 1000
    set(this.dL.delayTime, sec, 0.08)
    set(this.dR.delayTime, sec, 0.08)
    const fb = delayFeedback(t.delayFb ?? DELAY_FB_DEF)
    set(this.fbL.gain, fb)
    set(this.fbR.gain, fb)
    set(this.dIn.gain, (t.delay / 10) * 0.55)
    // Reverb
    set(this.verbIn.gain, t.reverb / 10)
    this.setDecay(clamp(t.reverbSec ?? REVERB_SEC.def, REVERB_SEC.min, REVERB_SEC.max))
    // Shimmer: send and feedback rise together.
    const sh = clamp(t.shimmer ?? 0, 0, 10) / 10
    set(this.shimSend.gain, sh > 0 ? 0.8 : 0)
    set(this.shimFb.gain, sh > 0 ? 0.25 + sh * 0.35 : 0, 0.1)
    set(this.shimWet.gain, sh * 0.7)
    if ((sh > 0) !== this.shimOn) {
      this.shimOn = sh > 0
      // The shimmer's hall only runs while it's in use.
      this.shimVerb.buffer = this.shimOn ? hallImpulse(this.ctx, Math.max(4, this.verbSec), 7) : null
    }
    set(this.freezeWet.gain, (clamp(t.freezeLevel ?? 8, 0, 10) / 10) * 1.0)
  }

  /** A new reverb length, made a moment after the knob stops moving. */
  private setDecay(sec: number) {
    if (Math.abs(sec - this.verbSec) < 0.05) return
    const first = this.verbSec === 0
    const prevSec = this.verbSec
    this.verbSec = sec
    if (this.irTimer !== null) window.clearTimeout(this.irTimer)
    const make = () => {
      this.irTimer = null
      const ir = hallImpulse(this.ctx, sec, 3)
      if (first) {
        this.verbs[this.active].buffer = ir
        return
      }
      // The new hall takes the input; the old one stops being fed and its tail dies away on its own, like a
      // reverb pedal with spillover. Nothing is cut, so a tone change mid-song never chops the tail or clicks.
      const old = this.active
      const nu = 1 - old
      const now = this.ctx.currentTime
      this.verbs[nu].buffer = ir
      this.sends[nu].gain.cancelScheduledValues(now)
      this.sends[nu].gain.setTargetAtTime(1, now, 0.02)
      this.sends[old].gain.cancelScheduledValues(now)
      this.sends[old].gain.setTargetAtTime(0, now, 0.02)
      this.active = nu
      // Once the old tail is gone, free its hall (a long hall costs CPU even when silent).
      const oldSec = prevSec
      if (this.idleTimer !== null) window.clearTimeout(this.idleTimer)
      this.idleTimer = window.setTimeout(() => {
        this.idleTimer = null
        if (this.active !== old) this.verbs[old].buffer = null
      }, (oldSec + 1) * 1000)
      if (this.shimOn) this.shimVerb.buffer = hallImpulse(this.ctx, Math.max(4, sec), 7)
    }
    if (first) make()
    else this.irTimer = window.setTimeout(make, 160)
  }

  /** Holds what's ringing now as an endless pad (true), or lets it fade (false). */
  setFreeze(on: boolean) {
    this.frozen = on
    this.freezeNode?.port.postMessage({ frozen: on })
  }
}
