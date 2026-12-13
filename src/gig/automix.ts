// Auto-mix: listens to what is playing for a few seconds (the guitar, each loop track, the pads), measures each
// one's loudness the way broadcast meters do (K-weighted, gated, ITU-R BS.1770) and its tone in octave bands, then
// sets the faders so the guitar sits on top and the loops and pads sit under it, and sets a gentle "polish" on the
// loops: a low cut, a cut where the layers pile up, a small dip where the guitar speaks, and a soft glue compressor.
// The analysis nodes exist only while it listens; the polish is four native Web Audio nodes (no worklet), so it
// costs next to nothing live.

/** One source's measurement: integrated loudness (LUFS) and octave-band levels (dB, K-weighted). */
export interface Measure {
  lufs: number
  bands: number[]
}

/** Octave band centres (Hz) used for the tone measurement. */
export const BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000]

/** What the auto-mix sets on the loops bus and the Gig mix (the guitar is not in it). */
export interface Polish {
  /** Low cut on the loops, Hz. */
  hp: number
  /** Cut where the stacked layers get muddy. */
  mudHz: number
  mudDb: number
  /** Dip on the loops where the guitar has most of its voice, so the live guitar stays clear. */
  pocketHz: number
  pocketDb: number
  /** Soft glue compression on loops and pads. */
  glue: boolean
}

export const NEUTRAL: Polish = { hp: 20, mudHz: 250, mudDb: 0, pocketHz: 2000, pocketDb: 0, glue: false }

export interface MixIn {
  guitar: Measure | null
  /** Per loop track, measured before its fader; null when it played nothing. */
  tracks: (Measure | null)[]
  /** The pads, measured before the Pads fader; null when no pad sounded. */
  pads: Measure | null
}

export interface MixPlan {
  /** New track faders (null: leave as is). */
  tracks: (number | null)[]
  loops: number
  pads: number | null
  polish: Polish
  /** Plain-words lines for the panel. */
  notes: string[]
}

// Ambient: the guitar leads, the loop bed sits a few dB under it, pads a bit further back.
const LOOPS_UNDER_GUITAR = 3
const PADS_UNDER_GUITAR = 6
const MAX_FADER = 1.5
const MIN_FADER = 0.1

const db = (g: number) => 20 * Math.log10(g)
const lin = (d: number) => Math.pow(10, d / 20)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Integrated loudness from short blocks of mean square (already K-weighted), with the BS.1770 gates: blocks below
 * −70 LUFS are dropped, then blocks more than 10 LU under the mean of the rest. Returns −Infinity for silence.
 */
export function gatedLoudness(blocks: number[]): number {
  const L = (ms: number) => -0.691 + 10 * Math.log10(ms)
  const abs = blocks.filter((ms) => ms > 0 && L(ms) > -70)
  if (!abs.length) return -Infinity
  const mean = abs.reduce((a, b) => a + b, 0) / abs.length
  const rel = abs.filter((ms) => L(ms) > L(mean) - 10)
  return L(rel.reduce((a, b) => a + b, 0) / rel.length)
}

/** Sums power in octave bands from an analyser's dB spectrum (bin width `hz`). */
export function octaveBands(spectrumDb: Float32Array, hz: number): number[] {
  return BANDS.map((c) => {
    const lo = Math.max(1, Math.floor(c / Math.SQRT2 / hz))
    const hi = Math.min(spectrumDb.length - 1, Math.ceil((c * Math.SQRT2) / hz))
    let p = 0
    for (let k = lo; k <= hi; k++) p += Math.pow(10, spectrumDb[k] / 10)
    return 10 * Math.log10(p + 1e-20)
  })
}

const powSum = (ms: Measure[]) =>
  BANDS.map((_, b) => 10 * Math.log10(ms.reduce((a, m) => a + Math.pow(10, m.bands[b] / 10), 0) + 1e-20))
const shape = (bands: number[]) => {
  const mean = 10 * Math.log10(bands.reduce((a, d) => a + Math.pow(10, d / 10), 0) / bands.length)
  return bands.map((d) => d - mean)
}
const hzText = (f: number) => (f >= 1000 ? `${f / 1000} kHz` : `${f} Hz`)
const dbText = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d).toFixed(1)} dB`

/** Works out the faders and the polish from the measurements. `cur` is what the faders are now. */
export function planMix(m: MixIn, cur: { tracks: number[]; loops: number; pads: number }): MixPlan | null {
  const live = m.tracks.map((t) => (t && Number.isFinite(t.lufs) ? t : null))
  const active = live.filter((t): t is Measure => !!t)
  const guitar = m.guitar && Number.isFinite(m.guitar.lufs) ? m.guitar : null
  const pads = m.pads && Number.isFinite(m.pads.lufs) ? m.pads : null
  if (!active.length && !(guitar && pads)) return null

  // The reference: the guitar when it played, else the loudest loop (so a loops-only mix keeps its level).
  const ref = guitar ? guitar.lufs : Math.max(...active.map((t) => t.lufs))
  const notes: string[] = []

  // Loops: their sum lands LOOPS_UNDER_GUITAR under the guitar, each layer an equal share.
  const per = ref - (guitar ? LOOPS_UNDER_GUITAR : 0) - 10 * Math.log10(Math.max(1, active.length))
  const want = live.map((t) => (t ? lin(per - t.lufs) : null))
  const top = Math.max(1, ...want.filter((g): g is number => g !== null))
  const loops = clamp(top / MAX_FADER, 1, MAX_FADER)
  const tracks = want.map((g) => (g === null ? null : Math.round(clamp(g / loops, MIN_FADER, MAX_FADER) * 100) / 100))
  tracks.forEach((v, i) => {
    if (v !== null && Math.abs(db(v) - db(cur.tracks[i] || 1e-4)) >= 0.5) notes.push(`Track ${i + 1} ${dbText(db(v) - db(cur.tracks[i] || 1e-4))}`)
  })
  if (Math.abs(db(loops) - db(cur.loops || 1e-4)) >= 0.5) notes.push(`Loops ${dbText(db(loops) - db(cur.loops || 1e-4))}`)

  // Pads (measured after their fader, so take it back out): PADS_UNDER_GUITAR under the reference.
  let padsOut: number | null = null
  if (pads) {
    const pre = pads.lufs - db(cur.pads || 1e-4)
    padsOut = Math.round(clamp(lin(ref - PADS_UNDER_GUITAR - pre), MIN_FADER, MAX_FADER) * 100) / 100
    if (Math.abs(db(padsOut) - db(cur.pads || 1e-4)) >= 0.5) notes.push(`Pads ${dbText(db(padsOut) - db(cur.pads || 1e-4))}`)
  }

  // Polish, from the loops' summed tone (as the faders now set it) against the guitar's.
  const polish: Polish = { ...NEUTRAL, glue: true }
  if (active.length) {
    const scaled = live.flatMap((t, i) => (t ? [{ lufs: t.lufs, bands: t.bands.map((d) => d + db((tracks[i] ?? 1) * loops)) }] : []))
    const lp = shape(powSum(scaled))
    // Low end: layered guitars build up rumble and boom under 120 Hz; cut harder when it's piling up.
    polish.hp = lp[0] > -3 || lp[1] > 3 ? 100 : 70
    // Mud: 250–500 Hz well above the rest of the loops.
    const mud = lp[2] >= lp[3] ? 2 : 3
    if (lp[mud] > 2) {
      polish.mudHz = BANDS[mud]
      polish.mudDb = -Math.round(clamp((lp[mud] - 2) * 0.6, 1, 4) * 2) / 2
      notes.push(`Loops ${dbText(polish.mudDb)} at ${hzText(polish.mudHz)} (layers piling up)`)
    }
    // Pocket: the band (500 Hz–4 kHz) where the guitar stands out most and the loops are also strong.
    if (guitar) {
      const gp = shape(guitar.bands)
      let best = -1
      let score = -Infinity
      for (let b = 3; b <= 6; b++) {
        const s = gp[b] + Math.min(0, lp[b] + 6)
        if (s > score) {
          score = s
          best = b
        }
      }
      if (best >= 0 && gp[best] > -3 && lp[best] > -12) {
        polish.pocketHz = BANDS[best]
        polish.pocketDb = lp[best] > -4 ? -3 : -2
        notes.push(`Loops ${dbText(polish.pocketDb)} at ${hzText(polish.pocketHz)} (room for the guitar)`)
      }
    }
    notes.push(`Low cut on the loops at ${polish.hp} Hz, soft glue on loops and pads`)
  }
  return { tracks, loops: Math.round(loops * 100) / 100, pads: padsOut, polish, notes }
}

// ---- Listening (browser only) ---------------------------------------------------------------------------------

interface Probe {
  nodes: AudioNode[]
  an: AnalyserNode
  blocks: number[]
  spec: number[] // summed power per band, over the loud blocks
  loud: number
}

/** K-weighting (BS.1770 pre-filter and RLB high-pass), close enough at 44.1–48 kHz with native biquads. */
function probe(ctx: BaseAudioContext, src: AudioNode): Probe {
  const shelf = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 1681, gain: 4 })
  const hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 38, Q: 0.5 })
  const an = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0 })
  src.connect(shelf)
  shelf.connect(hp).connect(an)
  return { nodes: [shelf, hp, an], an, blocks: [], spec: BANDS.map(() => 0), loud: 0 }
}

/**
 * Listens to the given sources for `sec` seconds and returns a measurement for each (null when it stayed silent).
 * `onProgress` gets 0–1. The probes are disconnected when it ends.
 */
export async function listen(ctx: BaseAudioContext, sources: (AudioNode | null)[], sec: number, onProgress?: (f: number) => void, signal?: AbortSignal): Promise<(Measure | null)[]> {
  const probes = sources.map((s) => (s ? probe(ctx, s) : null))
  const td = new Float32Array(4096)
  const fd = new Float32Array(2048)
  const hz = ctx.sampleRate / 4096
  const t0 = performance.now()
  try {
    await new Promise<void>((done, fail) => {
      const id = window.setInterval(() => {
        if (signal?.aborted) {
          window.clearInterval(id)
          fail(new DOMException('stopped', 'AbortError'))
          return
        }
        for (const p of probes) {
          if (!p) continue
          p.an.getFloatTimeDomainData(td)
          let s = 0
          for (let k = 0; k < td.length; k++) s += td[k] * td[k]
          const ms = s / td.length
          p.blocks.push(ms)
          if (ms > 1e-7) {
            p.an.getFloatFrequencyData(fd)
            octaveBands(fd, hz).forEach((d, b) => (p.spec[b] += Math.pow(10, d / 10)))
            p.loud++
          }
        }
        const f = (performance.now() - t0) / (sec * 1000)
        onProgress?.(Math.min(1, f))
        if (f >= 1) {
          window.clearInterval(id)
          done()
        }
      }, 90)
    })
  } finally {
    probes.forEach((p, i) => {
      if (!p) return
      try {
        sources[i]!.disconnect(p.nodes[0])
      } catch {
        /* already gone */
      }
      p.nodes.forEach((n) => n.disconnect())
    })
  }
  return probes.map((p) => {
    if (!p || !p.loud) return null
    const lufs = gatedLoudness(p.blocks)
    if (!Number.isFinite(lufs) || lufs < -60) return null
    return { lufs, bands: p.spec.map((s) => 10 * Math.log10(s / p.loud + 1e-20)) }
  })
}

const KEY = 'gig-automix'
export function loadPolish(): Polish | null {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Polish | null
    return o && typeof o.hp === 'number' ? { ...NEUTRAL, ...o } : null
  } catch {
    return null
  }
}
export function savePolish(p: Polish | null) {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify(p))
    else localStorage.removeItem(KEY)
  } catch {
    /* storage unavailable */
  }
}
