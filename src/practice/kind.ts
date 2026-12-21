// Which activity a second of practice goes to. Pure, so the rules can be tested without audio or a browser.
import type { PracticeKind } from './data'

/** Runs that count on their own, most specific first. */
const HELD: PracticeKind[] = ['lessons', 'songs', 'jam']

/** Playing the guitar on these tabs counts under the tab; anywhere else (Song, Tuner) it is "Just playing". */
const TAB_KIND: Record<string, PracticeKind> = { gig: 'gig', tone: 'tone', theory: 'theory' }

export interface KindInput {
  visible: boolean // the page is on screen
  held: Set<string> // practice() activities running now
  tab: string // App's tab
  playing: boolean // the guitar was heard in the last few seconds (see log.ts)
  activeRecently: boolean // a click or key press in the last couple of minutes
}

export function pickKind(x: KindInput): PracticeKind | null {
  // Kids mode keeps its own time (kids/progress.ts): a child's playing is never the grown-up's practice.
  if (!x.visible || x.tab === 'kids') return null
  for (const k of HELD) if (x.held.has(k)) return k
  if (x.playing) return TAB_KIND[x.tab] ?? 'guitar'
  // Reading and answering a Theory lesson is practice without a note played, while the player is at it.
  if (x.held.has('theory') && x.activeRecently) return 'theory'
  return null
}
