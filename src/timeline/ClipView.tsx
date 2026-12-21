// One clip on a track: its waveform (every repeat drawn), name and drag handles.
import { memo, useEffect, useRef, useState } from 'react'
import { engine } from '../audio/engine'
import { beatSec, periodSec, sourceSec } from './model'
import type { Clip, Source } from './model'
import { bufferFor, peaksOf } from './sources'

const MAX_PX = 4000 // widest canvas: a longer clip is drawn coarser
const PER_SEC = 60 // slices of the waveform a second, at most MAX_SLICES
const MAX_SLICES = 24000

const cache = new WeakMap<AudioBuffer, Float32Array>()

function usePeaks(src: Source, bpm: number): Float32Array | null {
  const [p, setP] = useState<Float32Array | null>(null)
  // A drum beat's picture hardly changes with the tempo, but its sound is made anew: wait for the tempo to settle.
  useEffect(() => {
    let live = true
    const id = window.setTimeout(
      () => {
        void engine
          .ensureContext(false)
          .then((ctx) => bufferFor(ctx, src, bpm))
          .then((b) => {
            if (!live || !b) return
            let got = cache.get(b)
            if (!got) cache.set(b, (got = peaksOf(b, Math.min(MAX_SLICES, Math.max(32, Math.ceil(b.duration * PER_SEC))))))
            setP(got)
          })
      },
      src.kind === 'beat' ? 250 : 0,
    )
    return () => {
      live = false
      window.clearTimeout(id)
    }
  }, [src, bpm])
  return p
}

export type Grab = 'move' | 'start' | 'end'

interface Props {
  clip: Clip
  src: Source
  bpm: number
  pxPerBeat: number
  color: string
  selected: boolean
  missing: boolean
  onGrab: (ev: React.PointerEvent, id: string, how: Grab) => void
  onSelect: (id: string) => void
}

export const ClipView = memo(function ClipView({ clip, src, bpm, pxPerBeat, color, selected, missing, onGrab, onSelect }: Props) {
  const cv = useRef<HTMLCanvasElement>(null)
  const peaks = usePeaks(src, bpm)
  const w = Math.max(6, clip.len * pxPerBeat)

  useEffect(() => {
    const c = cv.current
    const g = c?.getContext('2d')
    if (!c || !g) return
    const px = Math.min(MAX_PX, Math.round(w * Math.min(2, window.devicePixelRatio || 1)))
    c.width = Math.max(1, px)
    c.height = 72
    g.clearRect(0, 0, c.width, c.height)
    if (!peaks) return
    const total = clip.len * beatSec(bpm)
    const sec = sourceSec(src, bpm)
    const p = periodSec(src, bpm)
    g.fillStyle = getComputedStyle(c).color
    for (let x = 0; x < c.width; x++) {
      let t = clip.offset + (x / c.width) * total
      if (clip.loop) t %= p
      if (t >= sec) continue
      const a = Math.floor((t / sec) * peaks.length)
      const z = Math.max(a + 1, Math.floor(((t + total / c.width) / sec) * peaks.length))
      let m = 0
      for (let i = a; i < z && i < peaks.length; i++) m = Math.max(m, peaks[i])
      const h = Math.max(1, Math.sqrt(Math.min(1, m * clip.gain)) * c.height)
      g.fillRect(x, (c.height - h) / 2, 1, h)
    }
    // A thin gap where the loop starts again.
    if (clip.loop)
      for (let t = p - clip.offset; t < total - 1e-3; t += p) if (t > 1e-3) g.clearRect(Math.round((t / total) * c.width) - 1, 0, 2, c.height)
  }, [peaks, w, clip, src, bpm])

  const fade = (sec: number) => Math.min(w / 2, (sec / beatSec(bpm)) * pxPerBeat)
  return (
    <div
      className={`tl-clip ${selected ? 'sel' : ''} ${missing ? 'missing' : ''}`}
      style={{ left: clip.start * pxPerBeat, width: w, ['--trk' as string]: color }}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${src.name}, bar ${Math.floor(clip.start / 4) + 1}`}
      onFocus={() => onSelect(clip.id)}
      onPointerDown={(ev) => onGrab(ev, clip.id, 'move')}
    >
      <canvas ref={cv} aria-hidden />
      {clip.fadeIn > 0 && <i className="tl-fade in" style={{ width: fade(clip.fadeIn) }} />}
      {clip.fadeOut > 0 && <i className="tl-fade out" style={{ width: fade(clip.fadeOut) }} />}
      <span className="tl-clip-name">
        {clip.loop ? '⟳ ' : ''}
        {src.name}
        {missing ? ' (sound missing)' : ''}
      </span>
      <span className="tl-edge start" onPointerDown={(ev) => onGrab(ev, clip.id, 'start')} />
      <span className="tl-edge end" onPointerDown={(ev) => onGrab(ev, clip.id, 'end')} />
    </div>
  )
})
