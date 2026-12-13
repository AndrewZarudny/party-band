// The stage themes' scenes for the Gig tab, one worker for five themes (the worker's name picks the scene):
//   jazz     smoke curling through a warm spotlight, soft bokeh of club lamps
//   blues    rain running down a window, blurred blue and amber neon behind it
//   altrock  embers rising from the stage, red lights sweeping up from below
//   pop      pastel bubbles floating up, swelling with the music
//   party    light beams sweeping from the ceiling, confetti and mirror-ball sparkles
// All are sprites and batched paths at 30 frames a second and three quarters resolution (all soft light);
// the music's level brightens and speeds them.
import { glow, rnd, runScene, sprite } from './scene'
import type { Scene } from './scene'

const kind = (self as unknown as { name?: string }).name ?? 'jazz'

interface P {
  x: number
  y: number
  r: number
  v: number
  p: number
  c: number
}
const many = (n: number, w: number, h: number, r: [number, number], v: [number, number], colors = 1): P[] =>
  Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: rnd(...r), v: rnd(...v), p: rnd(0, 6.28), c: Math.floor(Math.random() * colors) }))

/** A soft cloud of smoke or haze: an uneven blob, drawn once. */
const puff = (r: number, g: number, b: number, a: number) =>
  sprite(128, (c, s) => {
    for (let k = 0; k < 6; k++) {
      const x = s / 2 + rnd(-s * 0.18, s * 0.18)
      const y = s / 2 + rnd(-s * 0.12, s * 0.12)
      const rad = s * rnd(0.22, 0.34)
      const gr = c.createRadialGradient(x, y, 0, x, y, rad)
      gr.addColorStop(0, `rgba(${r},${g},${b},${a})`)
      gr.addColorStop(1, `rgba(${r},${g},${b},0)`)
      c.fillStyle = gr
      c.fillRect(0, 0, s, s)
    }
  })

/** A cone of light from a point, as a sprite: bright at the tip, fading along and across. */
const cone = (r: number, g: number, b: number) =>
  sprite(
    128,
    (c, s) => {
      const h = s * 4
      const gr = c.createLinearGradient(0, 0, 0, h)
      gr.addColorStop(0, `rgba(${r},${g},${b},0.9)`)
      gr.addColorStop(1, `rgba(${r},${g},${b},0)`)
      c.fillStyle = gr
      c.beginPath()
      c.moveTo(s / 2 - 4, 0)
      c.lineTo(s / 2 + 4, 0)
      c.lineTo(s, h)
      c.lineTo(0, h)
      c.closePath()
      c.fill()
      // Soften the edges.
      const side = c.createLinearGradient(0, 0, s, 0)
      side.addColorStop(0, 'rgba(0,0,0,0)')
      side.addColorStop(0.5, 'rgba(0,0,0,1)')
      side.addColorStop(1, 'rgba(0,0,0,0)')
      c.globalCompositeOperation = 'destination-in'
      c.fillStyle = side
      c.fillRect(0, 0, s, h)
    },
    512,
  )


// ---- Jazz ---------------------------------------------------------------------------------------------------
function jazz(): Scene {
  const smoke = puff(200, 180, 160, 0.16)
  const lamp = [glow(255, 190, 110), glow(255, 140, 80), glow(240, 220, 170)]
  const spot = cone(255, 215, 150)
  let wisps: P[] = []
  let bokeh: P[] = []
  return {
    fps: 30,
    res: 0.75,
    layout(w, h) {
      wisps = many(9, w, h, [180, 360], [6, 14])
      bokeh = many(Math.round(Math.min(30, w / 50)), w, h * 0.5, [10, 34], [0, 0], 3)
    },
    draw(c, t, dt, level, W, H) {
      c.globalCompositeOperation = 'lighter'
      // Lamps across the back of the room, out of focus.
      for (const b of bokeh) {
        c.globalAlpha = (0.1 + 0.08 * Math.sin(t * 0.5 + b.p)) * (0.7 + level)
        c.drawImage(lamp[b.c], b.x - b.r, H * 0.08 + b.y - b.r, b.r * 2, b.r * 2)
      }
      // The spotlight on the stand, swaying very slightly, brighter with the music.
      const sw = W * 0.34
      c.save()
      c.translate(W * 0.2, -10)
      c.rotate(-0.28 + Math.sin(t * 0.15) * 0.03)
      c.globalAlpha = 0.12 + 0.18 * level
      c.drawImage(spot, -sw / 2, 0, sw, H * 1.3)
      c.restore()
      c.globalCompositeOperation = 'source-over'
      // Smoke drifting up and across.
      for (const s of wisps) {
        s.y -= s.v * dt
        s.x += Math.sin(t * 0.1 + s.p) * 8 * dt + 4 * dt
        if (s.y < -s.r) {
          s.y = H + s.r
          s.x = Math.random() * W
        }
        if (s.x > W + s.r) s.x = -s.r
        c.globalAlpha = 0.5 + 0.2 * Math.sin(t * 0.2 + s.p)
        c.drawImage(smoke, s.x - s.r, s.y - s.r * 0.6, s.r * 2, s.r * 1.2)
      }
      c.globalAlpha = 1
    },
  }
}

// ---- Blues --------------------------------------------------------------------------------------------------
function blues(): Scene {
  const neon = [glow(60, 120, 255), glow(255, 170, 60), glow(255, 60, 90)]
  let lights: P[] = []
  let drops: P[] = []
  return {
    fps: 30,
    res: 0.75,
    layout(w, h) {
      lights = many(Math.round(Math.min(26, w / 60)), w, h, [30, 90], [3, 8], 3)
      drops = many(Math.round(Math.min(160, (w * h) / 9000)), w, h, [8, 26], [260, 520])
    },
    draw(c, t, dt, level, W, H) {
      // Neon signs and street lights through the wet glass, drifting a little.
      c.globalCompositeOperation = 'lighter'
      for (const l of lights) {
        l.x += Math.sin(t * 0.05 + l.p) * l.v * dt
        c.globalAlpha = (0.14 + 0.08 * Math.sin(t * (0.3 + l.v * 0.05) + l.p)) * (0.7 + 0.8 * level)
        c.drawImage(neon[l.c], l.x - l.r, l.y - l.r, l.r * 2, l.r * 2)
      }
      c.globalCompositeOperation = 'source-over'
      // Rain: one path of short slanted streaks.
      c.strokeStyle = 'rgb(170,200,255)'
      c.lineWidth = 1
      c.globalAlpha = 0.22
      c.beginPath()
      for (const d of drops) {
        d.y += d.v * dt
        d.x -= d.v * 0.08 * dt
        if (d.y > H + d.r) {
          d.y = -d.r
          d.x = Math.random() * (W + 60)
        }
        c.moveTo(d.x, d.y)
        c.lineTo(d.x + d.r * 0.08, d.y - d.r)
      }
      c.stroke()
      c.globalAlpha = 1
    },
  }
}

// ---- Alternative rock ---------------------------------------------------------------------------------------
function altrock(): Scene {
  const red = cone(255, 50, 35)
  const amber = cone(255, 150, 40)
  const haze = puff(120, 30, 25, 0.22)
  let embers: P[] = []
  return {
    fps: 30,
    res: 0.75,
    layout(w, h) {
      embers = many(Math.round(Math.min(90, w / 18)), w, h, [1, 2.6], [20, 60])
    },
    draw(c, t, dt, level, W, H) {
      c.globalCompositeOperation = 'lighter'
      // Haze at floor level.
      c.globalAlpha = 0.5 + 0.4 * level
      c.drawImage(haze, -W * 0.1, H * 0.55, W * 1.2, H * 0.6)
      // Four lights on the stage floor sweeping up, in pairs out of step.
      const lw = W * 0.28
      for (let k = 0; k < 4; k++) {
        c.save()
        c.translate(W * (0.15 + k * 0.23), H + 20)
        c.rotate(Math.PI + Math.sin(t * (0.35 + k * 0.07) + k * 1.9) * 0.45)
        c.globalAlpha = 0.1 + 0.28 * level
        c.drawImage(k % 2 ? amber : red, -lw / 2, 0, lw, H * 1.15)
        c.restore()
      }
      c.globalCompositeOperation = 'source-over'
      // Embers rising and flickering.
      c.fillStyle = 'rgb(255,140,60)'
      for (let band = 0; band < 2; band++) {
        c.globalAlpha = band ? 0.85 : 0.4
        c.beginPath()
        for (let i = band; i < embers.length; i += 2) {
          const e = embers[i]
          e.y -= e.v * dt * (1 + level * 1.5)
          e.x += Math.sin(t * 2 + e.p) * 12 * dt
          if (e.y < -4) {
            e.y = H + 4
            e.x = Math.random() * W
          }
          c.rect(e.x, e.y, e.r, e.r)
        }
        c.fill()
      }
      c.globalAlpha = 1
    },
  }
}

// ---- Pop ----------------------------------------------------------------------------------------------------
function pop(): Scene {
  const hues = [glow(255, 120, 190, 0.6), glow(120, 210, 255, 0.6), glow(255, 215, 120, 0.6), glow(180, 120, 255, 0.6)]
  // A bubble: a thin bright rim with a highlight.
  const bubble = sprite(96, (c, s) => {
    const gr = c.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2)
    gr.addColorStop(0, 'rgba(255,255,255,0)')
    gr.addColorStop(0.85, 'rgba(255,255,255,0.25)')
    gr.addColorStop(0.97, 'rgba(255,255,255,0.7)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = gr
    c.fillRect(0, 0, s, s)
    c.fillStyle = 'rgba(255,255,255,0.8)'
    c.beginPath()
    c.ellipse(s * 0.35, s * 0.3, s * 0.08, s * 0.04, -0.6, 0, Math.PI * 2)
    c.fill()
  })
  let bubbles: P[] = []
  let blobs: P[] = []
  return {
    fps: 30,
    res: 0.75,
    layout(w, h) {
      bubbles = many(Math.round(Math.min(40, w / 40)), w, h, [10, 38], [14, 40], 4)
      blobs = many(7, w, h, [120, 260], [4, 10], 4)
    },
    draw(c, t, dt, level, W, H) {
      c.globalCompositeOperation = 'lighter'
      for (const b of blobs) {
        b.x += Math.sin(t * 0.07 + b.p) * b.v * dt * 3
        b.y += Math.cos(t * 0.05 + b.p) * b.v * dt * 2
        c.globalAlpha = 0.12 + 0.12 * level
        c.drawImage(hues[b.c], b.x - b.r, b.y - b.r, b.r * 2, b.r * 2)
      }
      c.globalCompositeOperation = 'source-over'
      const pulse = 1 + level * 0.25
      for (const b of bubbles) {
        b.y -= b.v * dt
        b.x += Math.sin(t * 0.8 + b.p) * 10 * dt
        if (b.y < -b.r * 2) {
          b.y = H + b.r * 2
          b.x = Math.random() * W
        }
        const r = b.r * pulse
        c.globalAlpha = 0.55
        c.drawImage(bubble, b.x - r, b.y - r, r * 2, r * 2)
      }
      c.globalAlpha = 1
    },
  }
}

// ---- Party --------------------------------------------------------------------------------------------------
function party(): Scene {
  const COLORS = [
    [255, 60, 190],
    [60, 255, 180],
    [255, 225, 77],
    [60, 168, 255],
    [160, 80, 255],
  ]
  const beams = COLORS.map(([r, g, b]) => cone(r, g, b))
  const spark = glow(255, 255, 255, 0.15)
  let confetti: P[] = []
  let sparks: P[] = []
  return {
    fps: 30,
    res: 0.75,
    layout(w, h) {
      confetti = many(Math.round(Math.min(110, w / 14)), w, h, [3, 6], [40, 90], COLORS.length)
      sparks = many(24, w, h, [6, 14], [0, 0])
    },
    draw(c, t, dt, level, W, H) {
      c.globalCompositeOperation = 'lighter'
      // Five moving heads on the ceiling, sweeping in and out of step with each other.
      const bw = W * 0.22
      for (let k = 0; k < 5; k++) {
        c.save()
        c.translate(W * (0.1 + k * 0.2), -10)
        c.rotate(Math.sin(t * (0.5 + k * 0.11) + k * 1.3) * 0.6)
        c.globalAlpha = 0.1 + 0.3 * level
        c.drawImage(beams[(k + Math.floor(t / 8)) % beams.length], -bw / 2, 0, bw, H * 1.2)
        c.restore()
      }
      // Mirror-ball sparkles blinking around the room.
      for (const s of sparks) {
        const on = Math.max(0, Math.sin(t * 2.5 + s.p * 7))
        if (on < 0.6) continue
        if (on > 0.995) {
          s.x = Math.random() * W
          s.y = Math.random() * H
        }
        c.globalAlpha = (on - 0.6) * 2 * (0.4 + level)
        c.drawImage(spark, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2)
      }
      c.globalCompositeOperation = 'source-over'
      // Confetti: one path per colour of turning paper.
      for (let k = 0; k < COLORS.length; k++) {
        c.fillStyle = `rgb(${COLORS[k].join(',')})`
        c.globalAlpha = 0.75
        c.beginPath()
        for (const f of confetti) {
          if (f.c !== k) continue
          f.y += f.v * dt
          f.x += Math.sin(t * 1.5 + f.p) * 20 * dt
          if (f.y > H + 6) {
            f.y = -6
            f.x = Math.random() * W
          }
          const w = Math.abs(Math.sin(t * 3 + f.p * 4)) * f.r + 0.6
          c.rect(f.x - w / 2, f.y, w, f.r * 1.4)
        }
        c.fill()
      }
      c.globalAlpha = 1
    },
  }
}

const SCENES: Record<string, () => Scene> = { jazz, blues, altrock, pop, party }
runScene((SCENES[kind] ?? jazz)())
