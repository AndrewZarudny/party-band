// The looper's sample-by-sample logic, kept free of audio APIs so tests can run it. The audio worklet
// (looper.ts) runs this same class: its source is copied into the worklet, so it must not use anything from
// outside itself (no imports, no module constants).
//
// Times are in frames (samples) of the audio clock. A loop is the first take, plus overdub layers on top.
// Free mode: press to start recording, press again to close the loop (both ends shift by the same input delay,
// so the loop is seamless). Bars mode: a fixed length from a downbeat, recording shifted by the round trip so
// notes played on the click land on the loop's beat. Overdubs are always written one round trip earlier.
//
// The seam: a note still ringing when the loop ends would stop dead at the wrap. Like a hardware looper, the core
// keeps recording for `tail` frames after the loop's end and folds that ring-out onto the loop's start, fading
// it out, so the end runs on into the top without a cut or a click. The start gets a 2 ms fade-in so a take that
// begins mid-sound doesn't click either.

export type LoopState = 'idle' | 'recording' | 'playing' | 'overdubbing' | 'stopped'

export class LoopCore {
  state: LoopState = 'idle'
  layers: Float32Array[] = []
  len = 0
  rt = 0 // round trip, frames
  tail = 0 // frames recorded past the loop's end and folded onto its start (0: none)
  maxFrames: number
  /** The first take as recorded, its tail included (len + tail frames), once the tail is in. */
  raw: Float32Array | null = null
  private tailLeft = 0 // frames of tail still to record
  private take: Float32Array | null = null
  private recStart = 0
  private fixedLen = 0 // bars mode: the loop's length is known before recording
  private playStart = 0
  private dub: Float32Array | null = null

  constructor(maxFrames: number) {
    this.maxFrames = maxFrames
  }

  /** Starts the first take at frame `at`. `frames`: a fixed (bars) length, else free. */
  record(at: number, frames = 0) {
    this.layers = []
    this.dub = null
    this.raw = null
    this.tailLeft = 0
    this.fixedLen = Math.max(0, Math.min(frames, this.maxFrames))
    this.len = this.fixedLen
    this.take = new Float32Array((this.fixedLen || this.maxFrames) + this.tail)
    this.recStart = this.fixedLen ? at + this.rt : at
    // Bars mode plays from the end of the recorded bars, on the beat (the last round trip is still coming in,
    // and playback reaches it only a whole loop later).
    this.playStart = this.fixedLen ? at + this.fixedLen : 0
    this.state = 'recording'
  }

  /** Free mode: the second press closes the loop at frame `at` and plays it from there. */
  close(at: number) {
    if (this.state !== 'recording' || this.fixedLen || !this.take) return
    const len = Math.max(1, Math.min(at - this.recStart, this.maxFrames))
    this.len = len
    this.layers = [this.take.slice(0, len)]
    this.playStart = at
    this.state = 'playing'
    this.startTail()
  }

  /** The take is complete: keep recording its tail, or finish it now when there is none. */
  private startTail() {
    this.tailLeft = Math.min(this.tail, Math.floor(this.len / 4))
    if (this.tailLeft <= 0) this.finishTail()
  }

  private finishTail() {
    const take = this.take
    this.take = null
    this.tailLeft = 0
    if (!take || !this.layers[0]) return
    const n = Math.min(this.tail, Math.floor(this.len / 4))
    this.raw = take.slice(0, this.len + n)
    // The fade-in: 2 ms for the usual 0.3 s tail.
    if (this.tail > 0) LoopCore.seam(this.layers[0], take.subarray(this.len, this.len + n), Math.round(this.tail / 150))
  }

  /** True while the first take's tail is still being recorded (raw is not ready yet). */
  tailPending(): boolean {
    return this.tailLeft > 0
  }

  /**
   * Smooths a loop's seam in place: a short fade-in at its start (fadeIn frames), then the tail (what was played
   * just after the loop's end) added onto the start with a raised-cosine fade-out, so the end runs on into it.
   */
  static seam(loop: Float32Array, tail: Float32Array, fadeIn: number) {
    const f = Math.min(fadeIn, loop.length)
    for (let i = 0; i < f; i++) loop[i] *= i / f
    const n = Math.min(tail.length, loop.length)
    for (let i = 0; i < n; i++) loop[i] += tail[i] * 0.5 * (1 + Math.cos((Math.PI * i) / n))
  }

  /** Overdub on (a new layer) from now, while playing. */
  overdub() {
    if (this.state !== 'playing' || !this.len) return
    this.dub = new Float32Array(this.len)
    this.layers.push(this.dub)
    this.state = 'overdubbing'
  }

  /** Overdub off, or play again from the top at frame `at` after a stop. */
  play(at: number) {
    if (this.state === 'overdubbing') {
      this.dub = null
      this.state = 'playing'
    } else if (this.state === 'stopped' && this.len) {
      this.playStart = at
      this.state = 'playing'
    }
  }

  stop() {
    if (this.state === 'recording' && !this.fixedLen) return this.clear()
    if (this.state === 'recording') return
    this.dub = null
    if (this.len) this.state = 'stopped'
  }

  /** Takes off the last overdub (the first take stays). */
  undo() {
    if (this.layers.length < 2) return
    if (this.state === 'overdubbing') {
      this.dub = null
      this.state = 'playing'
    }
    this.layers.pop()
  }

  clear() {
    this.layers = []
    this.take = null
    this.raw = null
    this.tailLeft = 0
    this.dub = null
    this.len = 0
    this.fixedLen = 0
    this.state = 'idle'
  }

  /** The loop as one track: every layer summed, gently limited so stacked overdubs don't clip. Empty with no loop. */
  mix(): Float32Array {
    const out = new Float32Array(this.len)
    for (const l of this.layers) for (let i = 0; i < this.len; i++) out[i] += l[i]
    let peak = 0
    for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]))
    if (peak > 0.98) for (let i = 0; i < out.length; i++) out[i] *= 0.98 / peak
    return out
  }

  /** Where playback is, 0–1 (for the UI); 0 when nothing plays. */
  progress(at: number): number {
    if (!this.len || (this.state !== 'playing' && this.state !== 'overdubbing')) return 0
    return (((at - this.playStart) % this.len) + this.len) % this.len / this.len
  }

  /** One block: `input` from the guitar, `output` gets the loop. `at`: the block's first frame. */
  process(input: Float32Array | null, output: Float32Array, at: number) {
    for (let i = 0; i < output.length; i++) {
      const f = at + i
      const x = input ? input[i] : 0
      let y = 0
      if (this.state === 'recording' && this.take) {
        const idx = f - this.recStart
        if (idx >= 0 && idx < this.take.length) this.take[idx] = x
        if (this.fixedLen) {
          // Bars: the take plays from its end on the beat; once the last round trip is in, it is the loop.
          if (f >= this.playStart) y = this.take[(f - this.playStart) % this.fixedLen]
          if (idx >= this.fixedLen - 1) {
            this.layers = [this.take.slice(0, this.fixedLen)]
            this.state = 'playing'
            this.startTail()
          }
        } else if (idx >= this.maxFrames - 1) {
          // Free: the longest loop there is room for closes itself.
          this.close(f + 1)
        }
      } else if ((this.state === 'playing' || this.state === 'overdubbing') && f >= this.playStart) {
        const pos = (((f - this.playStart) % this.len) + this.len) % this.len
        for (let l = 0; l < this.layers.length; l++) y += this.layers[l][pos]
        if (this.dub) this.dub[(((f - this.playStart - this.rt) % this.len) + this.len) % this.len] += x
      }
      if (this.tailLeft > 0 && this.take && this.state !== 'recording') {
        // The tail: what is played just after the loop's end, recorded on past it.
        const idx = f - this.recStart
        if (idx >= this.len && idx < this.take.length) this.take[idx] = x
        if (idx >= this.len + Math.min(this.tail, Math.floor(this.len / 4)) - 1) this.finishTail()
      }
      output[i] = y
    }
  }
}
