import { useId } from 'react'

/** The pick outline, in a 100 x 100 box (the same as in public/favicon.svg and mac/icon.svg). */
const PICK_PATH = 'M50 94C37 80 12 56 12 34 12 15 31 7 50 7S88 15 88 34C88 56 63 80 50 94Z'

/**
 * Fretwise's mark: a gold pick with an F cut into it. The F's two bars are frets, three strings run
 * down the pick, and the dot is a finger pressing a string between the frets.
 */
export function LogoMark({ size = 34, strings = true }: { size?: number; strings?: boolean }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ebca88" />
          <stop offset="1" stopColor="#c4944a" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <path d={PICK_PATH} />
        </clipPath>
      </defs>
      <path d={PICK_PATH} fill={`url(#${id}g)`} />
      {strings && (
        <g clipPath={`url(#${id}c)`} stroke="#1e1c19" strokeWidth="1.6" opacity="0.3">
          <line x1="57" y1="0" x2="57" y2="100" />
          <line x1="67" y1="0" x2="67" y2="100" />
          <line x1="77" y1="0" x2="77" y2="100" />
        </g>
      )}
      <g fill="none" stroke="#1e1c19" strokeLinecap="round" strokeLinejoin="round" strokeWidth="8">
        <path d="M40 74V28H70" />
        <path d="M44 48H63" />
      </g>
      <circle cx="57" cy="38" r="4.6" fill="#1e1c19" />
    </svg>
  )
}

/** The header logo: the mark and the name. */
export function Logo() {
  return (
    <div className="brand" role="img" aria-label="Fretwise">
      <LogoMark size={42} />
      <span className="brand-name" aria-hidden="true">
        Fretwise
      </span>
    </div>
  )
}
