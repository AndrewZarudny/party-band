// The Gig tab's audio wiring. Loops and pads go to one mix bus (with its own level) and out to the speakers;
// the guitar keeps its own path through the amp (engine.ts). A "tap" worklet copies any signal to the page in
// blocks, for recording a pad from the guitar and for recording the whole set.
import { engine } from '../audio/engine'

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
}

let bus: Bus | null = null
let starting: Promise<Bus> | null = null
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
    loops.connect(mix)
    pads.connect(mix)
    mix.connect(lim).connect(ctx.destination)
    bus = { ctx, mix, loops, pads }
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
