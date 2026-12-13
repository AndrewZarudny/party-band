// Ambient scene for the Gig tab: slow curtains of aurora over the top of the window, warm motes of light
// rising, and a low mist drifting along the bottom. Everything is soft, so it draws at half resolution and
// 30 frames a second; the music's level makes the aurora glow brighter and ripple a little faster.
import { glow, rnd, runScene, sprite } from './scene'

const RIBBONS = [
  { rgb: [70, 220, 190], y: 0.26, h: 0.28, phase: 0, speed: 0.11 },
  { rgb: [130, 110, 245], y: 0.34, h: 0.22, phase: 2.1, speed: 0.08 },
  { rgb: [90, 200, 255], y: 0.2, h: 0.2, phase: 4.2, speed: 0.14 },
] as const

/** One column of a curtain: dim at the top, brightest near its lower edge, then a quick fade. */
const columns = RIBBONS.map(({ rgb: [r, g, b] }) =>
  sprite(
    32,
    (c) => {
      const gr = c.createLinearGradient(0, 0, 0, 256)
      gr.addColorStop(0, `rgba(${r},${g},${b},0)`)
      gr.addColorStop(0.55, `rgba(${r},${g},${b},0.35)`)
      gr.addColorStop(0.86, `rgba(${Math.min(255, r + 60)},${Math.min(255, g + 30)},${b},0.95)`)
      gr.addColorStop(1, `rgba(${r},${g},${b},0)`)
      c.fillStyle = gr
      c.fillRect(0, 0, 32, 256)
      // Feathered sides, so neighbouring columns blend into one curtain.
      const side = c.createLinearGradient(0, 0, 32, 0)
      side.addColorStop(0, 'rgba(0,0,0,0)')
      side.addColorStop(0.5, 'rgba(0,0,0,1)')
      side.addColorStop(1, 'rgba(0,0,0,0)')
      c.globalCompositeOperation = 'destination-in'
      c.fillStyle = side
      c.fillRect(0, 0, 32, 256)
    },
    256,
  ),
)
const mote = glow(255, 214, 150, 0.25)
const mist = sprite(256, (c, s) => {
  const gr = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  gr.addColorStop(0, 'rgba(150,200,220,0.5)')
  gr.addColorStop(1, 'rgba(150,200,220,0)')
  c.fillStyle = gr
  c.fillRect(0, 0, s, s)
})

interface Mote {
  x: number
  y: number
  r: number
  v: number
  p: number
}
let motes: Mote[] = []
const mists = Array.from({ length: 5 }, (_, i) => ({ x: i / 4, w: rnd(0.5, 0.9), v: rnd(0.004, 0.012) * (i % 2 ? 1 : -1) }))
const COLS = 110

runScene({
  fps: 30,
  res: 0.5,
  layout(w, h) {
    const n = Math.round(Math.min(60, (w * h) / 30000))
    motes = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: rnd(3, 9), v: rnd(5, 14), p: rnd(0, 6.28) }))
  },
  draw(c, t, dt, level, W, H) {
    c.globalCompositeOperation = 'lighter'
    const cw = W / COLS
    RIBBONS.forEach((rb, k) => {
      const img = columns[k]
      const tt = t * rb.speed * (1 + level * 0.6)
      for (let i = 0; i <= COLS; i++) {
        const x = i * cw
        const u = x / W
        const base = H * (rb.y + 0.05 * Math.sin(u * 5 + tt * 2 + rb.phase) + 0.02 * Math.sin(u * 13 - tt * 3.1))
        const hh = H * rb.h * (0.75 + 0.35 * Math.sin(u * 7 + tt * 2.6 + rb.phase))
        const s = 0.5 + 0.5 * Math.sin(u * 5 + tt * 3 + rb.phase * 1.7) * Math.cos(u * 2.3 - tt * 1.1)
        const a = (0.08 + 0.3 * s * s) * (0.6 + 0.7 * level)
        if (a < 0.02) continue
        c.globalAlpha = Math.min(1, a)
        c.drawImage(img, x - cw * 1.5, base - hh * 0.85, cw * 4, hh)
      }
    })
    // Mist along the bottom.
    for (const m of mists) {
      m.x += m.v * dt
      if (m.x > 1.4) m.x = -0.4
      if (m.x < -0.4) m.x = 1.4
      c.globalAlpha = 0.18
      const mw = W * m.w
      c.drawImage(mist, m.x * W - mw / 2, H * 0.78, mw, H * 0.35)
    }
    // Motes rising, twinkling, brighter with the music.
    for (const m of motes) {
      m.y -= m.v * dt * (1 + level)
      m.x += Math.sin(t * 0.4 + m.p) * 6 * dt
      if (m.y < -10) {
        m.y = H + 10
        m.x = Math.random() * W
      }
      const tw = 0.5 + 0.5 * Math.sin(t * 1.3 + m.p * 3)
      c.globalAlpha = (0.15 + 0.4 * tw) * (0.6 + 0.6 * level)
      c.drawImage(mote, m.x - m.r, m.y - m.r, m.r * 2, m.r * 2)
    }
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
  },
})
