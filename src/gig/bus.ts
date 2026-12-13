// The Gig tab's audio wiring. Loops and pads go to one mix bus (with its own level) and out to the speakers;
// the guitar keeps its own path through the amp (engine.ts). A "tap" worklet copies any signal to the page in
// blocks, for recording a pad from the guitar and for recording the whole set.
import { engine } from '../audio/engine'
import { NEUTRAL, loadPolish, type Polish } from './automix'

const TAP = `
class Tap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = false;
    this.block = 4096;
    this.fill = 0;
    this.buf = [new Float32Array(this.block), new Float32Array(this.block)];
    this.port.onmessage = (e) => {
      if (e.data.on && !this.on) this.fill = 0;
      if (!e.data.on && this.on) this.flush();
      this.on = !!e.data.on;
    };
  }
  flush() {
    if (!this.fill) return;
    const out = this.buf.map((b) => b.slice(0, this.fill));
    this.port.postMessage(out, out.map((b) => b.buffer));
    this.fill = 0;
  }
  process(inputs) {
    if (!this.on) return true;
    const inp = inputs[0] || [];
    const n = (inp[0] && inp[0].length) || 128;
    for (let c = 0; c < 2; c++) {
      const src = inp[c] || inp[0];
      if (src) this.buf[c].set(src, this.fill);
      else this.buf[c].fill(0, this.fill, this.fill + n);
    }
    this.fill += n;
    if (this.fill + 128 > this.block) this.flush();
    return true;
  }
}
registerProcessor('gig-tap', Tap);
`

export interface Bus {
  ctx: AudioContext
  /** Everything the Gig tab plays (loops and pads), before the speakers. */
  mix: GainNode
  loops: GainNode
  pads: GainNode
  /** The auto-mix polish: low cut, mud cut and guitar pocket on the loops, soft glue on loops and pads. */
  polish: { hp: BiquadFilterNode; mud: BiquadFilterNode; pocket: BiquadFilterNode; glue: DynamicsCompressorNode; trim: GainNode }
}

let bus: Bus | null = null
let starting: Promise<Bus> | null = null
let meter: AnalyserNode | null = null
let tapReady: Promise<void> | null = null

export function gigBus(): Promise<Bus> {
  if (bus) return Promise.resolve(bus)
  starting ??= (async () => {
    // Never wait for the audio to be allowed to start: before the first click Chrome holds it, and a press on a
    // track or pad (a click) starts it. Waiting here would hang every later press on the same promise.
    const ctx = await engine.ensureContext(false)
    const mix = ctx.createGain()
    const loops = ctx.createGain()
    const pads = ctx.createGain()
    // A gentle safety limiter: stacked loops and pads never clip the output.
    const lim = ctx.createDynamicsCompressor()
    lim.threshold.value = -3
    lim.knee.value = 3
    lim.ratio.value = 20
    lim.attack.value = 0.002
    lim.release.value = 0.12
    // The auto-mix polish (neutral until Auto-mix sets it): native nodes only, so it costs almost nothing live.
    const hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: NEUTRAL.hp, Q: 0.707 })
    const mud = new BiquadFilterNode(ctx, { type: 'peaking', frequency: NEUTRAL.mudHz, Q: 1, gain: 0 })
    const pocket = new BiquadFilterNode(ctx, { type: 'peaking', frequency: NEUTRAL.pocketHz, Q: 1.2, gain: 0 })
    const glue = ctx.createDynamicsCompressor()
    // The compressor adds its own make-up gain (Web Audio spec); `trim` takes it back out, so the glue only turns
    // the loud moments down and never lifts the quiet ones into the limiter.
    const trim = ctx.createGain()
    loops.connect(hp).connect(mud).connect(pocket).connect(mix)
    pads.connect(mix)
    mix.connect(glue).connect(trim).connect(lim).connect(engine.mainOut ?? ctx.destination)
    // The master meter: what goes to the speakers (guitar, click, loops and pads), after the master volume.
    meter = new AnalyserNode(ctx, { fftSize: 1024 })
    engine.mainOut?.connect(meter)
    bus = { ctx, mix, loops, pads, polish: { hp, mud, pocket, glue, trim } }
    setPolish(loadPolish())
    ;(globalThis as Record<string, unknown>).__gigBus = bus
    return bus
  })()
  return starting
}

/** A tap: call `start` to get blocks of stereo audio from whatever is connected to `node`. */
export async function makeTap(onBlock: (ch: Float32Array[]) => void): Promise<{ node: AudioWorkletNode; start: () => void; stop: () => void }> {
  const { ctx } = await gigBus()
  tapReady ??= (async () => {
    const url = URL.createObjectURL(new Blob([TAP], { type: 'application/javascript' }))
    await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
  })()
  await tapReady
  const node = new AudioWorkletNode(ctx, 'gig-tap', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' })
  node.port.onmessage = (e: MessageEvent<Float32Array[]>) => onBlock(e.data)
  return { node, start: () => node.port.postMessage({ on: true }), stop: () => node.port.postMessage({ on: false }) }
}

/** Called first thing on every press: starts the audio inside the click, which is what Chrome allows. */
export function wake() {
  if (engine.ctx?.state !== 'running') void engine.ensureContext(false)
}

export function setBusLevel(which: 'loops' | 'pads', v: number) {
  if (!bus) return
  bus[which].gain.setTargetAtTime(v, bus.ctx.currentTime, 0.02)
}

const GLUE_THRESHOLD = -22
const GLUE_RATIO = 1.8

// The make-up gain (dB) Chrome's DynamicsCompressorNode adds by itself at these glue settings (knee 12), measured
// with an OfflineAudioContext: a −40 dBFS tone comes out 4.17 dB louder. `trim` takes it back out.
const GLUE_MAKEUP_DB = 4.17

/** Sets the auto-mix polish (null: off, everything flat). Glides over 50 ms so a change never clicks. */
export function setPolish(p: Polish | null) {
  if (!bus) return
  const v = p ?? NEUTRAL
  const t = bus.ctx.currentTime
  const { hp, mud, pocket, glue, trim } = bus.polish
  hp.frequency.setTargetAtTime(v.hp, t, 0.05)
  mud.frequency.setTargetAtTime(v.mudHz, t, 0.05)
  mud.gain.setTargetAtTime(v.mudDb, t, 0.05)
  pocket.frequency.setTargetAtTime(v.pocketHz, t, 0.05)
  pocket.gain.setTargetAtTime(v.pocketDb, t, 0.05)
  // Glue: about 1-2 dB of gain reduction on a full ambient bed, slow enough to keep swells breathing.
  const on = v.glue
  const thr = on ? GLUE_THRESHOLD : 0
  const ratio = on ? GLUE_RATIO : 1
  glue.threshold.setTargetAtTime(thr, t, 0.05)
  glue.ratio.setTargetAtTime(ratio, t, 0.05)
  trim.gain.setTargetAtTime(on ? Math.pow(10, -GLUE_MAKEUP_DB / 20) : 1, t, 0.05)
  glue.knee.setTargetAtTime(on ? 12 : 0, t, 0.05)
  glue.attack.setTargetAtTime(on ? 0.03 : 0.003, t, 0.05)
  glue.release.setTargetAtTime(on ? 0.35 : 0.25, t, 0.05)
}

const meterBuf = new Float32Array(1024)
/** Peak level (0–1) going to the speakers right now, after the master volume. */
export function masterPeak(): number {
  if (!meter) return 0
  meter.getFloatTimeDomainData(meterBuf)
  let m = 0
  for (let k = 0; k < meterBuf.length; k++) m = Math.max(m, Math.abs(meterBuf[k]))
  return m
}

// ---- The Mix visualizer's taps: an analyser on the guitar, the loops, the pads and the speakers. Made on first
// use; AnalyserNodes run inside the browser's audio engine and add no work to the audio worklets.
export interface VizTaps {
  guitar: AnalyserNode
  loops: AnalyserNode
  pads: AnalyserNode
  master: AnalyserNode
}
let viz: VizTaps | null = null
let vizGuitarSrc: AudioNode | null = null

export function vizTaps(): VizTaps | null {
  if (!bus) return null
  if (!viz) {
    const mk = () => new AnalyserNode(bus!.ctx, { fftSize: 2048, smoothingTimeConstant: 0.7, minDecibels: -90, maxDecibels: -15 })
    viz = { guitar: mk(), loops: mk(), pads: mk(), master: mk() }
    bus.loops.connect(viz.loops)
    bus.pads.connect(viz.pads)
    ;(engine.mainOut ?? bus.mix).connect(viz.master)
  }
  // The guitar's amp output can be rebuilt (a new input device): follow it.
  const g = engine.output
  if (g !== vizGuitarSrc) {
    try {
      vizGuitarSrc?.disconnect(viz.guitar)
    } catch {
      /* already gone */
    }
    g?.connect(viz.guitar)
    vizGuitarSrc = g
  }
  return viz
}
