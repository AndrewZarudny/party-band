// The 3D neck behind the Jam tab (drawn in neckWorker.ts). This side only passes on what it should show: the
// chord, the beat, the notes you play, how loud you are, the theme, and where the stage is as the page scrolls.
import { useCallback, useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { engine } from '../audio/engine'
import { useNoteOn } from '../audio/hooks'
import { report } from '../diag/clientLog'
import { nearestPosition } from '../music/theory'
import type { Chord } from '../music/theory'
import { onThemeChange } from '../theme'
import type { NeckMsg } from './neck'

const isLight = () => getComputedStyle(document.documentElement).colorScheme === 'light'

interface Props {
  /** The part of the page the neck sits behind. */
  stage: RefObject<HTMLElement | null>
  chord: Chord | null
  next: Chord | null
  /** The frets of the position being played. */
  lo: number
  hi: number
  /** The beat within the chord while the band plays, else null. */
  beat: number | null
  /** Changes with every chord, so two of the same chord in a row still strum twice. */
  bar: number
  /** The scene can't run here (no WebGL): the page goes back to its plain look. */
  onFail: () => void
}

export function JamScene({ stage, chord, next, lo, hi, beat, bar, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const worker = useRef<Worker | null>(null)
  const send = useCallback((m: NeckMsg) => worker.current?.postMessage(m), [])
  const fail = useRef(onFail)
  useEffect(() => {
    fail.current = onFail
  }, [onFail])

  useEffect(() => {
    const el = host.current
    // A new canvas each time: one handed to a worker can't be handed over again.
    const cv = document.createElement('canvas')
    if (!el || !('transferControlToOffscreen' in cv)) {
      report('jam-3d', 'no OffscreenCanvas in this browser')
      fail.current()
      return
    }
    cv.className = 'jam-3d'
    el.appendChild(cv)
    const w = new Worker(new URL('./neckWorker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    w.onerror = (e) => {
      report('jam-3d', `worker failed: ${e.message || 'no message'} ${e.filename ?? ''}:${e.lineno ?? ''}`)
      fail.current()
    }
    w.onmessage = (e: MessageEvent<{ type: string; fps?: number; px?: number; err?: string }>) => {
      const d = e.data
      if (d.type === 'drawn') report('jam-3d', `${d.fps} fps at ${((d.px ?? 0) / 1e6).toFixed(2)} MP`)
      else if (d.type === 'shown') cv.classList.add('on')
      else if (d.type === 'error') report('jam-3d', `error: ${d.err}`)
      else if (d.type === 'nogl') {
        report('jam-3d', 'no WebGL here')
        fail.current()
      }
    }
    const size = () => ({ w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 })
    const canvas = cv.transferControlToOffscreen()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    w.postMessage({ type: 'init', canvas, ...size(), still, light: isLight() } satisfies NeckMsg, [canvas])

    const place = () => {
      const r = stage.current?.getBoundingClientRect()
      if (r) send({ type: 'focus', y: (r.top + r.height * 0.55) / window.innerHeight })
    }
    place()
    const scroller = stage.current?.closest('.jam-mode')
    scroller?.addEventListener('scroll', place, { passive: true })
    // Anything above the stage that opens or closes moves it.
    const ro = new ResizeObserver(place)
    for (const c of scroller?.children ?? []) ro.observe(c)
    const onResize = () => {
      send({ type: 'size', ...size() })
      place()
    }
    const onVis = () => send({ type: 'pause', on: document.hidden })
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', onVis)
    const offTheme = onThemeChange(() => send({ type: 'theme', light: isLight() }))

    // How loud the guitar is, ten times a second, once it's connected.
    let an: AnalyserNode | null = null
    let from: AudioNode | null = null
    const buf = new Float32Array(1024)
    const timer = window.setInterval(() => {
      const out = engine.output
      if (out !== from) {
        if (from && an) from.disconnect(an)
        from = out ?? null
        an = out ? out.context.createAnalyser() : null
        if (an) {
          an.fftSize = 1024
          out!.connect(an)
        }
      }
      if (!an || document.hidden) return
      an.getFloatTimeDomainData(buf)
      let s = 0
      for (const v of buf) s += v * v
      send({ type: 'level', v: (10 * Math.log10(s / buf.length + 1e-12) + 45) / 33 })
    }, 100)

    return () => {
      window.clearInterval(timer)
      if (from && an)
        try {
          from.disconnect(an)
        } catch {
          /* already gone */
        }
      scroller?.removeEventListener('scroll', place)
      ro.disconnect()
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVis)
      offTheme()
      w.terminate()
      worker.current = null
      cv.remove()
    }
  }, [send, stage])

  const tones = chord?.tones.join() ?? ''
  const nextTones = next?.tones.join() ?? ''
  const root = chord?.root ?? 0
  useEffect(() => {
    const list = (s: string) => (s ? s.split(',').map(Number) : [])
    send({ type: 'chord', tones: list(tones), root, next: list(nextTones), lo, hi })
  }, [send, tones, root, nextTones, lo, hi])

  useEffect(() => {
    if (beat !== null) send({ type: 'beat', strong: beat === 0 })
  }, [send, beat, bar])

  useNoteOn(
    useCallback(
      (midi: number) => {
        const p = nearestPosition(midi, lo + 2)
        if (p) send({ type: 'note', string: p.string, fret: p.fret })
      },
      [send, lo],
    ),
  )

  return <div ref={host} className="jam-3d-host" aria-hidden="true" />
}
