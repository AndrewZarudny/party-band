import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../audio/engine', () => ({ engine: {} }))
vi.mock('../bus', () => ({ gigBus: vi.fn(), makeTap: vi.fn(), wake: vi.fn() }))

import { _setStore, beginTake, endTake, onBlock } from '../recorder'
import { joinParts, memoryStore, wavHeader24 } from '../takeStore'
import { decodeWav } from '../timing'

const block = (n: number, v: number) => [new Float32Array(n).fill(v), new Float32Array(n).fill(-v)]

describe('set recorder on disk', () => {
  beforeEach(() => _setStore(memoryStore()))

  it('writes the take in segments and gives back one WAV with every sample', async () => {
    const store = memoryStore()
    _setStore(store)
    await beginTake(1000)
    // 7.5 s at 1 kHz: two full 3 s segments go to the store while recording, the rest on stop.
    for (let i = 0; i < 75; i++) onBlock(block(100, 0.5))
    await new Promise((r) => setTimeout(r, 0))
    const during = await store.list()
    expect(during).toHaveLength(1)
    expect(during[0].meta.done).toBe(false)
    expect(during[0].bytes).toBe(2 * 3000 * 2 * 3)
    const r = await endTake()
    expect(r).not.toBeNull()
    expect(r!.sec).toBeCloseTo(7.5)
    const wav = decodeWav(await r!.blob.arrayBuffer())!
    expect(wav.rate).toBe(1000)
    expect(wav.data[0].length).toBe(7500)
    expect(wav.data[0][7499]).toBeCloseTo(0.5, 3)
    expect(wav.data[1][0]).toBeCloseTo(-0.5, 3)
    expect((await store.list())[0].meta.done).toBe(true)
  })

  it('drops an empty take', async () => {
    const store = memoryStore()
    _setStore(store)
    await beginTake(1000)
    expect(await endTake()).toBeNull()
    expect(await store.list()).toHaveLength(0)
  })

  it('keeps only the two newest finished takes', async () => {
    const store = memoryStore()
    _setStore(store)
    for (let k = 0; k < 4; k++) {
      await beginTake(1000)
      onBlock(block(10, 0.1))
      await endTake()
    }
    await beginTake(1000)
    const all = await store.list()
    expect(all.filter((t) => t.meta.done)).toHaveLength(2)
    await endTake()
  })
})

describe('takeStore helpers', () => {
  it('trims a torn last segment to whole frames', () => {
    const { bytes, parts } = joinParts([{ seq: 2, blob: new Blob([new Uint8Array(8)]) }, { seq: 1, blob: new Blob([new Uint8Array(12)]) }], 6)
    expect(bytes).toBe(18)
    expect(parts[0].size).toBe(12)
    expect(parts[1].size).toBe(6)
  })
  it('caps the header for a file past 4 GB', () => {
    const v = new DataView(wavHeader24(5e9, 48000, 2).buffer)
    expect(v.getUint32(40, true)).toBe(0xffffffff - 36)
  })
})
