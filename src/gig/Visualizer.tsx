// The Mix panel's visuals: a little screen next to the faders that moves with the music and helps you play.
//  - Balance: the spectrum of the guitar, the loops and the pads, each in its own colour, overlaid. Where the
//    colours pile up, those parts fight for the same frequencies (turn one down, or play higher or lower).
//    The dashed goal line is where a balanced mix sits (vizMath.goalFor); the white line is the whole mix, shaded
//    orange where it's well over the goal and blue where it's well under, with one line of advice.
//  - Bars: the whole mix as spectrum bars with falling peaks.
//  - Scope: the mix's waveform on a glowing phosphor screen.
//  - Flow: a slow, swirling feedback picture around a ring that breathes with the sound (snow for Christmas, a star warp for Sci-fi and Alternative rock, confetti for Pop and Party, warm motes for the rest).
// Every mode shows where the loop is (the line along the bottom) and the beat in the bar (four dots).
// Drawn on a 2D canvas at 30 frames a second, only while it's on screen and the window is visible; the analysers
// run in the browser's audio engine, so the audio itself does no extra work.
import { useEffect, useRef, useState } from 'react'
import { gigBus, vizTaps } from './bus'
import type { GigLoopView } from './tracks'
import type { ThemeId } from './themes'
import { REGIONS, bandFreqs, bandLevels, byteDb, clockAt, goalAdvice, goalFor, logBands, regionOffsets } from './vizMath'
import type { Source } from './vizMath'

type Mode = 'balance' | 'bars' | 'scope' | 'flow' | 'off'
const MODES: { id: Mode; label: string; tip: string }[] = [
  { id: 'balance', label: 'Balance', tip: 'Guitar, loops and pads by frequency: where colours pile up, those parts fight for space' },
  { id: 'bars', label: 'Bars', tip: 'The whole mix as spectrum bars' },
  { id: 'scope', label: 'Scope', tip: 'The waveform of the mix' },
  { id: 'flow', label: 'Flow', tip: 'A slow swirling picture that breathes with the music' },
  { id: 'off', label: 'Off', tip: 'No visuals' },
]

interface Palette {
  bg: string
  guitar: string
  loops: string
  pads: string
  bars: [string, string, string]
  ring: string[]
  /** What drifts through the Flow picture: snow (Christmas), a warp of stars (Sci-fi) or warm motes (Ambient). */
  particles: 'snow' | 'stars' | 'motes' | 'confetti'
}
const PALETTES: Record<ThemeId, Palette> = {
  ambient: { bg: '#090c13', guitar: '#f2b84b', loops: '#35d0c0', pads: '#a07cf0', bars: ['#1aa89c', '#7d6cf0', '#f2b84b'], ring: ['#35d0c0', '#7d6cf0', '#f2b84b', '#5aa7f0'], particles: 'motes' },
  xmas: { bg: '#0c090b', guitar: '#ffd166', loops: '#ef4444', pads: '#22c55e', bars: ['#16a34a', '#ef4444', '#ffd166'], ring: ['#ef4444', '#22c55e', '#ffd166', '#f8fafc'], particles: 'snow' },
  jazz: { bg: '#100a08', guitar: '#f2c063', loops: '#c8553d', pads: '#e8d5b0', bars: ['#8c3b2b', '#c8553d', '#f2c063'], ring: ['#f2c063', '#c8553d', '#e8d5b0', '#9a6a3a'], particles: 'motes' },
  blues: { bg: '#070b16', guitar: '#ffb347', loops: '#3d7bff', pads: '#7fd1ff', bars: ['#1f4fbf', '#3d7bff', '#ffb347'], ring: ['#3d7bff', '#ffb347', '#7fd1ff', '#e6eeff'], particles: 'motes' },
  altrock: { bg: '#0b0707', guitar: '#ff3b2f', loops: '#e8e2d6', pads: '#ff9a2f', bars: ['#7a1410', '#ff3b2f', '#ff9a2f'], ring: ['#ff3b2f', '#ff9a2f', '#e8e2d6', '#7a1410'], particles: 'stars' },
  pop: { bg: '#120a1c', guitar: '#ff6fb5', loops: '#6fd8ff', pads: '#ffd36f', bars: ['#b05cff', '#ff6fb5', '#ffd36f'], ring: ['#ff6fb5', '#6fd8ff', '#ffd36f', '#b05cff'], particles: 'confetti' },
  party: { bg: '#0a0614', guitar: '#ffe14d', loops: '#ff3dbb', pads: '#3dffb5', bars: ['#7a3dff', '#ff3dbb', '#ffe14d'], ring: ['#ff3dbb', '#3dffb5', '#ffe14d', '#3da8ff'], particles: 'confetti' },
  scifi: { bg: '#05060f', guitar: '#ff5cd6', loops: '#22e4ff', pads: '#a3ff5c', bars: ['#22e4ff', '#8b5cff', '#ff5cd6'], ring: ['#22e4ff', '#ff5cd6', '#8b5cff', '#e0f7ff'], particles: 'stars' },
}

function loadMode(): Mode {
  try {
    const m = localStorage.getItem('gig-viz') as Mode | null
    return m && MODES.some((x) => x.id === m) ? m : 'balance'
  } catch {
    return 'balance'
  }
}

const N_BAL = 96
const N_BARS = 48

export function Visualizer({ theme, lp }: { theme: ThemeId; lp: GigLoopView }) {
  const [mode, setMode] = useState<Mode>(loadMode)
  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null) // the beat dots and loop line, kept out of Flow's feedback
  const live = useRef({ theme, lp })
  useEffect(() => {
    live.current = { theme, lp }
  }, [theme, lp])

  const pick = (m: Mode) => {
    setMode(m)
    try {
      localStorage.setItem('gig-viz', m)
    } catch {
      /* storage unavailable */
    }
  }

  useEffect(() => {
    const cv = canvas.current
    const ov = overlay.current
    if (mode === 'off' || !cv || !ov) return
    const g = cv.getContext('2d')
    const o = ov.getContext('2d')
    if (!g || !o) return
    void gigBus()
    let W = 0
    let H = 0
    let dpr = 1
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      W = Math.max(1, Math.round(cv.clientWidth * dpr))
      H = Math.max(1, Math.round(cv.clientHeight * dpr))
      for (const c of [cv, ov])
        if (c.width !== W || c.height !== H) {
          c.width = W
          c.height = H
        }
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(cv)
    let visible = true
    const io = new IntersectionObserver((e) => (visible = e[0]?.isIntersecting ?? true))
    io.observe(cv)

    // Buffers, made once.
    const freq = { guitar: new Uint8Array(1024), loops: new Uint8Array(1024), pads: new Uint8Array(1024), master: new Uint8Array(1024) }
    const wave = new Float32Array(2048)
    let balBands: [number, number][] = []
    let barBands: [number, number][] = []
    let rate = 0
    const lv = { guitar: new Float32Array(N_BAL), loops: new Float32Array(N_BAL), pads: new Float32Array(N_BAL) }
    const tmp = new Float32Array(N_BAL)
    const bars = new Float32Array(N_BARS)
    const peaks = new Float32Array(N_BARS)
    const barTmp = new Float32Array(N_BARS)
    const lvl = { guitar: 0, loops: 0, pads: 0 }
    const freqsBal = bandFreqs(N_BAL, 30, 16000)
    const mixDb = new Float32Array(N_BAL).fill(-90)
    const offs = REGIONS.map(() => 0)
    let advice = { text: '', ok: true }
    let adviceAt = 0
    const flakes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, v: 0.0015 + Math.random() * 0.003, p: Math.random() * 6.28 }))
    let spin = 0
    let raf = 0
    let last = 0
    let wasMode = ''

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (now - last < 32 || !visible || document.hidden) return
      last = now
      const taps = vizTaps()
      const pal = PALETTES[live.current.theme] ?? PALETTES.ambient
      const { lp } = live.current
      if (mode !== wasMode) {
        g.fillStyle = pal.bg
        g.fillRect(0, 0, W, H)
        wasMode = mode
      }
      if (taps) {
        const r = taps.master.context.sampleRate
        if (r !== rate) {
          rate = r
          balBands = logBands(N_BAL, 30, 16000, r, 2048)
          barBands = logBands(N_BARS, 35, 16000, r, 2048)
        }
        taps.guitar.getByteFrequencyData(freq.guitar)
        taps.loops.getByteFrequencyData(freq.loops)
        taps.pads.getByteFrequencyData(freq.pads)
        taps.master.getByteFrequencyData(freq.master)
        taps.master.getFloatTimeDomainData(wave)
      }
      const t = taps ? taps.master.context.currentTime : 0
      const clock = clockAt(t, lp.origin, lp.loopSec, lp.bpm, lp.playing)
      const pulse = clock.beat !== null ? Math.pow(1 - clock.beatPhase, 3) : 0

      // Levels per source (for the legend and the flow ring).
      for (const k of ['guitar', 'loops', 'pads'] as const) {
        if (balBands.length) bandLevels(freq[k], balBands, tmp)
        let m = 0
        for (let i = 0; i < N_BAL; i++) {
          lv[k][i] = Math.max(tmp[i], lv[k][i] * 0.9)
          m = Math.max(m, tmp[i])
        }
        lvl[k] = Math.max(m, lvl[k] * 0.9)
      }
      let bass = 0
      if (barBands.length) {
        bandLevels(freq.master, barBands, barTmp)
        for (let i = 0; i < 6; i++) bass += barTmp[i] / 6
      }

      if (mode === 'balance') {
        // The whole mix per band, in dB, smoothed over about half a second.
        if (balBands.length) bandLevels(freq.master, balBands, tmp)
        for (let i = 0; i < N_BAL; i++) mixDb[i] = mixDb[i] * 0.85 + byteDb(tmp[i] * 255) * 0.15
        drawBalance(pal, now)
      }
      else if (mode === 'bars') drawBars(pal, pulse)
      else if (mode === 'scope') drawScope(pal)
      else drawFlow(pal, bass, pulse, now)
      drawClock(pal, clock, pulse)
    }

    // dB (−90…−15) to the Balance view's height, matching how the source curves are drawn.
    const dbY = (db: number) => H - 6 * dpr - Math.pow(Math.max(0, Math.min(1, (db + 90) / 75)), 1.6) * (H - 30 * dpr)
    const bandX = (i: number) => (i / (N_BAL - 1)) * W

    function drawGoal(now: number) {
      const goal = goalFor(mixDb, freqsBal)
      if (!goal) {
        advice = { text: 'Play something: the goal line shows where a balanced mix sits.', ok: true }
      } else {
        // Over or under the goal by more than 6 dB: shaded red or blue between the mix and the goal.
        for (let i = 0; i < N_BAL - 1; i++) {
          const d = mixDb[i] - goal[i]
          if (Math.abs(d) < 6) continue
          g!.fillStyle = d > 0 ? 'rgba(255,150,60,0.3)' : 'rgba(90,150,255,0.25)'
          const y0 = dbY(goal[i])
          const y1 = dbY(mixDb[i])
          g!.fillRect(bandX(i), Math.min(y0, y1), bandX(i + 1) - bandX(i) + 0.5, Math.abs(y1 - y0))
        }
        // The goal, dashed.
        g!.setLineDash([6 * dpr, 5 * dpr])
        g!.strokeStyle = 'rgba(255,255,255,0.85)'
        g!.lineWidth = 1.6 * dpr
        g!.beginPath()
        for (let i = 0; i < N_BAL; i++) (i ? g!.lineTo : g!.moveTo).call(g, bandX(i), dbY(goal[i]))
        g!.stroke()
        g!.setLineDash([])
        // The whole mix, thin and white.
        g!.strokeStyle = 'rgba(255,255,255,0.55)'
        g!.lineWidth = 1 * dpr
        g!.beginPath()
        for (let i = 0; i < N_BAL; i++) (i ? g!.lineTo : g!.moveTo).call(g, bandX(i), dbY(mixDb[i]))
        g!.stroke()
        // Advice, at most once a second, from offsets smoothed over a few seconds.
        const o = regionOffsets(mixDb, goal, freqsBal)
        for (let r = 0; r < offs.length; r++) offs[r] = offs[r] * 0.9 + o[r] * 0.1
        if (now - adviceAt > 1000) {
          adviceAt = now
          const loudest = REGIONS.map((reg) => {
            let best: Source | null = null
            let bv = 0.15
            for (const k of ['guitar', 'loops', 'pads'] as const) {
              let sum = 0
              let n = 0
              for (let i = 0; i < N_BAL; i++)
                if (freqsBal[i] >= reg.lo && freqsBal[i] < reg.hi) {
                  sum += lv[k][i]
                  n++
                }
              if (n && sum / n > bv) {
                bv = sum / n
                best = k
              }
            }
            return best
          })
          advice = goalAdvice(offs, loudest)
        }
      }
      // The advice line, bottom left.
      g!.font = `${11 * dpr}px system-ui, sans-serif`
      const tw = g!.measureText(advice.text).width
      g!.fillStyle = 'rgba(0,0,0,0.55)'
      g!.fillRect(8 * dpr, H - 30 * dpr, tw + 16 * dpr, 18 * dpr)
      g!.fillStyle = advice.ok ? '#9be7b0' : '#ffd0a0'
      g!.fillText(advice.text, 16 * dpr, H - 17 * dpr)
    }

    function drawBalance(pal: Palette, now: number) {
      g!.globalCompositeOperation = 'source-over'
      g!.fillStyle = pal.bg
      g!.fillRect(0, 0, W, H)
      // Guide lines: 100 Hz, 1 kHz, 10 kHz.
      g!.strokeStyle = 'rgba(255,255,255,0.07)'
      g!.lineWidth = dpr
      g!.fillStyle = 'rgba(255,255,255,0.28)'
      g!.font = `${10 * dpr}px system-ui, sans-serif`
      for (const [hz, label] of [
        [100, '100'],
        [1000, '1k'],
        [10000, '10k'],
      ] as const) {
        const x = (Math.log(hz / 30) / Math.log(16000 / 30)) * W
        g!.beginPath()
        g!.moveTo(x, 0)
        g!.lineTo(x, H)
        g!.stroke()
        g!.fillText(label, x + 4 * dpr, H - 8 * dpr)
      }
      g!.globalCompositeOperation = 'lighter'
      for (const k of ['pads', 'loops', 'guitar'] as const) {
        const c = pal[k]
        const ys = (i: number) => H - 6 * dpr - Math.pow(lv[k][i], 1.6) * (H - 30 * dpr)
        g!.beginPath()
        g!.moveTo(0, H)
        g!.lineTo(0, ys(0))
        for (let i = 1; i < N_BAL; i++) {
          const x0 = ((i - 1) / (N_BAL - 1)) * W
          const x1 = (i / (N_BAL - 1)) * W
          g!.quadraticCurveTo(x0, ys(i - 1), (x0 + x1) / 2, (ys(i - 1) + ys(i)) / 2)
        }
        g!.lineTo(W, ys(N_BAL - 1))
        g!.lineTo(W, H)
        g!.closePath()
        const grad = g!.createLinearGradient(0, 0, 0, H)
        grad.addColorStop(0, c + 'aa')
        grad.addColorStop(1, c + '10')
        g!.fillStyle = grad
        g!.fill()
        g!.strokeStyle = c
        g!.lineWidth = 1.5 * dpr
        g!.stroke()
      }
      g!.globalCompositeOperation = 'source-over'
      // Legend with a level for each.
      let x = 10 * dpr
      for (const [k, name] of [
        ['guitar', 'Guitar'],
        ['loops', 'Loops'],
        ['pads', 'Pads'],
      ] as const) {
        g!.fillStyle = pal[k]
        g!.beginPath()
        g!.arc(x + 4 * dpr, 14 * dpr, 4 * dpr, 0, 6.283)
        g!.fill()
        g!.fillStyle = 'rgba(255,255,255,0.75)'
        g!.font = `${11 * dpr}px system-ui, sans-serif`
        g!.fillText(name, x + 12 * dpr, 18 * dpr)
        const w = g!.measureText(name).width
        g!.fillStyle = 'rgba(255,255,255,0.12)'
        g!.fillRect(x + 16 * dpr + w, 11 * dpr, 30 * dpr, 5 * dpr)
        g!.fillStyle = pal[k]
        g!.fillRect(x + 16 * dpr + w, 11 * dpr, 30 * dpr * Math.min(1, lvl[k]), 5 * dpr)
        x += w + 62 * dpr
      }
      g!.strokeStyle = 'rgba(255,255,255,0.85)'
      g!.setLineDash([4 * dpr, 3 * dpr])
      g!.lineWidth = 1.6 * dpr
      g!.beginPath()
      g!.moveTo(x, 14 * dpr)
      g!.lineTo(x + 18 * dpr, 14 * dpr)
      g!.stroke()
      g!.setLineDash([])
      g!.fillStyle = 'rgba(255,255,255,0.75)'
      g!.fillText('goal', x + 24 * dpr, 18 * dpr)
      drawGoal(now)
    }

    function drawBars(pal: Palette, pulse: number) {
      g!.globalCompositeOperation = 'source-over'
      g!.fillStyle = pal.bg
      g!.fillRect(0, 0, W, H)
      const gap = 3 * dpr
      const bw = (W - gap * (N_BARS + 1)) / N_BARS
      const grad = g!.createLinearGradient(0, H, 0, 0)
      grad.addColorStop(0, pal.bars[0])
      grad.addColorStop(0.55, pal.bars[1])
      grad.addColorStop(1, pal.bars[2])
      const top = H - 26 * dpr
      for (let i = 0; i < N_BARS; i++) {
        bars[i] = Math.max(barTmp[i], bars[i] * 0.82)
        peaks[i] = Math.max(bars[i], peaks[i] - 0.012)
        const h = Math.pow(bars[i], 1.5) * top
        const x = gap + i * (bw + gap)
        // Segmented bars, like an old hi-fi display.
        const seg = 5 * dpr
        g!.fillStyle = grad
        g!.globalAlpha = 0.85 + 0.15 * pulse
        for (let y = 0; y < h; y += seg + 2 * dpr) g!.fillRect(x, H - 8 * dpr - y - seg, bw, seg)
        g!.globalAlpha = 1
        g!.fillStyle = '#ffffffcc'
        g!.fillRect(x, H - 8 * dpr - Math.pow(peaks[i], 1.5) * top - 3 * dpr, bw, 2 * dpr)
      }
    }

    function drawScope(pal: Palette) {
      g!.globalCompositeOperation = 'source-over'
      g!.fillStyle = pal.bg + '55' // phosphor: the last frames fade out slowly
      g!.fillRect(0, 0, W, H)
      // Trigger on a rising zero crossing, so the wave stands still.
      let s = 0
      for (let i = 1; i < 1024; i++)
        if (wave[i - 1] < 0 && wave[i] >= 0) {
          s = i
          break
        }
      let peak = 0.05
      for (let i = 0; i < wave.length; i++) peak = Math.max(peak, Math.abs(wave[i]))
      const gain = Math.min(8, 0.8 / peak) // small signals still fill the screen
      const n = 1024
      const mid = H / 2
      const col = pal.ring[Math.floor(performance.now() / 4000) % pal.ring.length]
      for (const [lw, a] of [
        [6, 0.18],
        [1.6, 1],
      ] as const) {
        g!.strokeStyle = col
        g!.globalAlpha = a
        g!.lineWidth = lw * dpr
        g!.beginPath()
        for (let i = 0; i < n; i++) {
          const x = (i / (n - 1)) * W
          const y = mid - wave[s + i] * gain * (H * 0.42)
          if (i) g!.lineTo(x, y)
          else g!.moveTo(x, y)
        }
        g!.stroke()
      }
      g!.globalAlpha = 1
    }

    function drawFlow(pal: Palette, bass: number, pulse: number, now: number) {
      // Feedback: last frame, a touch bigger and turned, fading. The ring and the snow are drawn over it.
      spin += 0.003 + bass * 0.012
      g!.globalCompositeOperation = 'source-over'
      g!.save()
      g!.globalAlpha = 0.9
      g!.translate(W / 2, H / 2)
      g!.rotate(0.004 + bass * 0.01)
      const z = 1.012 + bass * 0.025
      g!.scale(z, z)
      g!.drawImage(cv!, -W / 2, -H / 2, W, H)
      g!.restore()
      g!.fillStyle = pal.bg + '22'
      g!.fillRect(0, 0, W, H)
      g!.globalCompositeOperation = 'lighter'
      const R = Math.min(W, H) * (0.2 + 0.05 * pulse + 0.08 * bass)
      const pts = 160
      let pk = 0.05
      for (let i = 0; i < 1600; i++) pk = Math.max(pk, Math.abs(wave[i]))
      for (let ring = 0; ring < 2; ring++) {
        const col = pal.ring[(Math.floor(now / 3000) + ring) % pal.ring.length]
        g!.strokeStyle = col
        g!.lineWidth = (ring ? 1.2 : 2.2) * dpr
        g!.globalAlpha = ring ? 0.5 : 0.85
        g!.beginPath()
        for (let i = 0; i <= pts; i++) {
          const a = (i / pts) * Math.PI * 2 + spin * (ring ? -1 : 1)
          const w = (wave[(i * 10) % 1600] / pk) * 0.35
          const r = R * (ring ? 1.35 : 1) * (1 + 0.55 * w)
          const x = W / 2 + Math.cos(a) * r * 1.6
          const y = H / 2 + Math.sin(a) * r
          if (i) g!.lineTo(x, y)
          else g!.moveTo(x, y)
        }
        g!.stroke()
      }
      g!.globalAlpha = 1
      g!.globalCompositeOperation = 'source-over'
      if (pal.particles === 'snow')
        for (const f of flakes) {
          f.y += f.v * (1 + bass * 2)
          f.x += Math.sin(now / 1500 + f.p) * 0.0006
          if (f.y > 1.02) {
            f.y = -0.02
            f.x = Math.random()
          }
          g!.fillStyle = `rgba(255,255,255,${0.55 + 0.4 * pulse * (f.r > 1.8 ? 1 : 0)})`
          g!.beginPath()
          g!.arc(f.x * W, f.y * H, f.r * dpr, 0, 6.283)
          g!.fill()
        }
      else if (pal.particles === 'stars') {
        // A warp: each star flies out from the middle along its angle (x), faster as it nears the edge and
        // with the bass, drawn as a short streak.
        const reach = Math.hypot(W, H) / 2
        g!.lineCap = 'round'
        for (const f of flakes) {
          const d0 = f.y
          f.y *= 1 + (0.012 + f.v * 4) * (1 + bass * 4)
          f.y += 0.0008
          if (f.y > 1) {
            f.y = 0.02 + Math.random() * 0.08
            f.x = Math.random()
          }
          const a = f.x * 6.283
          const c = Math.cos(a) * 1.25
          const sn = Math.sin(a)
          g!.strokeStyle = `rgba(220,240,255,${Math.min(1, 0.15 + f.y * 1.4)})`
          g!.lineWidth = (0.5 + f.y * f.r) * dpr
          g!.beginPath()
          g!.moveTo(W / 2 + c * d0 * reach, H / 2 + sn * d0 * reach)
          g!.lineTo(W / 2 + c * f.y * reach, H / 2 + sn * f.y * reach)
          g!.stroke()
        }
      } else if (pal.particles === 'confetti') {
        // Confetti tumbling down: a flat piece of paper turning, so its width swings with time.
        for (const f of flakes) {
          f.y += f.v * 0.8 * (1 + bass * 2)
          f.x += Math.sin(now / 900 + f.p) * 0.0008
          if (f.y > 1.02) {
            f.y = -0.02
            f.x = Math.random()
          }
          g!.fillStyle = pal.ring[Math.floor(f.p * 10) % pal.ring.length]
          const w = Math.abs(Math.sin(now / 300 + f.p * 5)) * (f.r + 1.5) * dpr
          g!.fillRect(f.x * W - w / 2, f.y * H, w, (f.r + 1) * 1.6 * dpr)
        }
      } else {
        // Warm motes rising slowly, like dust in a sunbeam; they glow brighter with the music.
        g!.globalCompositeOperation = 'lighter'
        for (const f of flakes) {
          f.y -= f.v * 0.35 * (1 + bass)
          f.x += Math.sin(now / 2400 + f.p) * 0.0005
          if (f.y < -0.02) {
            f.y = 1.02
            f.x = Math.random()
          }
          const tw = 0.5 + 0.5 * Math.sin(now / 900 + f.p * 3)
          g!.fillStyle = `rgba(255,214,150,${(0.12 + 0.25 * tw) * (0.6 + 0.6 * pulse)})`
          g!.beginPath()
          g!.arc(f.x * W, f.y * H, (f.r + 0.6) * dpr, 0, 6.283)
          g!.fill()
        }
        g!.globalCompositeOperation = 'source-over'
      }
    }

    function drawClock(pal: Palette, clock: ReturnType<typeof clockAt>, pulse: number) {
      o!.clearRect(0, 0, W, H)
      // Beat dots, top right: the bar's four beats, the current one lit.
      for (let b = 0; b < 4; b++) {
        const x = W - (12 + (3 - b) * 16) * dpr
        const y = 14 * dpr
        const on = clock.beat === b
        o!.fillStyle = on ? (b === 0 ? pal.guitar : '#ffffff') : 'rgba(255,255,255,0.16)'
        o!.globalAlpha = on ? 0.55 + 0.45 * pulse : 1
        o!.beginPath()
        o!.arc(x, y, (on ? 4 + 2 * pulse : 3.5) * dpr, 0, 6.283)
        o!.fill()
      }
      o!.globalAlpha = 1
      // Loop position along the bottom.
      o!.fillStyle = 'rgba(255,255,255,0.08)'
      o!.fillRect(0, H - 3 * dpr, W, 3 * dpr)
      if (clock.loop !== null) {
        o!.fillStyle = pal.guitar
        o!.fillRect(0, H - 3 * dpr, W * clock.loop, 3 * dpr)
      }
    }

    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
    }
  }, [mode])

  return (
    <div className={`gig-viz ${mode === 'off' ? 'off' : ''}`}>
      <div className="gig-viz-modes" role="group" aria-label="Visuals">
        <span className="gig-viz-label">Visuals</span>
        {MODES.map((m) => (
          <button key={m.id} className={`btn small ${mode === m.id ? 'on' : ''}`} title={m.tip} aria-pressed={mode === m.id} onClick={() => pick(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      {mode !== 'off' && (
        <div className="gig-viz-screen">
          <canvas ref={canvas} aria-label={`Visuals: ${mode}`} />
          <canvas ref={overlay} aria-hidden="true" />
        </div>
      )}
      {mode === 'balance' && (
        <span className="hint">
          Dashed line: the goal, where a balanced mix sits. White line: your mix, orange where it's well over, blue where it's under. Where colours pile up, those parts fight for the same space.
        </span>
      )}
    </div>
  )
}
