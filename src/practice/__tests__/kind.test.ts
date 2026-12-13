import { describe, expect, it } from 'vitest'
import { pickKind } from '../kind'
import type { KindInput } from '../kind'

const at = (o: Partial<KindInput>): KindInput => ({ visible: true, held: new Set(), tab: 'song', playing: false, activeRecently: false, ...o })

describe('which activity a second goes to', () => {
  it('playing the guitar counts under the tab it is played on', () => {
    expect(pickKind(at({ tab: 'gig', playing: true }))).toBe('gig')
    expect(pickKind(at({ tab: 'tone', playing: true }))).toBe('tone')
    expect(pickKind(at({ tab: 'theory', playing: true }))).toBe('theory')
    expect(pickKind(at({ tab: 'tune', playing: true }))).toBe('guitar')
    expect(pickKind(at({ tab: 'song', playing: true }))).toBe('guitar')
  })

  it('a running lesson, song or jam wins over the tab', () => {
    expect(pickKind(at({ tab: 'gig', playing: true, held: new Set(['jam']) }))).toBe('jam')
    expect(pickKind(at({ held: new Set(['songs', 'lessons']) }))).toBe('lessons')
  })

  it('a tab open without playing does not count', () => {
    expect(pickKind(at({ tab: 'gig' }))).toBeNull()
    expect(pickKind(at({ tab: 'tone', activeRecently: true }))).toBeNull()
  })

  it('an open Theory lesson counts while the player is at it', () => {
    expect(pickKind(at({ tab: 'theory', held: new Set(['theory']), activeRecently: true }))).toBe('theory')
    expect(pickKind(at({ tab: 'theory', held: new Set(['theory']) }))).toBeNull()
  })

  it('a hidden window counts nothing', () => {
    expect(pickKind(at({ visible: false, tab: 'gig', playing: true, held: new Set(['lessons']) }))).toBeNull()
  })
})
