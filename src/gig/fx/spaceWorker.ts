// Sci-fi scene for the Gig tab: three depths of stars drifting past, a neon grid rolling toward you along the
// bottom (synthwave style), and now and then a shooting star. The music's level speeds the stars up and makes
// the grid glow. The nebula and the planet don't move, so they are plain CSS behind this canvas (gig.css):
// the worker only draws small shapes, a few batched paths a frame, 30 times a second.
import { rnd, runScene } from './scene'

interface Star {
  x: number
  y: number
  p: number
}
const SPEED = [5, 14, 34] // px a second, far to near
const SIZE = [1, 1.4, 2.2]
const COLOR = ['rgb(220,232,255)', 'rgb(150,235,255)', 'rgb(255,190,240)']
// Stars twinkle in four groups, so each group is one path with one alpha.
const GROUPS = 4

let layers: Star[][] = [[], [], []]
let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null
let nextShoot = 6
let gridZ = 0

runScene({
  fps: 30,
  layout(w, h) {
    const n = Math.round(Math.min(300, (w * h) / 6000))
    const mk = (k: number) => Array.from({ length: k }, () => ({ x: Math.random() * w, y: Math.random() * h, p: Math.floor(Math.random() * GROUPS) }))
    layers = [mk(Math.round(n * 0.65)), mk(Math.round(n * 0.27)), mk(Math.round(n * 0.08))]
  },
  draw(c, t, dt, level, W, H) {
    // Stars: per depth and twinkle group, one path of little squares.
    const boost = 1 + level * 3
    layers.forEach((stars, z) => {
      const move = SPEED[z] * boost * dt
      const sz = SIZE[z]
      const stretch = z === 2 ? level * 10 : 0
      c.fillStyle = COLOR[z]
      for (let g = 0; g < GROUPS; g++) {
        const tw = z === 2 ? 1 : 0.6 + 0.4 * Math.sin(t * (1.4 + z) + g * 1.7)
        c.globalAlpha = (0.4 + 0.2 * z) * tw + 0.1
        c.beginPath()
        for (const s of stars) {
          if (s.p !== g) continue
          s.x -= move
          if (s.x < -4) {
            s.x = W + 4
            s.y = Math.random() * H
          }
          c.rect(s.x, s.y, sz + stretch, sz)
        }
        c.fill()
      }
    })

    // A shooting star now and then.
    if (!shoot && t > nextShoot) {
      shoot = { x: rnd(W * 0.3, W), y: rnd(0, H * 0.35), vx: -rnd(500, 800), vy: rnd(120, 260), life: 1 }
      nextShoot = t + rnd(7, 16)
    }
    if (shoot) {
      shoot.x += shoot.vx * dt
      shoot.y += shoot.vy * dt
      shoot.life -= dt * 1.2
      c.globalAlpha = Math.max(0, shoot.life)
      c.strokeStyle = 'rgb(200,245,255)'
      c.lineWidth = 1.6
      c.beginPath()
      c.moveTo(shoot.x, shoot.y)
      c.lineTo(shoot.x - shoot.vx * 0.12, shoot.y - shoot.vy * 0.12)
      c.stroke()
      if (shoot.life <= 0) shoot = null
    }

    // The neon grid: a horizon two thirds down, lines rolling toward you. Two paths: across, and to the horizon.
    const hz = H * 0.7
    const glowA = 0.2 + 0.4 * level
    gridZ = (gridZ + dt * (0.35 + level * 0.8)) % 1
    c.lineWidth = 1.2
    c.strokeStyle = '#ff5cd6'
    // Rows nearer the horizon are fainter: three bands, one path each.
    for (let band = 0; band < 3; band++) {
      c.globalAlpha = glowA * (0.4 + band * 0.45)
      c.beginPath()
      for (let i = 0; i < 14; i++) {
        const z = (i + 1 - gridZ) / 14
        if (Math.min(2, Math.floor(z * 3)) !== band) continue
        const y = hz + (H - hz) * z * z
        c.moveTo(0, y)
        c.lineTo(W, y)
      }
      c.stroke()
    }
    c.globalAlpha = glowA * 0.9
    c.strokeStyle = '#22e4ff'
    c.beginPath()
    for (let k = -12; k <= 12; k++) {
      c.moveTo(W / 2 + k * W * 0.012, hz)
      c.lineTo(W / 2 + k * W * 0.16, H)
    }
    c.stroke()
    c.globalAlpha = 1
  },
})
