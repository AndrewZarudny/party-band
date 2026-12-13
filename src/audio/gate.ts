// The noise gate, on the audio thread. It used to run on the screen's refresh loop, which Chrome pauses
// when the window is covered or minimized: a gate that had just closed then stayed closed, and the guitar
// went silent until the window came back. Here it never stops. Same behaviour as before: opens above the
// threshold (RMS over ~40 ms), closes below 60% of it, 2 ms attack, 60 ms release. Threshold 0 = always open.

const GATE = `
class Gate extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'threshold', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }];
  }
  constructor() {
    super();
    this.ms = 0;
    this.open = true;
    this.g = 1;
    const sr = sampleRate;
    this.kEnv = 1 - Math.exp(-1 / (0.02 * sr));
    this.kAtt = 1 - Math.exp(-1 / (0.002 * sr));
    this.kRel = 1 - Math.exp(-1 / (0.06 * sr));
  }
  process(inputs, outputs, params) {
    const inp = inputs[0];
    const out = outputs[0];
    const th = params.threshold[0];
    const x = inp && inp[0];
    const n = out[0].length;
    for (let i = 0; i < n; i++) {
      const s = x ? x[i] : 0;
      this.ms += (s * s - this.ms) * this.kEnv;
      if (th > 0) {
        const rms = Math.sqrt(this.ms);
        if (this.open) { if (rms < th * 0.6) this.open = false; }
        else if (rms > th) this.open = true;
      } else this.open = true;
      const target = this.open ? 1 : 0;
      this.g += (target - this.g) * (target > this.g ? this.kAtt : this.kRel);
      for (let c = 0; c < out.length; c++) {
        const src = (inp && (inp[c] || inp[0]));
        out[c][i] = src ? src[i] * this.g : 0;
      }
    }
    return true;
  }
}
registerProcessor('fretwise-gate', Gate);
`

/** The gate's threshold (RMS) for the 0–10 knob; 0 is off. Matches the old main-thread gate. */
export const gateThreshold = (knob: number) => (knob > 0 ? 0.0006 * Math.pow(1.6, knob) : 0)

const loaded = new WeakMap<BaseAudioContext, Promise<void>>()

/** A gate node, or null when the browser can't run worklets (then the caller keeps the old gate). */
export async function makeGate(ctx: AudioContext): Promise<AudioWorkletNode | null> {
  try {
    if (!loaded.has(ctx)) {
      const url = URL.createObjectURL(new Blob([GATE], { type: 'application/javascript' }))
      loaded.set(ctx, ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url)))
    }
    await loaded.get(ctx)
    return new AudioWorkletNode(ctx, 'fretwise-gate', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' })
  } catch {
    return null
  }
}
