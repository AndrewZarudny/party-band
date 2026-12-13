// Christmas scene for the Gig tab, drawn in a worker on an OffscreenCanvas: the main thread (and with it the
// audio scheduling) never draws a frame. Snow in three depths (far specks, mid flakes, near soft bokeh flakes
// and a few turning crystals) that sways and gusts with the wind; a draped wire of glass bulbs across the top
// with bloom, a slow twinkle, a chase now and then, and a pulse that follows the music's level.

interface Flake {
  x: number
  y: number
  r: number
  depth: 0 | 1 | 2
  speed: number
  phase: number
  sway: number
  spin: number
  rot: number
  crystal: boolean
  alpha: number
}

interface Bulb {
  x: number
  y: number
  angle: number
  color: number
  phase: number
  rate: number
}

type Msg =
  | { type: 'init'; canvas: OffscreenCanvas; w: number; h: number; dpr: number; still: boolean }
  | { type: 'size'; w: number; h: number; dpr: number }
  | { type: 'level'; v: number }
  | { type: 'pause'; on: boolean }
  | { type: 'top'; y: number }

const COLORS = [
  [255, 70, 55], // red
  [255, 196, 70], // warm gold
  [60, 215, 110], // green
  [80, 150, 255], // blue
  [255, 120, 210], // pink
] as const

let ctx: OffscreenCanvasRenderingContext2D | null = null
let canvas: OffscreenCanvas | null = null
let W = 0
let H = 0
let DPR = 1
let still = false
let paused = false
const flakes: Flake[] = []
let bulbs: Bulb[] = []
let wire: { x: number; y: number }[][] = []
let topY = 0 // where the lights hang: under the app's top bar, or the window's top once that scrolls away
let level = 0 // smoothed music level 0..1
let target = 0
let wind = 0
let windGoal = 0
let nextGust = 0
let chaseAt = 6
let last = 0
let running = false

// ---- Sprites (drawn once) -----------------------------------------------------------------------------------

function sprite(size: number, draw: (c: OffscreenCanvasRenderingContext2D, s: number) => void): OffscreenCanvas {
  const s = Math.ceil(size)
  const o = new OffscreenCanvas(s, s)
  draw(o.getContext('2d')!, s)
  return o
}

/** A soft round flake: bright core, feathered edge. */
const softFlake = sprite(64, (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.85)')
  g.addColorStop(0.7, 'rgba(235,245,255,0.25)')
  g.addColorStop(1, 'rgba(235,245,255,0)')
  c.fillStyle = g
  c.fillRect(0, 0, s, s)
})

/** A six-armed crystal with side branches, for a few near flakes. */
const crystal = sprite(96, (c, s) => {
  c.translate(s / 2, s / 2)
  c.strokeStyle = 'rgba(255,255,255,0.95)'
  c.lineCap = 'round'
  c.shadowColor = 'rgba(200,225,255,0.9)'
  c.shadowBlur = 6
  for (let k = 0; k < 6; k++) {
    c.save()
    c.rotate((k * Math.PI) / 3)
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, -s * 0.42)
    c.stroke()
    c.lineWidth = 2
    for (const [at, len] of [
      [0.18, 0.12],
      [0.3, 0.09],
    ]) {
      c.beginPath()
      c.moveTo(0, -s * at)
      c.lineTo(-s * len, -s * (at + len * 0.9))
      c.moveTo(0, -s * at)
      c.lineTo(s * len, -s * (at + len * 0.9))
      c.stroke()
    }
    c.restore()
  }
})

/** Per colour: the bloom (a wide soft halo) and the lit glass bulb. */
const blooms = COLORS.map(([r, g, b]) =>
  sprite(140, (c, s) => {
    const gr = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    gr.addColorStop(0, `rgba(${r},${g},${b},0.75)`)
    gr.addColorStop(0.18, `rgba(${r},${g},${b},0.45)`)
    gr.addColorStop(0.45, `rgba(${r},${g},${b},0.12)`)
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`)
    c.fillStyle = gr
    c.fillRect(0, 0, s, s)
  }),
)
const glass = COLORS.map(([r, g, b]) =>
  sprite(40, (c, s) => {
    // A C9-style bulb pointing down: rounded body, a hot white filament spot, a glint.
    c.translate(s / 2, 4)
    c.beginPath()
    c.moveTo(-5.5, 6)
    c.bezierCurveTo(-11, 14, -8, 30, 0, 33)
    c.bezierCurveTo(8, 30, 11, 14, 5.5, 6)
    c.closePath()
    const body = c.createRadialGradient(-1, 20, 1, 0, 19, 14)
    body.addColorStop(0, 'rgba(255,255,240,1)')
    body.addColorStop(0.35, `rgba(${Math.min(255, r + 60)},${Math.min(255, g + 60)},${Math.min(255, b + 60)},1)`)
    body.addColorStop(1, `rgba(${(r * 0.55) | 0},${(g * 0.55) | 0},${(b * 0.55) | 0},1)`)
    c.fillStyle = body
    c.fill()
    c.fillStyle = 'rgba(255,255,255,0.55)'
    c.beginPath()
    c.ellipse(-3, 15, 1.4, 4.5, 0.3, 0, Math.PI * 2)
    c.fill()
    // The socket.
    const sock = c.createLinearGradient(-5, 0, 5, 0)
    sock.addColorStop(0, '#0f2a17')
    sock.addColorStop(0.5, '#2f5a3a')
    sock.addColorStop(1, '#0f2a17')
    c.fillStyle = sock
    c.beginPath()
    c.roundRect(-5, -1, 10, 9, 2)
    c.fill()
  }),
)
const unlit = COLORS.map(([r, g, b]) =>
  sprite(40, (c, s) => {
    c.globalAlpha = 1
    c.drawImage(glass[COLORS.findIndex((x) => x[0] === r && x[1] === g && x[2] === b)], 0, 0)
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = 'rgba(10,10,20,0.62)'
    c.fillRect(0, 0, s, s)
  }),
)

// ---- Layout -------------------------------------------------------------------------------------------------

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

function makeFlake(top: boolean): Flake {
  const roll = Math.random()
  const depth: 0 | 1 | 2 = roll < 0.55 ? 0 : roll < 0.88 ? 1 : 2
  const r = depth === 0 ? rnd(0.8, 1.8) : depth === 1 ? rnd(2, 3.6) : rnd(5, 11)
  return {
    x: rnd(-40, W + 40),
    y: top ? rnd(-H * 0.3, -10) : rnd(-20, H),
    r,
    depth,
    speed: depth === 0 ? rnd(18, 32) : depth === 1 ? rnd(36, 60) : rnd(70, 110),
    phase: rnd(0, Math.PI * 2),
    sway: depth === 0 ? rnd(4, 10) : depth === 1 ? rnd(10, 22) : rnd(18, 36),
    spin: rnd(-0.6, 0.6),
    rot: rnd(0, Math.PI * 2),
    crystal: depth === 2 && Math.random() < 0.35,
    alpha: depth === 0 ? rnd(0.35, 0.6) : depth === 1 ? rnd(0.6, 0.9) : rnd(0.35, 0.6),
  }
}

function layout() {
  // Snow: about one flake per 5,500 px², capped so a huge screen stays cheap.
  const n = Math.min(520, Math.round((W * H) / 5500))
  while (flakes.length < n) flakes.push(makeFlake(false))
  flakes.length = n
  // The wire: swags between hooks about every 260 px, sagging 28 px; bulbs every ~44 px along it.
  wire = []
  bulbs = []
  const spans = Math.max(2, Math.round(W / 260))
  const span = W / spans
  const top = -2 // the hooks sit right on the top bar's edge
  const sag = 26
  let colour = 0
  for (let s = 0; s < spans; s++) {
    const pts: { x: number; y: number }[] = []
    const x0 = s * span
    for (let k = 0; k <= 24; k++) {
      const t = k / 24
      pts.push({ x: x0 + t * span, y: top + sag * 4 * t * (1 - t) })
    }
    wire.push(pts)
    const per = Math.max(3, Math.round(span / 44))
    for (let k = 1; k < per; k++) {
      const t = k / per
      const x = x0 + t * span
      const y = top + sag * 4 * t * (1 - t)
      // Hang straight down, tipped a little by the wire's slope.
      const slope = sag * 4 * (1 - 2 * t) / span
      bulbs.push({ x, y, angle: -Math.atan(slope) * 0.6, color: colour++ % COLORS.length, phase: rnd(0, Math.PI * 2), rate: rnd(0.6, 1.6) })
    }
  }
}

// ---- Drawing ------------------------------------------------------------------------------------------------

function drawSnow(dt: number, t: number) {
  const c = ctx!
  // Wind: drifts towards a new gust every few seconds.
  if (t > nextGust) {
    windGoal = rnd(-25, 45)
    nextGust = t + rnd(4, 9)
  }
  wind += (windGoal - wind) * Math.min(1, dt * 0.6)
  c.globalCompositeOperation = 'source-over'
  for (const f of flakes) {
    const k = f.depth === 0 ? 0.35 : f.depth === 1 ? 0.7 : 1.15
    f.y += f.speed * dt
    f.x += (wind * k + Math.sin(t * 0.8 + f.phase) * f.sway * 0.6) * dt
    f.rot += f.spin * dt
    if (f.y > H + 20 || f.x < -60 || f.x > W + 60) {
      Object.assign(f, makeFlake(true))
      if (wind > 10 && Math.random() < 0.5) f.x = rnd(-60, W * 0.3)
      if (wind < -10 && Math.random() < 0.5) f.x = rnd(W * 0.7, W + 60)
    }
    const x = f.x + Math.sin(t * 1.3 + f.phase) * f.sway * 0.4
    c.globalAlpha = f.alpha
    if (f.crystal) {
      const s = f.r * 3.2
      c.save()
      c.translate(x, f.y)
      c.rotate(f.rot)
      c.drawImage(crystal, -s / 2, -s / 2, s, s)
      c.restore()
    } else {
      const s = f.r * (f.depth === 2 ? 3.4 : 2.6)
      c.drawImage(softFlake, x - s / 2, f.y - s / 2, s, s)
    }
  }
  c.globalAlpha = 1
}

function drawLights(t: number) {
  const c = ctx!
  c.save()
  c.translate(0, topY)
  // The wire, with a faint highlight.
  c.globalCompositeOperation = 'source-over'
  c.lineWidth = 2.2
  c.strokeStyle = '#173b22'
  for (const pts of wire) {
    c.beginPath()
    pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)))
    c.stroke()
  }
  c.lineWidth = 0.8
  c.strokeStyle = 'rgba(120,180,130,0.35)'
  for (const pts of wire) {
    c.beginPath()
    pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y - 0.8) : c.moveTo(p.x, p.y - 0.8)))
    c.stroke()
  }
  // A chase every so often: a bright wave runs along the string.
  const chase = t > chaseAt && t < chaseAt + 2.4 ? (t - chaseAt) / 2.4 : -1
  if (t > chaseAt + 2.4) chaseAt = t + rnd(10, 18)
  const pulse = level
  bulbs.forEach((b, i) => {
    let on = 0.72 + 0.28 * Math.sin(t * b.rate * 2 + b.phase)
    // A slow breathing twinkle, then the music lifts them all.
    on = on * (0.75 + 0.25 * Math.sin(t * 0.35 + i * 0.4)) + pulse * 0.55
    if (chase >= 0) {
      const d = Math.abs(i / bulbs.length - chase)
      on += Math.max(0, 1 - d * 14) * 0.9
    }
    on = Math.max(0, Math.min(1.35, on))
    const bloomSize = 70 + on * 55
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = Math.min(1, on * 0.9)
    c.drawImage(blooms[b.color], b.x - bloomSize / 2, b.y + 18 - bloomSize / 2, bloomSize, bloomSize)
    c.globalCompositeOperation = 'source-over'
    c.save()
    c.translate(b.x, b.y)
    c.rotate(b.angle)
    c.globalAlpha = 1
    c.drawImage(unlit[b.color], -20, -2)
    c.globalAlpha = Math.min(1, on)
    c.drawImage(glass[b.color], -20, -2)
    c.restore()
  })
  c.globalAlpha = 1
  c.restore()
}

let frames = 0
let firstAt = 0
let told = false
function frame(now: number) {
  // Tell the page once how fast it's drawing (for the client log).
  frames++
  firstAt ||= now
  if (!told && now - firstAt > 2000) {
    told = true
    ;(self as unknown as Worker).postMessage({ type: 'drawn', n: frames })
  }
  if (!ctx || paused) {
    running = false
    return
  }
  const t = now / 1000
  const dt = Math.min(0.05, last ? t - last : 0.016)
  last = t
  level += (target - level) * Math.min(1, dt * 10)
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
  ctx.clearRect(0, 0, W, H)
  drawSnow(still ? 0 : dt, still ? 0 : t)
  drawLights(still ? 0 : t)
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
  DPR = dpr
  if (canvas) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  layout()
}

self.onerror = (e) => {
  ;(self as unknown as Worker).postMessage({ type: 'error', err: String((e as ErrorEvent).message ?? e) })
}

self.onmessage = (e: MessageEvent<Msg>) => {
  const m = e.data
  if (m.type === 'init') {
    canvas = m.canvas
    ctx = canvas.getContext('2d')
    if (!ctx) (self as unknown as Worker).postMessage({ type: 'error', err: 'no 2d context on the OffscreenCanvas' })
    still = m.still
    resize(m.w, m.h, m.dpr)
    if (!running) schedule()
  } else if (m.type === 'size') {
    resize(m.w, m.h, m.dpr)
    if (still && !running) schedule()
  } else if (m.type === 'level') target = Math.max(0, Math.min(1, m.v))
  else if (m.type === 'top') {
    topY = m.y
    if (still && !running) schedule()
  } else if (m.type === 'pause') {
    paused = m.on
    last = 0
    if (!paused && !running) schedule()
  }
}
