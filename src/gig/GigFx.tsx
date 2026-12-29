// Theme effects for the Gig tab: full-window canvases drawn by workers on OffscreenCanvases, so drawing never
// runs on the main thread.
//  - Behind the panels, every theme has a 3D scene (fx3d/sceneWorker.ts with fx3d/scenes.ts, three.js). A
//    computer too slow for it gets the flat shader scene (fx/shaderWorker.ts with fx/shaders.ts), and one
//    without WebGL2 the older 2D scene (fx/auroraWorker, spaceWorker, stageWorker).
//  - In front, Christmas keeps its snow and string of lights (fx/fxWorker.ts).
// This side only tells the workers the window size, where the lights hang (under the app's top bar) and the
// music's level, ten times a second.
import { useEffect, useRef } from 'react'
import { engine } from '../audio/engine'
import { gigBus } from './bus'
import { report } from '../diag/clientLog'
import type { ThemeId } from './themes'

type Layer = '3d' | 'shader' | '2d' | 'snow'

// Each worker named in full, so the bundler finds it. The name tells shared workers which scene to draw.
function makeWorker(layer: Layer, scene: ThemeId): Worker | null {
  if (layer === '3d') return new Worker(new URL('./fx3d/sceneWorker.ts', import.meta.url), { type: 'module', name: scene })
  if (layer === 'shader') return new Worker(new URL('./fx/shaderWorker.ts', import.meta.url), { type: 'module', name: scene })
  if (layer === 'snow') return new Worker(new URL('./fx/fxWorker.ts', import.meta.url), { type: 'module' })
  if (scene === 'xmas') return null // its sky is the CSS gradient
  if (scene === 'scifi') return new Worker(new URL('./fx/spaceWorker.ts', import.meta.url), { type: 'module' })
  if (scene === 'ambient') return new Worker(new URL('./fx/auroraWorker.ts', import.meta.url), { type: 'module' })
  return new Worker(new URL('./fx/stageWorker.ts', import.meta.url), { type: 'module', name: scene })
}

export function GigFx({ scene }: { scene: ThemeId }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = ref.current
    if (!host || !('transferControlToOffscreen' in document.createElement('canvas'))) {
      report('gig-fx', `no OffscreenCanvas in this browser: no ${scene} effects`)
      return
    }
    // Sharp enough, and no more.
    const dpr = () => Math.min(1.5, window.devicePixelRatio || 1)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const live: { layer: Layer; worker: Worker; cv: HTMLCanvasElement }[] = []
    const send = (m: unknown) => live.forEach((l) => l.worker.postMessage(m))
    let top = -1

    const start = (layer: Layer) => {
      const worker = makeWorker(layer, scene)
      if (!worker) return
      // A new canvas each time: a canvas handed to a worker can't be handed over again.
      const cv = document.createElement('canvas')
      cv.className = layer === 'snow' ? 'gig-fx' : 'gig-fx behind'
      // The shader draws at part resolution; the browser scales it up smoothly.
      if (layer === 'shader') cv.classList.add('soft')
      if (layer === '3d') cv.classList.add('fade')
      host.appendChild(cv)
      const entry = { layer, worker, cv }
      live.push(entry)
      const tag = layer === 'snow' ? 'xmas' : layer === '3d' ? `${scene} (3D)` : layer === 'shader' ? `${scene} (GPU)` : scene
      worker.onerror = (e) => report('gig-fx', `${tag} worker failed: ${e.message || 'no message'} ${e.filename ?? ''}:${e.lineno ?? ''}`)
      worker.onmessageerror = () => report('gig-fx', `${tag} worker message error`)
      worker.onmessage = (e: MessageEvent<{ type: string; n?: number; err?: string; scale?: number; px?: number; fps?: number; draws?: number; loadMs?: number; settled?: boolean }>) => {
        const d = e.data
        if (d?.type === 'drawn') report('gig-fx', `${tag}: drawing ${d.n} frames in the first 2 s${d.px ? ` at ${(d.px / 1e6).toFixed(2)} MP` : ''}`)
        else if (d?.type === 'speed') report('gig-fx', `${tag}: ${d.settled ? 'settled at' : 'started at'} ${d.fps} fps, ${((d.px ?? 0) / 1e6).toFixed(2)} MP, ${d.draws} draws, ready in ${d.loadMs} ms`)
        else if (d?.type === 'error') report('gig-fx', `${tag} worker error: ${d.err}`)
        else if (d?.type === 'shown') cv.classList.add('on')
        else if (d?.type === 'nogl' || d?.type === 'slow') {
          const next = layer === '3d' ? 'shader' : '2d'
          report('gig-fx', `${tag}: ${d.type === 'slow' ? 'too slow' : 'no WebGL2'} here, using the ${next} scene`)
          worker.terminate()
          cv.remove()
          live.splice(live.indexOf(entry), 1)
          start(next)
        }
      }
      const off = cv.transferControlToOffscreen()
      worker.postMessage({ type: 'init', canvas: off, w: window.innerWidth, h: window.innerHeight, dpr: dpr(), still }, [off])
      if (top >= 0) worker.postMessage({ type: 'top', y: top })
    }

    start('3d')
    if (scene === 'xmas') start('snow')

    const place = () => {
      const bar = document.querySelector('.topbar')
      const y = Math.max(0, Math.round(bar ? bar.getBoundingClientRect().bottom : 0))
      if (y !== top) {
        top = y
        send({ type: 'top', y })
      }
    }
    place()
    // The top bar changes height when fonts load or it wraps to two rows.
    const bar = document.querySelector('.topbar')
    const ro = bar ? new ResizeObserver(place) : null
    if (bar) ro!.observe(bar)
    const onResize = () => {
      send({ type: 'size', w: window.innerWidth, h: window.innerHeight, dpr: dpr() })
      place()
    }
    const onVis = () => send({ type: 'pause', on: document.hidden })
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', place, { passive: true })
    document.addEventListener('visibilitychange', onVis)

    // The music's level (guitar, loops and pads), for the scenes to pulse with.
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
      send({ type: 'level', v: Math.max(0, Math.min(1, (db + 45) / 33)) })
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
      for (const l of live) {
        l.worker.terminate()
        l.cv.remove()
      }
    }
  }, [scene])

  return <div ref={ref} aria-hidden="true" />
}
