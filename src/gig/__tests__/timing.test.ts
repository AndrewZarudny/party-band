import { describe, expect, it } from 'vitest'
import { nextBoundary, pcm24, tapBpm, trimPad, wav24Header } from '../timing'

describe('nextBoundary', () => {
  it('finds the next loop top after now', () => {
    expect(nextBoundary(10.3, 2, 4, 0)).toBe(14)
    expect(nextBoundary(13.99, 2, 4, 0.05)).toBe(18)
  })
  it('never goes before the origin', () => {
    expect(nextBoundary(0, 5, 2)).toBe(5)
  })
  it('lands on the boundary itself when exactly there', () => {
    expect(nextBoundary(6, 2, 4, 0)).toBe(6)
  })
})

describe('tapBpm', () => {
  it('needs two taps', () => expect(tapBpm([1])).toBeNull())
  it('reads the tempo from the gaps', () => expect(tapBpm([0, 0.5, 1, 1.5])).toBe(120))
  it('ignores a long pause', () => expect(tapBpm([0, 5, 5.6, 6.2])).toBe(100))
})

describe('trimPad', () => {
  it('cuts the silence around the sound and keeps a short run-up', () => {
    const rate = 1000
    const c = new Float32Array(1000)
    for (let i = 400; i < 500; i++) c[i] = 0.5
    const [out] = trimPad([c], rate)
    expect(out.length).toBe(100 + 3 + 80 - 1)
    expect(out[3]).toBe(0.5)
    expect(out[out.length - 1]).toBe(0)
  })
  it('returns nothing for silence', () => expect(trimPad([new Float32Array(100)], 1000)[0].length).toBe(0))
})

describe('24-bit WAV', () => {
  it('writes full scale and silence', () => {
    const b = pcm24([new Float32Array([1, 0, -1])])
    expect([...b]).toEqual([0xff, 0xff, 0x7f, 0, 0, 0, 0, 0, 0x80])
  })
  it('interleaves channels', () => {
    const b = pcm24([new Float32Array([0]), new Float32Array([1])])
    expect([...b]).toEqual([0, 0, 0, 0xff, 0xff, 0x7f])
  })
  it('has a correct header', () => {
    const h = new DataView(wav24Header(600, 48000, 2).buffer)
    expect(h.getUint16(22, true)).toBe(2)
    expect(h.getUint32(28, true)).toBe(48000 * 6)
    expect(h.getUint16(34, true)).toBe(24)
    expect(h.getUint32(40, true)).toBe(600)
  })
})

describe('pad sounds as WAV', () => {
  it('a stereo sound comes back the same to 24-bit precision', async () => {
    const { encodeWav24, decodeWav } = await import('../timing')
    const l = Float32Array.from({ length: 480 }, (_, i) => Math.sin(i / 7) * 0.8)
    const r = Float32Array.from({ length: 480 }, (_, i) => Math.cos(i / 5) * -0.5)
    const back = decodeWav(encodeWav24([l, r], 44100))!
    expect(back.rate).toBe(44100)
    expect(back.data).toHaveLength(2)
    for (let i = 0; i < 480; i++) {
      expect(Math.abs(back.data[0][i] - l[i])).toBeLessThan(1e-6)
      expect(Math.abs(back.data[1][i] - r[i])).toBeLessThan(1e-6)
    }
  })

  it('refuses something that is not a WAV', async () => {
    const { decodeWav } = await import('../timing')
    expect(decodeWav(new ArrayBuffer(100))).toBeNull()
  })
})
