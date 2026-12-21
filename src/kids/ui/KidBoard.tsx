// Kids mode fretboard: the first four frets, big and bright, a colour for each string. Thin string on top, as in the
// rest of the app and in tab. Without a guitar the spots are tapped.
import type { KidNote } from '../lessons'
import { STRING_LETTERS } from '../lessons'

export interface Spot extends KidNote {
  look: 'now' | 'next' | 'done' | 'hold'
  finger?: number
}

const W = 900
const H = 340
const NUT = 150
const FRET = 180
const TOP = 34
const GAP = 52
const y = (s: number) => TOP + (5 - s) * GAP
const x = (f: number) => (f === 0 ? NUT - 48 : NUT + (f - 0.38) * FRET)

export function KidBoard({ spots, mute = [], onTap }: { spots: Spot[]; mute?: number[]; onTap?: (s: number, f: number) => void }) {
  return (
    <svg className="kd-board" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The guitar neck">
      <rect x={NUT} y={TOP - 24} width={W - NUT - 6} height={GAP * 5 + 48} rx="10" className="kd-wood" />
      <circle cx={NUT + 2.5 * FRET} cy={y(2.5)} r="11" className="kd-inlay" />
      {[1, 2, 3, 4].map((f) => (
        <g key={f}>
          <path d={`M${NUT + f * FRET} ${TOP - 24}v${GAP * 5 + 48}`} className="kd-fret" />
          <text x={NUT + (f - 0.5) * FRET} y={H - 4} textAnchor="middle" className="kd-fret-n">
            {f}
          </text>
        </g>
      ))}
      <path d={`M${NUT} ${TOP - 24}v${GAP * 5 + 48}`} className="kd-nut" />
      {STRING_LETTERS.map((n, s) => (
        <g key={s} className={`kd-string s${s}${mute.includes(s) ? ' mute' : ''}`}>
          <path d={`M${NUT - 84} ${y(s)}H${W - 6}`} strokeWidth={2.5 + (5 - s) * 1.3} />
          <text x="34" y={y(s) + 10} textAnchor="middle">
            {n}
          </text>
        </g>
      ))}
      {spots.map((p, i) => (
        <g key={`${i}-${p.s}-${p.f}-${p.look}`} className={`kd-spot ${p.look} s${p.s}`}>
          {p.look === 'now' && <circle className="kd-ring" cx={x(p.f)} cy={y(p.s)} r="26" />}
          <circle cx={x(p.f)} cy={y(p.s)} r={p.look === 'next' ? 13 : 24} />
          {p.look !== 'next' && (
            <text x={x(p.f)} y={y(p.s) + 10} textAnchor="middle">
              {p.look === 'done' ? '✓' : p.f === 0 ? '○' : (p.finger ?? p.f)}
            </text>
          )}
        </g>
      ))}
      {onTap &&
        STRING_LETTERS.map((n, s) =>
          [0, 1, 2, 3, 4].map((f) => (
            <rect
              key={`${s}-${f}`}
              className="kd-tapzone"
              x={f === 0 ? 0 : NUT + (f - 1) * FRET}
              y={y(s) - GAP / 2}
              width={f === 0 ? NUT : FRET}
              height={GAP}
              role="button"
              aria-label={f === 0 ? `${n} string` : `${n} string, fret ${f}`}
              onPointerDown={() => onTap(s, f)}
            />
          )),
        )}
    </svg>
  )
}
