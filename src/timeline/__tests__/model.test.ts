import { describe, expect, it } from 'vitest'
import * as M from '../model'
import { downbeatShift } from '../sources'
import type { Clip, Song, Source } from '../model'

// 120 BPM: a beat is half a second, a bar two seconds.
const src = (id: string, sec: number): Source => ({ id, ref: `clip:x:${id}`, name: id, kind: 'audio', sec })
const clip = (p: Partial<Clip>): Clip => ({ id: M.newId(), track: 'a', src: 'loop', start: 0, len: 4, offset: 0, loop: false, gain: 1, fadeIn: 0, fadeOut: 0, ...p })
const song = (p: Partial<Song> = {}): Song => ({
  ...M.newSong('T', 1),
  bpm: 120,
  tracks: [{ id: 'a', name: 'A', vol: 1, mute: false, solo: false }, { id: 'b', name: 'B', vol: 1, mute: false, solo: false }],
  sources: [src('loop', 4), src('song', 60)],
  ...p,
})
/** What is heard: for each stretch, the time, the sound and where in it. Equal before and after an edit that changes nothing. */
const heard = (s: Song, step = 0.25) => {
  const out: string[] = []
  for (let t = step / 2; t < M.songEnd(s) * M.beatSec(s.bpm); t += step)
    for (const c of s.clips) {
      const x = M.sourceOf(s, c)!
      const v = M.voicesFor(c, x, s.bpm).find((q) => t >= q.at && t < q.at + q.dur)
      if (v) out.push(`${t.toFixed(3)} ${c.track} ${c.src} ${(v.loop ? (v.offset + (t - v.at) * v.rate) % x.sec : v.offset + t - v.at).toFixed(3)}`)
    }
  return out.sort()
}

describe('voicesFor', () => {
  it('plays a clip once from its offset, never past the sound', () => {
    expect(M.voicesFor(clip({ src: 'song', start: 4, len: 8, offset: 10 }), src('song', 60), 120)).toEqual([{ at: 2, offset: 10, dur: 4, rate: 1, loop: false }])
    expect(M.voicesFor(clip({ len: 40 }), src('loop', 4), 120)[0].dur).toBe(4)
  })
  it('starts in the middle', () => {
    expect(M.voicesFor(clip({ src: 'song', start: 4, len: 8 }), src('song', 60), 120, 3)).toEqual([{ at: 3, offset: 1, dur: 3, rate: 1, loop: false }])
    expect(M.voicesFor(clip({ len: 8 }), src('loop', 4), 120, 4)).toEqual([])
    expect(M.voicesFor(clip({ len: 32, loop: true }), src('loop', 4), 120, 5)[0]).toMatchObject({ at: 5, offset: 1, dur: 11, loop: true })
  })
  it('loops seamlessly when the loop fits the bars, at a rate that keeps it exact', () => {
    const v = M.voicesFor(clip({ len: 64, loop: true }), src('loop', 4.008), 120)
    expect(v).toHaveLength(1)
    expect(v[0].loop).toBe(true)
    expect(v[0].rate).toBeCloseTo(1.002, 6)
  })
  it('starts again on the beat when the loop is a little off', () => {
    const v = M.voicesFor(clip({ len: 24, loop: true }), src('loop', 4.08), 120)
    expect(v.map((x) => x.at)).toEqual([0, 4, 8])
    expect(v.every((x) => x.dur === 4 && x.rate === 1)).toBe(true)
  })
  it('keeps its own length when it is nowhere near a whole number of beats', () => {
    const s = src('loop', 1.2)
    expect(M.offGrid(s, 120)).toBe(true)
    expect(M.periodSec(s, 120)).toBe(1.2)
    expect(M.offGrid(src('loop', 4), 120)).toBe(false)
  })
})

describe('cutting', () => {
  const s = song({ clips: [clip({ src: 'song', start: 2, len: 30, offset: 3 }), clip({ track: 'b', len: 32, loop: true, offset: 1 })] })
  it('sounds the same after a split, and the halves join with no fade', () => {
    const cut = M.splitAt(s, 13)
    expect(cut.clips).toHaveLength(4)
    expect(heard(cut)).toEqual(heard(s))
    expect(M.joins(cut, cut.clips[0])).toEqual({ left: false, right: true })
    expect(M.joins(cut, cut.clips[1])).toEqual({ left: true, right: false })
    expect(M.joins(cut, cut.clips[3])).toEqual({ left: true, right: false })
    expect(M.splitAt(s, 0)).toBe(s)
    expect(M.splitAt(s, 13, s.clips[0].id).clips).toHaveLength(3)
  })
  it('trims the front without moving the sound', () => {
    const t = M.trimStart(s, s.clips[0].id, 6)
    expect(t.clips[0]).toMatchObject({ start: 6, len: 26, offset: 5 })
    // Pulled out again, it stops at the sound's own start.
    const back = M.trimStart(song({ clips: [clip({ src: 'song', start: 20, len: 4, offset: 1 })] }), '', 0)
    expect(back.clips[0].start).toBe(20)
    const c = clip({ src: 'song', start: 20, len: 4, offset: 1 })
    expect(M.trimStart(song({ clips: [c] }), c.id, 0).clips[0]).toMatchObject({ start: 18, len: 6, offset: 0 })
  })
  it('a clip played once ends with its sound; a repeating one goes on', () => {
    const c = clip({})
    const one = song({ clips: [c] })
    expect(M.trimEnd(one, c.id, 100).clips[0].len).toBe(8)
    const rep = M.trimEnd(M.setLoop(one, c.id, true), c.id, 100)
    expect(rep.clips[0].len).toBe(100)
    expect(M.setLoop(rep, c.id, false).clips[0].len).toBe(8)
  })
})

describe('adding', () => {
  it('uses the track when free, then another, then a new one', () => {
    let s = song()
    for (let i = 0; i < 3; i++) s = M.addClip(s, src('loop', 4), 0, 'a', true).song
    expect(s.clips.map((c) => c.track).slice(0, 2)).toEqual(['a', 'b'])
    expect(s.tracks).toHaveLength(3)
    expect(s.clips[2].track).toBe(s.tracks[2].id)
    expect(s.clips[0].len).toBe(8)
    expect(s.sources).toHaveLength(2)
  })
})

describe('tempo', () => {
  it('keeps bars, and the seconds of clips played once', () => {
    const s = song({ clips: [clip({ src: 'song', start: 8, len: 8, offset: 2 }), clip({ start: 16, len: 16, loop: true })] })
    const t = M.setBpm(s, 60)
    expect(t.clips[0]).toMatchObject({ start: 8, len: 4, offset: 2 })
    expect(t.clips[1]).toMatchObject({ start: 16, len: 16 })
  })
  it('drum beats follow it', () => {
    const b: Source = { id: 'd', ref: 'beat:x', name: 'd', kind: 'beat', sec: 4, bars: 2 }
    expect(M.sourceSec(b, 120)).toBe(4)
    expect(M.sourceSec(b, 60)).toBe(8)
    const s = M.setBpm(song({ sources: [b], clips: [clip({ src: 'd', loop: true, offset: 1 })] }), 60)
    expect(s.clips[0].offset).toBe(2)
  })
})

describe('sections', () => {
  // A 16-bar recording cut into A (4 bars), B (8), C (4), with a loop over all of it.
  const base = song({ clips: [clip({ src: 'song', len: 64 }), clip({ track: 'b', len: 64, loop: true })] })
  const cut = M.splitSection(M.splitSection(M.splitSection(base, 16), 48), 64)
  const [A, B, C] = cut.sections
  const spans = (s: Song) => s.clips.filter((c) => c.src === 'song').sort((x, y) => x.start - y.start).map((c) => [c.start, c.len, c.offset])

  it('are cut at the playhead', () => {
    expect(cut.sections.map((x) => x.len)).toEqual([16, 32, 16])
    expect(M.sectionAt(cut, 20)).toBe(1)
    expect(M.sectionAt(cut, 64)).toBe(-1)
    expect(M.splitSection(cut, 32).sections.map((x) => x.len)).toEqual([16, 16, 16, 16])
  })
  it('move with everything in them', () => {
    const m = M.moveSection(cut, B.id, -1)
    expect(m.sections.map((x) => x.id)).toEqual([B.id, A.id, C.id])
    expect(spans(m)).toEqual([[0, 32, 8], [32, 16, 0], [48, 16, 24]])
    expect(heard(M.moveSection(m, B.id, 1))).toEqual(heard(cut))
    expect(M.moveSection(cut, A.id, -1)).toBe(cut)
  })
  it('duplicate and delete undo each other', () => {
    const d = M.duplicateSection(cut, B.id)
    expect(d.sections).toHaveLength(4)
    expect(M.songEnd(d)).toBe(96)
    expect(spans(d)).toEqual([[0, 16, 0], [16, 32, 8], [48, 32, 8], [80, 16, 24]])
    expect(heard(M.removeSection(d, d.sections[2].id))).toEqual(heard(cut))
  })
  it('grow with empty bars and shrink from the end', () => {
    expect(spans(M.resizeSection(cut, A.id, 24))).toEqual([[0, 16, 0], [24, 48, 8]])
    expect(spans(M.resizeSection(cut, A.id, 8))).toEqual([[0, 8, 0], [8, 48, 8]])
    expect(M.resizeSection(cut, A.id, 16)).toBe(cut)
  })
  it('a whole form is 40 bars', () => expect(M.sectionsEnd(M.addForm(song())) / 4).toBe(40))
})

describe('reading a stored song', () => {
  it('comes back the same, and junk is dropped', () => {
    const s = song({ clips: [clip({ fadeIn: 1 })], sections: [{ id: 's', name: 'Verse', len: 16 }] })
    expect(M.cleanSong(JSON.parse(JSON.stringify(s)))).toEqual(s)
    expect(M.cleanSong(null)).toBeNull()
    expect(M.cleanSong({ id: 'x' })!.tracks).toHaveLength(1)
    expect(M.cleanSong({ ...s, clips: [clip({ src: 'gone' }), clip({ track: 'gone' }), { ...clip({}), len: NaN }] })!.clips).toHaveLength(1)
  })
})

describe('cutTake', () => {
  it('takes exactly the frames asked for, with silence where a block is missing', () => {
    const bl = (frame: number, v: number) => ({ frame, ch: [new Float32Array(4).fill(v), new Float32Array(4).fill(v)] })
    expect(M.cutTake([bl(0, 1), bl(4, 2), bl(12, 4)], 2, 14).map((c) => [...c])).toEqual([[1, 1, 2, 2, 2, 2, 0, 0, 0, 0, 4, 4]])
  })
  it('keeps both sides when they differ', () => {
    expect(M.cutTake([{ frame: 0, ch: [new Float32Array([1, 1]), new Float32Array([1, 0])] }], 0, 2)).toHaveLength(2)
  })
})

describe('placing a recording', () => {
  // Its first beat is 0.9 s in; the song may run at another tempo, and the recording keeps its speed.
  it.each([90, 100, 120, 137.5])('puts its first beat on a bar line at %s BPM', (bpm) => {
    const beat = 8 + downbeatShift(0.9, bpm) + 0.9 / M.beatSec(bpm)
    expect(Math.abs(beat / 4 - Math.round(beat / 4))).toBeLessThan(1e-6)
  })
})
