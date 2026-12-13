// Sci-fi scene for the Gig tab: three depths of stars drifting past, a far nebula and a ringed planet, a neon
// grid rolling toward you along the bottom (synthwave style), and now and then a shooting star. The music's
// level speeds the stars up and makes the grid glow.
import { glow, rnd, runScene, sprite } from './scene'

interface Star {
  x: number
  y: number
  z: 0 | 1 | 2
  p: number
  tint: number
}
const TINTS = ['230,240,255', '150,235,255', '255,170,235']
const SPEED = [5, 14, 34] // px a second, far to near
const SIZE = [0.8, 1.3, 2]

const flare = glow(255, 120, 220)

const nebula = sprite(512, (c, s) => {
  const blob = (x: number, y: number, r: number, col: string) => {
    const g = c.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s)
    g.addColorStop(0, col)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = g
    c.fillRect(0, 0, s, s)
  }
  c.globalCompositeOperation = 'lighter'
  blob(0.3, 0.35, 0.45, 'rgba(120,60,220,0.35)')
  blob(0.62, 0.28, 0.35, 'rgba(240,70,200,0.22)')
  blob(0.75, 0.55, 0.4, 'rgba(30,160,255,0.22)')
  blob(0.45, 0.6, 0.3, 'rgba(60,220,255,0.12)')
})

const planet = sprite(200, (c, s) => {
  const cx = s / 2
  const cy = s / 2
  const r = s * 0.24
  // The back half of the ring, the planet over it, then the front half.
  const ring = (front: boolean) => {
    c.save()
    c.translate(cx, cy)
    c.rotate(-0.35)
    c.scale(1, 0.28)
    c.beginPath()
    c.arc(0, 0, r * 1.85, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2)
    c.lineWidth = r * 0.5
    c.strokeStyle = 'rgba(160,220,255,0.35)'
    c.stroke()
    c.lineWidth = r * 0.12
    c.strokeStyle = 'rgba(255,150,230,0.5)'
    c.stroke()
    c.restore()
  }
  ring(false)
  const g = c.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.1, cx, cy, r)
  g.addColorStop(0, '#9fe8ff')
  g.addColorStop(0.45, '#5a5cd8')
  g.addColorStop(1, '#1a0f3a')
  c.fillStyle = g
  c.beginPath()
  c.arc(cx, cy, r, 0, Math.PI * 2)
  c.fill()
  ring(true)
})

let stars: Star[] = []
let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null
let nextShoot = 6
let gridZ = 0

runScene({
  fps: 60,
  layout(w, h) {
    const n = Math.round(Math.min(420, (w * h) / 4500))
    stars = Array.from({ length: n }, (_, i) => ({ x: Math.random() * w, y: Math.random() * h, z: (i % 10 === 0 ? 2 : i % 3 === 0 ? 1 : 0) as 0 | 1 | 2, p: rnd(0, 6.28), tint: i % 7 === 0 ? 1 : i % 11 === 0 ? 2 : 0 }))
  },
  draw(c, t, dt, level, W, H) {
    // The nebula, breathing slowly, and the planet bobbing far away.
    c.globalAlpha = 0.75 + 0.15 * Math.sin(t * 0.2) + 0.2 * level
    const nw = Math.max(W, H) * 1.3
    c.drawImage(nebula, W * 0.55 - nw / 2 + Math.sin(t * 0.03) * 40, H * 0.35 - nw / 2, nw, nw)
    c.globalAlpha = 0.9
    const ps = Math.min(W, H) * 0.26
    c.drawImage(planet, W * 0.91 - ps / 2, H * 0.3 - ps / 2 + Math.sin(t * 0.15) * 6, ps, ps)

    // Stars.
    const boost = 1 + level * 3
    for (const s of stars) {
      s.x -= SPEED[s.z] * boost * dt
      if (s.x < -4) {
        s.x = W + 4
        s.y = Math.random() * H
      }
      const tw = s.z === 2 ? 1 : 0.55 + 0.45 * Math.sin(t * (1.5 + s.z) + s.p)
      c.globalAlpha = (0.35 + 0.2 * s.z) * tw + 0.15
      c.fillStyle = `rgb(${TINTS[s.tint]})`
      const sz = SIZE[s.z]
      // Near stars stretch a little when the music pushes them.
      c.fillRect(s.x, s.y, sz + (s.z === 2 ? level * 10 : 0), sz)
    }

    // A shooting star now and then.
    if (!shoot && t > nextShoot) {
      shoot = { x: rnd(W * 0.3, W), y: rnd(0, H * 0.35), vx: -rnd(500, 800), vy: rnd(120, 260), life: 1 }
      nextShoot = t + rnd(7, 16)
    }
    if (shoot) {
      shoot.x += shoot.vx * dt
      shoot.y += shoot.vy * dt
      shoot.life -= dt * 1.2
      const g = c.createLinearGradient(shoot.x, shoot.y, shoot.x - shoot.vx * 0.18, shoot.y - shoot.vy * 0.18)
      g.addColorStop(0, `rgba(200,245,255,${Math.max(0, shoot.life)})`)
      g.addColorStop(1, 'rgba(200,245,255,0)')
      c.globalAlpha = 1
      c.strokeStyle = g
      c.lineWidth = 2
      c.beginPath()
      c.moveTo(shoot.x, shoot.y)
      c.lineTo(shoot.x - shoot.vx * 0.18, shoot.y - shoot.vy * 0.18)
      c.stroke()
      if (shoot.life <= 0) shoot = null
    }

    // The neon grid: a horizon two thirds down, lines rolling toward you.
    const hz = H * 0.7
    const glowA = 0.18 + 0.4 * level
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = 0.5 + 0.5 * level
    const fw = W * 0.9
    c.drawImage(flare, W / 2 - fw / 2, hz - 40, fw, 80)
    gridZ = (gridZ + dt * (0.35 + level * 0.8)) % 1
    c.lineWidth = 1.2
    for (let i = 0; i < 14; i++) {
      const z = (i + 1 - gridZ) / 14 // 0 near the horizon, 1 at the bottom
      const y = hz + (H - hz) * z * z
      c.globalAlpha = glowA * z * 1.4
      c.strokeStyle = '#ff5cd6'
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(W, y)
      c.stroke()
    }
    const vx = W / 2
    for (let k = -12; k <= 12; k++) {
      c.globalAlpha = glowA * 0.9
      c.strokeStyle = '#22e4ff'
      c.beginPath()
      c.moveTo(vx + k * W * 0.012, hz)
      c.lineTo(vx + k * W * 0.16, H)
      c.stroke()
    }
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
  },
})
