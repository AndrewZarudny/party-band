// Where the set recorder keeps a take while it runs: small segment files in the browser's private file
// system (OPFS), written every few seconds. A segment is committed to disk as soon as it is closed, so if the
// tab, the app or the Mac crashes, everything up to the last few seconds is still there, and the next time
// the Gig tab loads it is offered back as a recovered take. No size limit beyond free disk space.
//
// Layout: gig-takes/<id>/meta.json ({ rate, channels, started, done }) and gig-takes/<id>/000001.pcm, ...
// (raw 24-bit little-endian PCM, interleaved). Without OPFS (tests, old browsers) a memory store is used.

export interface TakeMeta {
  rate: number
  channels: number
  /** Epoch ms. */
  started: number
  /** True once the take was stopped normally. */
  done: boolean
}

export interface TakeInfo {
  id: string
  meta: TakeMeta
  bytes: number
}

export interface TakeStore {
  /** True when segments survive a crash (OPFS); false for the memory fallback. */
  readonly durable: boolean
  create(meta: TakeMeta): Promise<string>
  append(id: string, seq: number, data: Uint8Array): Promise<void>
  finish(id: string): Promise<void>
  list(): Promise<TakeInfo[]>
  /** The take as a WAV blob (header + segments); segments are disk-backed files, not copied into memory. */
  wav(id: string): Promise<Blob | null>
  remove(id: string): Promise<void>
}

export const segName = (seq: number) => `${String(seq).padStart(6, '0')}.pcm`

/** WAV header for 24-bit PCM. A data chunk over 4 GB can't be described, so sizes are capped (players read on). */
export function wavHeader24(bytes: number, rate: number, channels: number): Uint8Array {
  const b = Math.min(bytes, 0xffffffff - 36)
  const buf = new ArrayBuffer(44)
  const v = new DataView(buf)
  const str = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + b, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, channels, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * channels * 3, true)
  v.setUint16(32, channels * 3, true)
  v.setUint16(34, 24, true)
  str(36, 'data')
  v.setUint32(40, b, true)
  return new Uint8Array(buf)
}

/** A take's segments, in order, as parts for one Blob; the total is trimmed to whole sample frames. */
export function joinParts(parts: { seq: number; blob: Blob }[], frameBytes: number): { parts: Blob[]; bytes: number } {
  const sorted = [...parts].sort((a, b) => a.seq - b.seq)
  let bytes = sorted.reduce((s, p) => s + p.blob.size, 0)
  const extra = bytes % frameBytes
  const out = sorted.map((p) => p.blob)
  if (extra && out.length) {
    const last = out[out.length - 1]
    out[out.length - 1] = last.slice(0, last.size - extra)
    bytes -= extra
  }
  return { parts: out, bytes }
}

// ---- Memory store (tests, browsers without OPFS) ----

export function memoryStore(): TakeStore {
  const takes = new Map<string, { meta: TakeMeta; segs: Map<number, Uint8Array> }>()
  let n = 0
  return {
    durable: false,
    async create(meta) {
      const id = `take-${meta.started}-${++n}`
      takes.set(id, { meta: { ...meta }, segs: new Map() })
      return id
    },
    async append(id, seq, data) {
      takes.get(id)?.segs.set(seq, data)
    },
    async finish(id) {
      const t = takes.get(id)
      if (t) t.meta.done = true
    },
    async list() {
      return [...takes].map(([id, t]) => ({ id, meta: { ...t.meta }, bytes: [...t.segs.values()].reduce((s, d) => s + d.length, 0) }))
    },
    async wav(id) {
      const t = takes.get(id)
      if (!t) return null
      const fb = t.meta.channels * 3
      const { parts, bytes } = joinParts(
        [...t.segs].map(([seq, d]) => ({ seq, blob: new Blob([d as BlobPart]) })),
        fb,
      )
      return new Blob([wavHeader24(bytes, t.meta.rate, t.meta.channels) as BlobPart, ...parts], { type: 'audio/wav' })
    },
    async remove(id) {
      takes.delete(id)
    },
  }
}

// ---- OPFS store ----

type Dir = FileSystemDirectoryHandle & { entries(): AsyncIterable<[string, FileSystemHandle]> }

async function writeFile(dir: FileSystemDirectoryHandle, name: string, data: Uint8Array | string) {
  const fh = await dir.getFileHandle(name, { create: true })
  const w = await fh.createWritable()
  await w.write(data as FileSystemWriteChunkType)
  await w.close()
}

export async function opfsStore(): Promise<TakeStore | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null
    const root = await navigator.storage.getDirectory()
    const base = (await root.getDirectoryHandle('gig-takes', { create: true })) as Dir
    // Ask Chrome not to clear this storage under disk pressure (no prompt for an installed/engaged site).
    void navigator.storage.persist?.().catch(() => false)
    const readMeta = async (d: FileSystemDirectoryHandle): Promise<TakeMeta | null> => {
      try {
        const f = await (await d.getFileHandle('meta.json')).getFile()
        return JSON.parse(await f.text()) as TakeMeta
      } catch {
        return null
      }
    }
    const segs = async (d: FileSystemDirectoryHandle) => {
      const out: { seq: number; blob: Blob }[] = []
      for await (const [name, h] of (d as Dir).entries()) {
        const m = /^(\d+)\.pcm$/.exec(name)
        if (m && h.kind === 'file') out.push({ seq: Number(m[1]), blob: await (h as FileSystemFileHandle).getFile() })
      }
      return out
    }
    const dirs = new Map<string, FileSystemDirectoryHandle>()
    const dirOf = async (id: string) => {
      let d = dirs.get(id)
      if (!d) {
        d = await base.getDirectoryHandle(id)
        dirs.set(id, d)
      }
      return d
    }
    return {
      durable: true,
      async create(meta) {
        const id = `take-${meta.started}`
        const d = await base.getDirectoryHandle(id, { create: true })
        dirs.set(id, d)
        await writeFile(d, 'meta.json', JSON.stringify(meta))
        return id
      },
      async append(id, seq, data) {
        await writeFile(await dirOf(id), segName(seq), data)
      },
      async finish(id) {
        const d = await dirOf(id)
        const meta = await readMeta(d)
        if (meta) await writeFile(d, 'meta.json', JSON.stringify({ ...meta, done: true }))
      },
      async list() {
        const out: TakeInfo[] = []
        for await (const [id, h] of base.entries()) {
          if (h.kind !== 'directory') continue
          const d = h as FileSystemDirectoryHandle
          const meta = await readMeta(d)
          if (!meta) continue
          const bytes = (await segs(d)).reduce((s, p) => s + p.blob.size, 0)
          out.push({ id, meta, bytes })
        }
        return out.sort((a, b) => a.meta.started - b.meta.started)
      },
      async wav(id) {
        try {
          const d = await dirOf(id)
          const meta = await readMeta(d)
          if (!meta) return null
          const { parts, bytes } = joinParts(await segs(d), meta.channels * 3)
          return new Blob([wavHeader24(bytes, meta.rate, meta.channels) as BlobPart, ...parts], { type: 'audio/wav' })
        } catch {
          return null
        }
      },
      async remove(id) {
        dirs.delete(id)
        await base.removeEntry(id, { recursive: true }).catch(() => undefined)
      },
    }
  } catch {
    return null
  }
}
