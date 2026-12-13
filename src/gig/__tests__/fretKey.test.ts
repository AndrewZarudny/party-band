import { describe, expect, it } from 'vitest'
import { keyFromText } from '../fretKey'

describe('the Gig fretboard key from an idea', () => {
  it('reads a named key and mode', () => {
    expect(keyFromText('Slow and warm, in A minor like the pads.')).toEqual({ root: 9, scale: 'minorPent' })
    expect(keyFromText('Brighter and hopeful, in C major.')).toEqual({ root: 0, scale: 'majorPent' })
    expect(keyFromText('two chords in F lydian, the bright cousin')).toEqual({ root: 5, scale: 'lydian' })
    expect(keyFromText('in Bb major')).toEqual({ root: 10, scale: 'majorPent' })
  })
  it('a bare note after "in" or "on" counts as major; no key gives null', () => {
    expect(keyFromText('One chord that never changes, in A. Very calm')).toEqual({ root: 9, scale: 'majorPent' })
    expect(keyFromText('A short party loop on C: easy')).toEqual({ root: 0, scale: 'majorPent' })
    expect(keyFromText('Play along with the rain')).toBeNull()
  })
})
