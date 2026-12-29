import type { ReactNode } from 'react'
import type { Instrument } from '../music/band'

/** Fretwise's own line icons: a 24 x 24 box, drawn in the colour of the text beside them. */
const ICONS = {
  // Headstock to body, up and to the right.
  guitar: (
    <>
      <path d="M11.6 9.2 19 1.8l3.2 3.2-7.4 7.4" />
      <path d="M12.9 7.9c-1.5-1.1-3.6-1-4.9.4-.8.8-.9 1.9-1.9 2.5-1 .5-2 .6-2.9 1.5-2 2-1.7 5 .5 7.9 2.9 2.2 5.9 2.5 7.9.5.9-.9 1-1.9 1.5-2.9.6-1 1.7-1.1 2.5-1.9 1.4-1.3 1.5-3.4.4-4.9" />
      <circle cx="9.8" cy="14.2" r="1.9" />
      <path d="m5.8 16.2 2 2" />
    </>
  ),
  bass: (
    <>
      <path d="M12 9 20 1l3 3-8 8" />
      <path d="M13.2 7.8C11 7.5 10.5 5.5 8.5 6.7c-1.8 1.1-.8 3-2.2 4.2-1.1.9-2.5.8-3.5 1.9-1.9 2.2-1.2 5 .9 7 2 2.1 4.8 2.8 7 .9 1.1-1 1-2.4 1.9-3.5 1.2-1.4 3.1-.4 4.2-2.2 1.2-2-.8-2.5-1.1-4.7" />
      <path d="m8.2 12.2 3.6 3.6M5.8 16.2l2 2" />
    </>
  ),
  keys: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="2" />
      <path d="M8.8 13v6M15.2 13v6" />
      <path d="M7.3 5v8h3V5M13.7 5v8h3V5" fill="currentColor" />
    </>
  ),
  drums: (
    <>
      <ellipse cx="12" cy="10" rx="9" ry="3.6" />
      <path d="M3 10v7c0 2 4 3.6 9 3.6s9-1.6 9-3.6v-7M8 13.3v7M16 13.3v7M10.5 9 4 2.5M13.5 9 20 2.5" />
    </>
  ),
  mic: (
    <>
      <rect x="8.5" y="2" width="7" height="12.5" rx="3.5" />
      <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22M8.5 22h7" />
    </>
  ),
  play: <path d="M7 4.2v15.6a.8.8 0 0 0 1.2.7l12.3-7.8a.8.8 0 0 0 0-1.4L8.2 3.5a.8.8 0 0 0-1.2.7Z" fill="currentColor" stroke="none" />,
  stop: <rect x="5" y="5" width="14" height="14" rx="2.2" fill="currentColor" stroke="none" />,
  pause: <path d="M7.5 5v14M16.5 5v14" strokeWidth="4" />,
  record: <circle cx="12" cy="12" r="7" fill="currentColor" stroke="none" />,
  rewind: (
    <>
      <path d="M5.5 5v14" strokeWidth="2.6" />
      <path d="M19.5 4.9v14.2a.7.7 0 0 1-1.1.6L8.3 12.6a.7.7 0 0 1 0-1.2l10.1-7.1a.7.7 0 0 1 1.1.6Z" fill="currentColor" stroke="none" />
    </>
  ),
  loop: <path d="m17 2 4 4-4 4M3 11.5V10a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 12.5V14a4 4 0 0 1-4 4H3" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7" />
      <path d="m21 21-5.5-5.5" />
    </>
  ),
  upload: <path d="M12 15.5V3.5M7 8l5-5 5 5M3.5 15v3.5a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V15" />,
  live: (
    <>
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <path d="M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.6 19.4a10.5 10.5 0 0 1 0-14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8" />
    </>
  ),
  volume: <path d="M11 4.5 6.3 8.5H3v7h3.3l4.7 4ZM15 9a4.2 4.2 0 0 1 0 6M18 6a8.5 8.5 0 0 1 0 12" />,
  mute: <path d="M11 4.5 6.3 8.5H3v7h3.3l4.7 4ZM16 9.5l5 5M21 9.5l-5 5" />,
  headphones: <path d="M3.5 17v-4.5a8.5 8.5 0 0 1 17 0V17M3.5 14.5h2a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19ZM20.5 14.5h-2a1.5 1.5 0 0 0-1.5 1.5v3a1.5 1.5 0 0 0 1.5 1.5h.5a1.5 1.5 0 0 0 1.5-1.5Z" />,
  music: (
    <>
      <path d="M9 18V5l11-2.5V15.5" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="15.5" r="3" />
    </>
  ),
  tab: (
    <>
      <path d="M2.5 5h19M2.5 12h4M12 12h9.5M2.5 19h10M18 19h3.5" />
      <circle cx="9.3" cy="12" r="2.2" />
      <circle cx="15.3" cy="19" r="2.2" />
    </>
  ),
  page: <path d="M6 2.5h8.5L19 7v14.5H6ZM14 2.5V7.5h5M9.5 12h6M9.5 16h6" />,
  book: <path d="M12 6.5C10 4.8 7 4 2.5 4v14.5c4.5 0 7.5.8 9.5 2.5 2-1.7 5-2.5 9.5-2.5V4c-4.5 0-7.5.8-9.5 2.5ZM12 6.5V21" />,
  clipboard: <path d="M8.5 4.5h-3V21.5h13V4.5h-3M8.5 2.5h7V7h-7Z" />,
  pencil: <path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19ZM14 6.5l3.5 3.5" />,
  sparkles: <path d="M10 3.5 12 9l5.5 2-5.5 2-2 5.5L8 13l-5.5-2L8 9ZM19 2.5v4M17 4.5h4M19 17v4M17 19h4" />,
  analyse: <path d="M2.5 12h2.5l2.5-7 4 14.5 3.5-11 2 5 1-1.5h3.5" />,
  freeze: <path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5" />,
  flag: <path d="M5 22V3.5h13.5l-3 4.5 3 4.5H5" />,
  target: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>
  ),
  pin: <path d="M12 15.5V22M8 2.5h8l-1 7 3 3.5v2.5H6V13l3-3.5Z" />,
  scissors: (
    <>
      <circle cx="5.5" cy="6" r="3" />
      <circle cx="5.5" cy="18" r="3" />
      <path d="M8 7.7 21 17M8 16.3 21 7" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="11" rx="2" />
      <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
    </>
  ),
  trash: <path d="M3.5 6h17M8.5 6V3h7v3M5.5 6l1 15.5h11l1-15.5M10 10.5v6.5M14 10.5v6.5" />,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof ICONS

/** Sized by the text around it (1.15em) and hidden from screen readers: the words beside it say what it does. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className={`icon icon-${name}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  )
}

const FOR: Record<Instrument, IconName> = { electric: 'guitar', acoustic: 'guitar', keys: 'keys', bass: 'bass', drums: 'drums', vocals: 'mic' }

export function InstrumentIcon({ of }: { of: Instrument }) {
  return <Icon name={FOR[of]} />
}
