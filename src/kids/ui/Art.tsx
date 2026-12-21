// Kids mode drawings: Pick the mascot, the guitar with its parts, the hand with finger numbers.
import type { Art, GuitarPart } from '../lessons'

export type Mood = 'happy' | 'wow' | 'listen'

/** Pick: a gold guitar pick with a face and a space helmet. */
export function Pick({ mood = 'happy', size = 110 }: { mood?: Mood; size?: number }) {
  return (
    <svg className={`kd-pick ${mood}`} viewBox="0 0 120 130" width={size} height={(size * 130) / 120} aria-hidden>
      <path className="kd-pick-body" d="M60 122C48 122 10 62 10 36 10 14 34 8 60 8s50 6 50 28c0 26-38 86-50 86Z" />
      <path d="M24 34c2-10 16-14 30-15" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="5" strokeLinecap="round" />
      <g className="kd-pick-eyes">
        <ellipse cx="42" cy="46" rx="9" ry={mood === 'wow' ? 12 : 10} fill="#fff" />
        <ellipse cx="78" cy="46" rx="9" ry={mood === 'wow' ? 12 : 10} fill="#fff" />
        <circle cx={mood === 'listen' ? 46 : 43} cy="48" r="5" fill="#2b1d4f" />
        <circle cx={mood === 'listen' ? 82 : 77} cy="48" r="5" fill="#2b1d4f" />
      </g>
      {mood === 'wow' ? (
        <ellipse cx="60" cy="76" rx="9" ry="11" fill="#7a2e1d" />
      ) : mood === 'listen' ? (
        <path d="M52 74h16" stroke="#7a2e1d" strokeWidth="5" strokeLinecap="round" />
      ) : (
        <path d="M44 68c6 14 26 14 32 0Z" fill="#7a2e1d" stroke="#7a2e1d" strokeWidth="3" strokeLinejoin="round" />
      )}
      <circle cx="28" cy="62" r="6" fill="#ff8a5b" opacity=".6" />
      <circle cx="92" cy="62" r="6" fill="#ff8a5b" opacity=".6" />
    </svg>
  )
}

const PART_NAME: Record<GuitarPart, string> = { head: 'Head', neck: 'Neck', body: 'Body', strings: 'Strings' }

/** The guitar, lying as the player sees it in a picture. With `onPart` each part is a button. */
export function GuitarArt({ onPart, right, wrong, names }: { onPart?: (p: GuitarPart) => void; right?: GuitarPart; wrong?: GuitarPart; names?: boolean }) {
  const cls = (p: GuitarPart) => `kd-part${onPart ? ' tap' : ''}${right === p ? ' right' : ''}${wrong === p ? ' wrong' : ''}`
  const tap = (p: GuitarPart) =>
    onPart
      ? {
          role: 'button',
          tabIndex: 0,
          'aria-label': PART_NAME[p],
          onClick: () => onPart(p),
          onKeyDown: (ev: React.KeyboardEvent) => {
            if (ev.key !== 'Enter' && ev.key !== ' ') return
            ev.preventDefault()
            onPart(p)
          },
        }
      : {}
  return (
    <svg className="kd-guitar" viewBox="0 0 640 230" role={onPart ? 'group' : 'img'} aria-label="A guitar">
      <g className={cls('body')} {...tap('body')}>
        <path className="fill" d="M392 116c0-44 22-66 52-62 22 3 28 14 48 12 30-3 44-34 86-26 38 8 50 42 50 76s-12 68-50 76c-42 8-56-23-86-26-20-2-26 9-48 12-30 4-52-18-52-62Z" fill="#ff5d73" stroke="#fff" strokeWidth="5" />
        <circle cx="470" cy="116" r="24" fill="#5a1530" />
        <rect x="560" y="88" width="16" height="56" rx="5" fill="#5a1530" />
      </g>
      <g className={cls('neck')} {...tap('neck')}>
        <rect className="fill" x="118" y="96" width="330" height="40" rx="4" fill="#a86a3d" stroke="#fff" strokeWidth="5" />
        {[160, 200, 238, 274, 308, 340, 370, 398, 424].map((x) => (
          <path key={x} d={`M${x} 99v34`} stroke="#f4e3c3" strokeWidth="3" />
        ))}
      </g>
      <g className={cls('head')} {...tap('head')}>
        <path className="fill" d="M120 92 34 80c-14-2-18 8-14 18l6 18-6 18c-4 10 0 20 14 18l86-12Z" fill="#ffb703" stroke="#fff" strokeWidth="5" strokeLinejoin="round" />
        {[46, 72, 98].map((x) => (
          <g key={x} fill="#5a3a12">
            <circle cx={x} cy="72" r="8" />
            <circle cx={x} cy="160" r="8" />
          </g>
        ))}
      </g>
      <g pointerEvents="none" stroke="#fff7e6" strokeWidth="1.6">
        {[102, 108, 113, 119, 124, 130].map((y) => (
          <path key={y} d={`M116 ${y}H566`} />
        ))}
      </g>
      {names && (
        <g className="kd-part-names" textAnchor="middle" pointerEvents="none">
          <text x="70" y="208">
            head
          </text>
          <text x="280" y="180">
            neck
          </text>
          <text x="508" y="222">
            body
          </text>
        </g>
      )}
    </svg>
  )
}

const TIPS: [number, number][] = [
  [76, 58],
  [118, 34],
  [162, 44],
  [204, 82],
]

/** The left hand, palm away, as the player sees it on the neck: 1 is the pointing finger. */
export function HandArt({ onFinger, right, wrong }: { onFinger?: (n: number) => void; right?: number; wrong?: number }) {
  return (
    <svg className="kd-hand" viewBox="0 0 270 270" role={onFinger ? 'group' : 'img'} aria-label="A hand with finger numbers">
      <g fill="#ffcf9f" stroke="#c98352" strokeWidth="4" strokeLinejoin="round">
        <rect x="58" y="40" width="36" height="130" rx="18" />
        <rect x="100" y="16" width="36" height="150" rx="18" />
        <rect x="144" y="26" width="36" height="140" rx="18" />
        <rect x="188" y="66" width="32" height="110" rx="16" />
        <path d="M58 150c-14-10-30-24-40-20-10 5-8 18 2 28 18 20 30 44 48 66 14 18 34 30 70 30 52 0 82-30 82-90v-14c0-6-162-6-162 0Z" />
      </g>
      <path d="M60 148h158v22H60Z" fill="#ffcf9f" />
      {TIPS.map(([x, y], i) => {
        const n = i + 1
        return (
          <g
            key={n}
            className={`kd-tip f${n}${onFinger ? ' tap' : ''}${right === n ? ' right' : ''}${wrong === n ? ' wrong' : ''}`}
            {...(onFinger
              ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': `Finger ${n}`,
                  onClick: () => onFinger(n),
                  onKeyDown: (ev: React.KeyboardEvent) => {
                    if (ev.key !== 'Enter' && ev.key !== ' ') return
                    ev.preventDefault()
                    onFinger(n)
                  },
                }
              : {})}
          >
            {onFinger && <rect x={x - 20} y={y - 24} width="40" height="130" fill="transparent" />}
            <circle cx={x} cy={y} r="17" />
            {!onFinger && (
              <text x={x} y={y + 7} textAnchor="middle">
                {n}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

/** Where to press: right behind the metal line, not on it and not in the middle. */
function PressArt() {
  return (
    <svg className="kd-press" viewBox="0 0 460 200" role="img" aria-label="Press the string right behind the metal line">
      <rect x="20" y="50" width="420" height="90" rx="8" fill="#a86a3d" />
      {[40, 230, 420].map((x) => (
        <path key={x} d={`M${x} 46v98`} stroke="#f4e3c3" strokeWidth="8" strokeLinecap="round" />
      ))}
      <path d="M20 95H440" stroke="#fff7e6" strokeWidth="4" />
      <circle cx="198" cy="95" r="22" fill="#06d6a0" stroke="#fff" strokeWidth="5" />
      <text x="198" y="103" textAnchor="middle" className="kd-press-n">
        1
      </text>
      <path d="M198 24v34M186 46l12 14 12-14" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <text x="198" y="182" textAnchor="middle" className="kd-press-t">
        press here
      </text>
      <text x="336" y="30" textAnchor="middle" className="kd-press-t">
        metal line
      </text>
      <path d="M290 32c-30 0-52 4-57 12" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

function StringsArt() {
  return (
    <svg className="kd-strings-art" viewBox="0 0 460 210" role="img" aria-label="Six strings, from thin to thick">
      {['E', 'B', 'G', 'D', 'A', 'E'].map((n, i) => (
        <g key={i} className={`s${5 - i}`}>
          <path d={`M60 ${25 + i * 32}H400`} strokeWidth={2 + i * 1.6} />
          <text x="34" y={33 + i * 32} textAnchor="middle">
            {n}
          </text>
        </g>
      ))}
      <text x="430" y="34" textAnchor="middle" fontSize="28">
        🐭
      </text>
      <text x="430" y="196" textAnchor="middle" fontSize="28">
        🐻
      </text>
    </svg>
  )
}

export function StepArt({ art }: { art: Art }) {
  if (art === 'guitar') return <GuitarArt names />
  if (art === 'hand') return <HandArt />
  if (art === 'press') return <PressArt />
  if (art === 'strings') return <StringsArt />
  return (
    <div className="kd-rocket" aria-hidden>
      🚀
    </div>
  )
}
