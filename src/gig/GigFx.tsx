// Theme effects for the Gig tab: a full-window canvas drawn by a worker on an OffscreenCanvas, so drawing never
// runs on the main thread. Christmas (fx/fxWorker.ts) snows over the panels; Ambient (fx/auroraWorker.ts),
// Sci-fi (fx/spaceWorker.ts) and the stage themes (fx/stageWorker.ts) draw a sky behind them. This side only tells the worker the window size,
// where the lights hang (under the app's top bar) and the music's level, ten times a second.
import { useEffect, useRef } from 'react'
import { engine } from '../audio/engine'
import { gigBus } from './bus'
import { report } from '../diag/clientLog'
import type { ThemeId } from './themes'

// Each worker named in full, so the bundler finds it.
const makeWorker = (scene: ThemeId) =>
  scene === 'xmas'
    ? new Worker(new URL('./fx/fxWorker.ts', import.meta.url), { type: 'module' })
    : scene === 'scifi'
      ? new Worker(new URL('./fx/spaceWorker.ts', import.meta.url), { type: 'module' })
      : scene === 'ambient'
        ? new Worker(new URL('./fx/auroraWorker.ts', import.meta.url), { type: 'module' })
        : // Jazz, Blues, Alternative rock, Pop and Party share one worker; its name picks the scene.
          new Worker(new URL('./fx/stageWorker.ts', import.meta.url), { type: 'module', name: scene })

export function GigFx({ scene }: { scene: ThemeId }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = ref.current
    // A new canvas each time: a canvas handed to a worker can't be handed over again (React runs effects twice
    // in development, and the effect runs again after the effects are switched off and on).
    const cv = document.createElement('canvas')
    if (!host || !('transferControlToOffscreen' in cv)) {
      report('gig-fx', `no OffscreenCanvas in this browser: no ${scene} effects`)
      return
    }
    cv.className = scene === 'xmas' ? 'gig-fx' : 'gig-fx behind'
    host.appendChild(cv)
    const worker = makeWorker(scene)
    worker.onerror = (e) => report('gig-fx', `worker failed: ${e.message || 'no message'} ${e.filename ?? ''}:${e.lineno ?? ''}`)
    worker.onmessageerror = () => report('gig-fx', 'worker message error')
    worker.onmessage = (e: MessageEvent<{ type: string; n?: number; err?: string }>) => {
      if (e.data?.type === 'drawn') report('gig-fx', `${scene}: drawing ${e.data.n} frames in the first 2 s`)
      else if (e.data?.type === 'error') report('gig-fx', `worker error: ${e.data.err}`)
    }
    const off = cv.transferControlToOffscreen()
    // Sharp enough, and no more: past 1.5× the snow costs more than it shows.
    const dpr = () => Math.min(1.5, window.devicePixelRatio || 1)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    worker.postMessage({ type: 'init', canvas: off, w: window.innerWidth, h: window.innerHeight, dpr: dpr(), still }, [off])

    let top = -1
    const place = () => {
      const bar = document.querySelector('.topbar')
      const y = Math.max(0, Math.round(bar ? bar.getBoundingClientRect().bottom : 0))
      if (y !== top) {
        top = y
        worker.postMessage({ type: 'top', y })
      }
    }
    place()
    // The top bar changes height when fonts load or it wraps to two rows.
    const bar = document.querySelector('.topbar')
    const ro = bar ? new ResizeObserver(place) : null
    if (bar) ro!.observe(bar)
    const onResize = () => {
      worker.postMessage({ type: 'size', w: window.innerWidth, h: window.innerHeight, dpr: dpr() })
      place()
    }
    const onVis = () => worker.postMessage({ type: 'pause', on: document.hidden })
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', place, { passive: true })
    document.addEventListener('visibilitychange', onVis)

    // The music's level (guitar, loops and pads), for the lights to pulse with.
    let an: AnalyserNode | null = null
    let from: AudioNode[] = []
    let alive = true
    const buf = new Float32Array(1024)
    void gigBus().then((b) => {
      if (!alive) return
      an = b.ctx.createAnalyser()
      an.fftSize = 1024
      from = [b.mix, ...(engine.output ? [engine.output] : [])]
      for (const n of from) n.connect(an)
    })
    const timer = window.setInterval(() => {
      if (!an) return
      an.getFloatTimeDomainData(buf)
      let s = 0
      for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]
      const db = 10 * Math.log10(s / buf.length + 1e-12)
      // −45 dB and below is dark, −12 dB is full.
      worker.postMessage({ type: 'level', v: Math.max(0, Math.min(1, (db + 45) / 33)) })
    }, 100)

    return () => {
      alive = false
      ro?.disconnect()
      window.clearInterval(timer)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', place)
      document.removeEventListener('visibilitychange', onVis)
      for (const n of from)
        try {
          n.disconnect(an!)
        } catch {
          /* already gone */
        }
      worker.terminate()
      cv.remove()
    }
  }, [scene])

  return <div ref={ref} aria-hidden="true" />
}
