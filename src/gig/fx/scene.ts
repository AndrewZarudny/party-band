// Shared plumbing for the Gig theme scenes, each drawn in its own worker on an OffscreenCanvas: the page sends
// the window size, where the top bar ends, the music's level and pause; a scene only draws its frames.

export interface Scene {
  /** Called when the window changes size (in CSS pixels). */
  layout(w: number, h: number): void
  /** One frame: t in seconds, dt since the last frame, level of the music 0..1 (smoothed). */
  draw(c: OffscreenCanvasRenderingContext2D, t: number, dt: number, level: number, w: number, h: number): void
  /** Frames a second to draw at most (default 60). Slow, soft scenes look the same at 30 and cost half. */
  fps?: number
  /** Canvas pixels per CSS pixel, as a share of the page's (default 1). Soft scenes can draw at 0.5. */
  res?: number
}

type Msg =
  | { type: 'init'; canvas: OffscreenCanvas; w: number; h: number; dpr: number; still: boolean }
  | { type: 'size'; w: number; h: number; dpr: number }
  | { type: 'level'; v: number }
  | { type: 'pause'; on: boolean }
  | { type: 'top'; y: number }

export function sprite(size: number, draw: (c: OffscreenCanvasRenderingContext2D, s: number) => void, h = size): OffscreenCanvas {
  const o = new OffscreenCanvas(Math.ceil(size), Math.ceil(h))
  draw(o.getContext('2d')!, Math.ceil(size))
  return o
}

/** A soft round glow in one colour, for stars, motes and flares. */
export const glow = (r: number, g: number, b: number, core = 0.35) =>
  sprite(64, (c, s) => {
    const gr = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    gr.addColorStop(0, `rgba(${r},${g},${b},1)`)
    gr.addColorStop(core, `rgba(${r},${g},${b},0.55)`)
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`)
    c.fillStyle = gr
    c.fillRect(0, 0, s, s)
  })

export const rnd = (a: number, b: number) => a + Math.random() * (b - a)

export function runScene(scene: Scene) {
  const post = (m: unknown) => (self as unknown as Worker).postMessage(m)
  let ctx: OffscreenCanvasRenderingContext2D | null = null
  let canvas: OffscreenCanvas | null = null
  let W = 0
  let H = 0
  let DPR = 1
  let still = false
  let paused = false
  let running = false
  let level = 0
  let target = 0
  let last = 0
  let drawnAt = 0
  let frames = 0
  let firstAt = 0
  let told = false
  const minGap = 1000 / (scene.fps ?? 60) - 2

  const frame = (now: number) => {
    if (!ctx || paused) {
      running = false
      return
    }
    if (!still && now - drawnAt < minGap) {
      schedule()
      return
    }
    drawnAt = now
    frames++
    firstAt ||= now
    if (!told && now - firstAt > 2000) {
      told = true
      post({ type: 'drawn', n: frames })
    }
    const t = now / 1000
    const dt = Math.min(0.05, last ? t - last : 0.016)
    last = t
    level += (target - level) * Math.min(1, dt * 8)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
    ctx.clearRect(0, 0, W, H)
    scene.draw(ctx, still ? 20 : t, still ? 0 : dt, level, W, H)
    if (still) {
      running = false
      return
    }
    schedule()
  }

  function schedule() {
    running = true
    const raf = (self as unknown as { requestAnimationFrame?: (f: (t: number) => void) => number }).requestAnimationFrame
    if (raf) raf(frame)
    else setTimeout(() => frame(performance.now()), 16)
  }

  function resize(w: number, h: number, dpr: number) {
    W = w
    H = h
    DPR = dpr * (scene.res ?? 1)
    if (canvas) {
      canvas.width = Math.max(1, Math.round(w * DPR))
      canvas.height = Math.max(1, Math.round(h * DPR))
    }
    scene.layout(w, h)
  }

  self.onerror = (e) => post({ type: 'error', err: String((e as ErrorEvent).message ?? e) })

  self.onmessage = (e: MessageEvent<Msg>) => {
    const m = e.data
    if (m.type === 'init') {
      canvas = m.canvas
      ctx = canvas.getContext('2d')
      if (!ctx) post({ type: 'error', err: 'no 2d context on the OffscreenCanvas' })
      still = m.still
      resize(m.w, m.h, m.dpr)
      if (!running) schedule()
    } else if (m.type === 'size') {
      resize(m.w, m.h, m.dpr)
      if (still && !running) schedule()
    } else if (m.type === 'level') target = Math.max(0, Math.min(1, m.v))
    else if (m.type === 'pause') {
      paused = m.on
      last = 0
      if (!paused && !running) schedule()
    }
  }
}
