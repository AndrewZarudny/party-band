// Draws a Gig theme's scene (fx/shaders.ts) with WebGL2 on an OffscreenCanvas, in a worker: the GPU does all
// the work and the main thread none. The worker's name is the theme. Same messages as the 2D scenes (init,
// size, level, pause), plus:
//  - 'nogl' back to the page when this browser can't run it, so the page falls back to the 2D scene;
//  - dynamic resolution, as games do: it starts at half the window's pixels and steps down if frames come
//    late (a slow GPU, a hot laptop), then back up when there's room. Soft light hides the lower resolution.
import type { ThemeId } from '../themes'
import { VERTEX, fragmentFor } from './shaders'

type Msg =
  | { type: 'init'; canvas: OffscreenCanvas; w: number; h: number; dpr: number; still: boolean }
  | { type: 'size'; w: number; h: number; dpr: number }
  | { type: 'level'; v: number }
  | { type: 'pause'; on: boolean }
  | { type: 'top'; y: number }

const post = (m: unknown) => (self as unknown as Worker).postMessage(m)
const theme = ((self as unknown as { name?: string }).name || 'ambient') as ThemeId

const FPS = 30
const MIN_SCALE = 0.28
const MAX_SCALE = 0.6
// About a megapixel at most: enough for soft light, little work and a few MB of buffers for the GPU.
const MAX_PIXELS = 1_100_000

let canvas: OffscreenCanvas | null = null
let gl: WebGL2RenderingContext | null = null
let prog: WebGLProgram | null = null
let uRes: WebGLUniformLocation | null = null
let uT: WebGLUniformLocation | null = null
let uLev: WebGLUniformLocation | null = null
let W = 0
let H = 0
let DPR = 1
let scale = 0.5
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
// Frame pacing over the last stretch, for the dynamic resolution.
let winStart = 0
let winFrames = 0
let good = 0
const t0 = performance.now()

function compile(type: number, src: string): WebGLShader {
  const s = gl!.createShader(type)!
  gl!.shaderSource(s, src)
  gl!.compileShader(s)
  if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(`shader: ${gl!.getShaderInfoLog(s)}`)
  return s
}

function setup(): boolean {
  if (!canvas) return false
  gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' })
  if (!gl) return false
  try {
    const p = gl.createProgram()!
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragmentFor(theme)))
    gl.bindAttribLocation(p, 0, 'a')
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(p)}`)
    prog = p
  } catch (e) {
    post({ type: 'error', err: String((e as Error).message).slice(0, 400) })
    return false
  }
  // One triangle that covers the screen.
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.useProgram(prog)
  uRes = gl.getUniformLocation(prog, 'uRes')
  uT = gl.getUniformLocation(prog, 'uT')
  uLev = gl.getUniformLocation(prog, 'uLev')
  return true
}

function applySize() {
  if (!canvas) return
  // Pixels: the window's CSS size × scale, a little more on sharp screens (capped: soft light needs few).
  // Never more than MAX_PIXELS however big the screen (a 5K display would ask for 14 megapixels).
  let k = scale * Math.min(1.5, Math.max(1, DPR))
  k = Math.min(k, Math.sqrt(MAX_PIXELS / Math.max(1, W * H)) * (scale / MAX_SCALE))
  canvas.width = Math.max(64, Math.round(W * k))
  canvas.height = Math.max(64, Math.round(H * k))
  gl?.viewport(0, 0, canvas.width, canvas.height)
}

function pace(now: number) {
  if (still) return
  if (!winStart) winStart = now
  winFrames++
  const span = now - winStart
  if (span < 2000) return
  const fps = (winFrames * 1000) / span
  winStart = now
  winFrames = 0
  if (fps < FPS * 0.8 && scale > MIN_SCALE) {
    scale = Math.max(MIN_SCALE, scale * 0.82)
    good = 0
    applySize()
  } else if (fps > FPS * 0.95 && scale < MAX_SCALE && ++good >= 3) {
    scale = Math.min(MAX_SCALE, scale * 1.1)
    good = 0
    applySize()
  }
}

function frame(now: number) {
  if (!gl || paused) {
    running = false
    return
  }
  if (!still && now - drawnAt < 1000 / FPS - 2) {
    schedule()
    return
  }
  drawnAt = now
  frames++
  firstAt ||= now
  if (!told && now - firstAt > 2000) {
    told = true
    post({ type: 'drawn', n: frames, scale: Math.round(scale * 100) / 100, px: canvas!.width * canvas!.height })
  }
  const t = (now - t0) / 1000
  const dt = Math.min(0.1, last ? t - last : 0.033)
  last = t
  level += (target - level) * Math.min(1, dt * 8)
  gl.uniform2f(uRes, canvas!.width, canvas!.height)
  // Time wraps every hour so the noise keeps its precision on a long gig.
  gl.uniform1f(uT, still ? 20 : (t % 3600) + 10)
  gl.uniform1f(uLev, level)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  pace(now)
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

self.onerror = (e) => post({ type: 'error', err: String((e as ErrorEvent).message ?? e) })

self.onmessage = (e: MessageEvent<Msg>) => {
  const m = e.data
  if (m.type === 'init') {
    canvas = m.canvas
    still = m.still
    W = m.w
    H = m.h
    DPR = m.dpr
    canvas.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault()
      gl = null
    })
    canvas.addEventListener('webglcontextrestored', () => {
      if (setup()) {
        applySize()
        if (!running) schedule()
      }
    })
    if (!setup()) {
      post({ type: 'nogl' })
      return
    }
    applySize()
    if (!running) schedule()
  } else if (m.type === 'size') {
    W = m.w
    H = m.h
    DPR = m.dpr
    applySize()
    if (still && !running) schedule()
  } else if (m.type === 'level') target = Math.max(0, Math.min(1, m.v))
  else if (m.type === 'pause') {
    paused = m.on
    last = 0
    winStart = 0
    winFrames = 0
    if (!paused && !running) schedule()
  }
}
