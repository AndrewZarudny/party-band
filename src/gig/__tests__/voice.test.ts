import { describe, expect, it } from 'vitest'
import { finishTake, joinBlocks, leadFrames, looksBluetooth, loopOffset } from '../voiceMath'
import { defaultName, isSampleId, isVoiceId, searchSamples } from '../samples'

describe('a voice take over the loop', () => {
  it('knows its place in the loop', () => {
    expect(loopOffset(13, 10, 4)).toBeCloseTo(3)
    expect(loopOffset(23, 10, 4)).toBeCloseTo(1)
    expect(loopOffset(9, 10, 4)).toBeCloseTo(3) // sung just before the top
    expect(loopOffset(13.99999, 10, 4)).toBe(0) // rounding, not a loop late
    expect(loopOffset(13, null, 4)).toBeNull()
    expect(loopOffset(13, 10, 0)).toBeNull()
  })
  it('started with the loops, begins at their top once the delay is out', () => {
    // Capture from 1.00 s, loops from 1.05 s, 60 ms round trip: the top arrives at 1.11 s.
    const skip = leadFrames(1, 1.05 + 0.06, 48000)
    expect(skip).toBe(5280)
    expect(loopOffset(1 + skip / 48000 - 0.06, 1.05, 4)).toBe(0)
    expect(leadFrames(2, 1, 48000)).toBe(0)
  })
  it('joins its blocks from any frame', () => {
    const b = [Float32Array.of(1, 2, 3), Float32Array.of(4, 5), Float32Array.of(6)]
    expect([...joinBlocks(b)]).toEqual([1, 2, 3, 4, 5, 6])
    expect([...joinBlocks(b, 2)]).toEqual([3, 4, 5, 6])
    expect([...joinBlocks(b, 4)]).toEqual([5, 6])
    expect(joinBlocks(b, 9).length).toBe(0)
  })
  it('is turned down when over full scale, never up, and ends without a click', () => {
    const loud = new Float32Array(4800).fill(1.96)
    expect(finishTake(loud, 48000)).toBeCloseTo(1.96)
    expect(loud[2400]).toBeCloseTo(0.98)
    expect(loud[0]).toBe(0)
    expect(loud[4799]).toBe(0)
    const quiet = new Float32Array(4800).fill(0.1)
    finishTake(quiet, 48000)
    expect(quiet[2400]).toBeCloseTo(0.1)
  })
  it('is kept with the saved loops but told apart', () => {
    expect(isSampleId('sample:voice-ab')).toBe(true)
    expect(isVoiceId('sample:voice-ab')).toBe(true)
    expect(isVoiceId('sample:ab')).toBe(false)
    expect(defaultName(new Date(2026, 11, 21, 9, 5), [], 'Voice')).toBe('Voice, 09:05')
    const all = [{ id: 'sample:voice-a', name: 'Chorus', addedAt: 1, sec: 3 }, { id: 'sample:b', name: 'Riff', addedAt: 1, sec: 3 }]
    expect(searchSamples('voice', all).map((s) => s.id)).toEqual(['sample:voice-a'])
  })
  it('warns about Bluetooth mics', () => {
    expect(looksBluetooth("Andrew's AirPods Pro (Bluetooth)")).toBe(true)
    expect(looksBluetooth('MacBook Air Microphone (Built-in)')).toBe(false)
    expect(looksBluetooth('Scarlett Solo USB')).toBe(false)
  })
})
