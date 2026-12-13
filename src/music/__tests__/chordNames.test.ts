import { describe, expect, it } from 'vitest'
import { boldIsChord, holdChord, isChordSymbol, sentenceAt, splitChords } from '../chordNames'

const chordsIn = (text: string, bare = false) => splitChords(text, { bare }).filter((p) => p.chord).map((p) => p.chord)

describe('isChordSymbol', () => {
  it('knows chord names', () => {
    for (const c of ['C', 'Am', 'F#m7', 'Bb', 'G/B', 'Asus2', 'E5', 'Cmaj7', 'Bdim', 'D7', 'G7#9', 'B♭m', 'Cadd9']) expect(isChordSymbol(c), c).toBe(true)
  })
  it('turns down words that only start like one', () => {
    for (const w of ['Dim', 'Bass', 'Easier', 'Age', 'Add', 'F1', 'Cat', 'Be']) expect(isChordSymbol(w), w).toBe(false)
  })
})

describe('holdChord', () => {
  it('gives the open shapes with fingers', () => {
    expect(holdChord('C')?.frets).toEqual([-1, 3, 2, 0, 1, 0])
    expect(holdChord('C')?.fingers).toEqual([null, 3, 2, 0, 1, 0])
    expect(holdChord('D7')?.frets).toEqual([-1, -1, 0, 2, 1, 2])
    expect(holdChord('Asus2')?.frets).toEqual([-1, 0, 2, 2, 0, 0])
  })
  it('gives a barre for F with the index across', () => {
    const f = holdChord('F')
    expect(f?.frets).toEqual([1, 3, 3, 2, 1, 1])
    expect(f?.barre?.fret).toBe(1)
  })
  it('knows common slash chords and places other bass notes', () => {
    expect(holdChord('G/B')?.frets).toEqual([-1, 2, 0, 0, 0, 3])
    expect(holdChord('D/F♯')?.frets).toEqual([2, -1, 0, 2, 3, 2])
    expect(holdChord('C/G')?.frets).toEqual([3, 3, 2, 0, 1, 0])
  })
  it('simplifies extensions it has no shape for', () => {
    const c = holdChord('G7#9')
    expect(c?.simplified).toBe('G7')
    expect(c?.frets).toEqual([3, 2, 0, 0, 0, 1])
  })
  it('strums low string first', () => {
    expect(holdChord('Em')?.midis).toEqual([40, 47, 52, 55, 59, 64])
  })
  it('returns null for words', () => {
    expect(holdChord('Hello')).toBeNull()
  })
})

describe('splitChords', () => {
  it('finds chords with a quality anywhere', () => {
    expect(chordsIn('Switch from Am to Dm7 slowly.')).toEqual(['Am', 'Dm7'])
  })
  it('finds bare letters in a list that has a real chord', () => {
    expect(chordsIn('The chords of C major: C, Dm, Em, F, G, Am, Bdim.')).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'])
  })
  it('leaves keys, notes and strings alone', () => {
    expect(chordsIn('In C major, play the A string and the E note.')).toEqual([])
    expect(chordsIn('A good start. Then A, C, E on the neck.')).toEqual([])
    expect(chordsIn('Root on low E: 3=G 5=A 8=C.')).toEqual([])
  })
  it('with bare, takes every chord-looking word', () => {
    expect(chordsIn('C G Am F', true)).toEqual(['C', 'G', 'Am', 'F'])
  })
  it('keeps the text intact', () => {
    const t = 'Play Am, then G7 (x).'
    expect(splitChords(t).map((p) => p.s).join('')).toBe(t)
  })
})

describe('boldIsChord (Gig ideas)', () => {
  const text = 'Press [Q] and strum four times per bar: **C** · **F** · **D7** · **G**. Easier: play **G7** in place of **D7**.'
  it('takes chords in a strumming sentence', () => {
    expect(boldIsChord('C', sentenceAt(text, text.indexOf('**C**')))).toBe(true)
    expect(boldIsChord('G7', sentenceAt(text, text.indexOf('**G7**')))).toBe(true)
  })
  it('skips notes, melodies and bass lines', () => {
    expect(boldIsChord('E E E', 'Over the loop, on the top two strings: **E E E**')).toBe(false)
    expect(boldIsChord('A', "Press [Q] and let the open **A** string ring for the whole loop")).toBe(false)
    expect(boldIsChord('C', 'Press [E] and play **C** on beat 1 and **G** on beat 3 on the low strings.')).toBe(false)
    expect(boldIsChord('E', 'Press [W] and play the root of each chord on the low E and A strings: **C** · **E**')).toBe(false)
  })
  it('takes muted chord chops', () => {
    expect(boldIsChord('C', 'Press [W] and play short, muted **C** chords on beats 2 and 4.')).toBe(true)
  })
})
