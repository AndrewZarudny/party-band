// Draws a Gig theme's 3D scene (scenes.ts) on an OffscreenCanvas, in a worker, so the page and the audio never
// wait for it. The worker's name is the theme. Same messages as the flat scenes (init, size, level, pause), plus:
//  - 'nogl' back to the page when this browser can't run it, and 'slow' when the computer can't keep up even at
//    the lowest resolution: the page then uses the flat shader scene.
// 30 frames a second, at most MAX_PIXELS, and fewer pixels when frames come late.
import { ACESFilmicToneMapping, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, RawShaderMaterial, GLSL3, Scene, ShaderMaterial, Vector2, WebGLRenderer, WebGLRenderTarget } from 'three'
import type { ThemeId } from '../themes'
import { LOOKS } from './scenes'

type Msg =
  | { type: 'init'; canvas: OffscreenCanvas; w: number; h: number; dpr: number; still: boolean }
  | { type: 'size'; w: number; h: number; dpr: number }
  | { type: 'level'; v: number }
  | { type: 'pause'; on: boolean }
  | { type: 'top'; y: number }

const post = (m: unknown) => (self as unknown as Worker).postMessage(m)
const theme = ((self as unknown as { name?: string }).name || 'ambient') as ThemeId
const look = LOOKS[theme] ?? LOOKS.ambient

const FPS = 30
const MAX_PIXELS = 1_600_000
const MIN_SCALE = 0.5
/** The backdrop is soft: it's drawn this tall and scaled up. */
const BACK_H = 300

let renderer: WebGLRenderer | null = null
let move: ((t: number, dt: number, lev: number, hit: number) => void) | null = null
let W = 1
let H = 1
let DPR = 1
let scale = 1
let still = false
let paused = false
let running = false
let level = 0
let slow = 0
let target = 0
let hit = 0
let last = 0
let drawnAt = 0
let time = 20

const scene = new Scene()
const camera = new PerspectiveCamera(46, 1, 0.1, 200)
const flatCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
const behind = new WebGLRenderTarget(480, BACK_H, { depthBuffer: false })
const quad = new PlaneGeometry(2, 2)
quad.setAttribute('a', quad.getAttribute('position'))
const backMat = new RawShaderMaterial({
  glslVersion: GLSL3,
  uniforms: { uRes: { value: new Vector2(480, BACK_H) }, uT: { value: 0 }, uLev: { value: 0 } },
  vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: look.backdrop.replace('#version 300 es', ''),
  depthTest: false,
  depthWrite: false,
})
const backScene = new Scene()
backScene.add(new Mesh(quad, backMat))
const copyScene = new Scene()
const copy = new Mesh(
  quad,
  new ShaderMaterial({
    uniforms: { uM: { value: behind.texture } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }',
    // Fine noise hides the bands a dark gradient shows when it's scaled up.
    fragmentShader: 'uniform sampler2D uM; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(uM, vUv).rgb + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160., 1.); }',
    depthTest: false,
    depthWrite: false,
  }),
)
copy.frustumCulled = false
copyScene.add(copy)

function applySize() {
  if (!renderer) return
  const k = Math.min(Math.min(1.5, Math.max(1, DPR)), Math.sqrt(MAX_PIXELS / Math.max(1, W * H))) * scale
  renderer.setPixelRatio(1)
  renderer.setSize(Math.max(64, Math.round(W * k)), Math.max(64, Math.round(H * k)), false)
  const bw = Math.round((BACK_H * W) / Math.max(1, H))
  behind.setSize(bw, BACK_H)
  ;(backMat.uniforms.uRes.value as Vector2).set(bw, BACK_H)
  camera.aspect = W / H
  // A tall, narrow window sees the same width of the scene.
  camera.fov = camera.aspect < 1.5 ? (2 * Math.atan((Math.tan((23 * Math.PI) / 180) * 1.5) / camera.aspect) * 180) / Math.PI : 46
  camera.updateProjectionMatrix()
}

/** The first second after loading doesn't count: it uploads the scene to the graphics chip. */
const WARM_UP = 1000
let ready = false
let loadMs = 0
let firstAt = 0
let windows = 0
let winStart = 0
let winFrames = 0
let good = 0
let told = false
function pace(t: number) {
  firstAt ||= t
  if (t - firstAt < WARM_UP) return
  winStart ||= t
  winFrames++
  const span = t - winStart
  if (span < 2000) return
  const fps = (winFrames * 1000) / span
  winStart = t
  winFrames = 0
  // One line in the log when it starts and one when it has settled.
  if (!told || ++windows === 4) {
    told = true
    post({ type: 'speed', fps: Math.round(fps), px: renderer!.domElement.width * renderer!.domElement.height, loadMs, settled: windows === 4, draws: renderer!.info.render.calls })
  }
  if (fps < FPS * 0.8) {
    good = 0
    if (scale > MIN_SCALE) {
      scale = Math.max(MIN_SCALE, scale * 0.82)
      applySize()
    } else if (fps < FPS * 0.5 && ++slow >= 4) post({ type: 'slow' })
  } else {
    slow = 0
    if (fps > FPS * 0.95 && scale < 1 && ++good >= 4) {
      scale = Math.min(1, scale * 1.1)
      good = 0
      applySize()
    }
  }
}

let shown = false
function frame(now: number) {
  if (!renderer || !move || paused || !ready) {
    running = false
    return
  }
  if (!still && now - drawnAt < 1000 / FPS - 2) return schedule()
  drawnAt = now
  const dt = still ? 0 : Math.min(0.1, last ? (now - last) / 1000 : 0.033)
  last = now
  time += dt
  // A jump in loudness is a beat, near enough.
  if (target - level > 0.14) hit = 1
  hit *= Math.exp(-dt * 5)
  level += (target - level) * Math.min(1, dt * 8)
  backMat.uniforms.uT.value = time % 3600
  backMat.uniforms.uLev.value = level
  move(time, dt, level, hit)
  renderer.setRenderTarget(behind)
  renderer.render(backScene, flatCam)
  renderer.setRenderTarget(null)
  renderer.clear()
  renderer.render(copyScene, flatCam)
  renderer.render(scene, camera)
  if (!shown) {
    shown = true
    post({ type: 'shown' })
  }
  if (still) {
    running = false
    return
  }
  pace(now)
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
    still = m.still
    W = m.w
    H = m.h
    DPR = m.dpr
    try {
      renderer = new WebGLRenderer({ canvas: m.canvas as unknown as HTMLCanvasElement, antialias: true, alpha: false, stencil: false, powerPreference: 'low-power' })
      renderer.debug.onShaderError = (gl, prog, vs, fs) =>
        post({ type: 'error', err: `shader: ${gl.getProgramInfoLog(prog)} ${gl.getShaderInfoLog(vs)} ${gl.getShaderInfoLog(fs)}`.slice(0, 600) })
      renderer.autoClear = false
      renderer.toneMapping = ACESFilmicToneMapping
      m.canvas.addEventListener('webglcontextlost', () => post({ type: 'nogl' }))
      move = look.build({ scene, camera, renderer, sky: behind.texture })
    } catch (err) {
      post({ type: 'error', err: String((err as Error).message).slice(0, 400) })
      post({ type: 'nogl' })
      return
    }
    applySize()
    // Prepare every shader before the first frame, off to the side, so the scene fades in already moving.
    const began = performance.now()
    const r = renderer
    void Promise.all([r.compileAsync(scene, camera), r.compileAsync(backScene, flatCam), r.compileAsync(copyScene, flatCam)])
      .catch(() => {
        /* it then compiles on the first frame */
      })
      .then(() => {
        loadMs = Math.round(performance.now() - began)
        ready = true
        if (!running && !paused) schedule()
      })
    return
  } else if (m.type === 'size') {
    W = m.w
    H = m.h
    DPR = m.dpr
    applySize()
  } else if (m.type === 'level') target = still ? 0 : Math.max(0, Math.min(1, m.v))
  else if (m.type === 'pause') {
    paused = m.on
    last = 0
    winStart = 0
    winFrames = 0
  }
  if (move && ready && !running && !paused && !(still && m.type === 'level')) schedule()
}
