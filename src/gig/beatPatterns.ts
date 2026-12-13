// The Gig tab's default drum beats: step patterns only (no audio here, so tests can read them). beats.ts turns
// them into sound at the looper's tempo with the band's recorded kit (Karoryfer Unruly Drums, CC0) and a few
// voices made in code (shaker, sleigh bells, tambourine, clap, 808 sub, sci-fi zaps and blips).
//
// Every beat counts in the looper's bars: 4 clicks to a bar. Straight beats have 16 steps a bar (sixteenths);
// shuffle, swing and 6/8 have 12 (eighth-note triplets), so a 6/8 beat is two 6/8 bars per looper bar with the
// click on the dotted quarter.
//
// Pattern letters, one per step ('|' and spaces only make them easier to read):
//   X accent   x normal   o soft   g ghost   - rest

export type BeatVoice =
  | 'kick'
  | 'snare'
  | 'rim'
  | 'hat'
  | 'ohat'
  | 'ride'
  | 'crash'
  | 'tomH'
  | 'tomL'
  | 'shaker'
  | 'tamb'
  | 'sleigh'
  | 'clap'
  | 'sub'
  | 'zap'
  | 'blip'
  | 'air'

/** The voices that are recorded drum hits (the rest are made in code). */
export const SAMPLED: Partial<Record<BeatVoice, string>> = {
  kick: 'kick',
  snare: 'snare',
  rim: 'rimshot',
  hat: 'hatClosed',
  ohat: 'hatOpen',
  ride: 'ride',
  crash: 'crash',
  tomH: 'tomHigh',
  tomL: 'tomLow',
}

/** How the whole beat is finished: room size and colour. */
export type BeatTone = 'clean' | 'warm' | 'lofi' | 'scifi'

export type BeatStyle = 'Ambient' | 'Chill' | 'Pop & rock' | 'Shuffle & 6/8' | 'Christmas' | 'Sci-fi'
export const BEAT_STYLES: BeatStyle[] = ['Ambient', 'Chill', 'Pop & rock', 'Shuffle & 6/8', 'Christmas', 'Sci-fi']

export type Parts = Partial<Record<BeatVoice, string>>

export interface BeatDef {
  id: string
  name: string
  style: BeatStyle
  desc: string
  /** The tempo it suits best (it plays at whatever the looper's is). */
  bpm: number
  /** Steps per bar: 16 (straight) or 12 (triplet feel). */
  grid: 16 | 12
  /** Bars before the pattern repeats. */
  bars: 1 | 2
  parts: Parts
  /** A one-bar fill that replaces the loop's last bar when the loop is 2 bars or longer. */
  fill?: Parts
  /** Swing for 16-step beats: how late the off sixteenths land, as a share of a step (0–0.5). */
  swing?: number
  tone: BeatTone
  /** Room reverb, 0–1. */
  room: number
}

export const VEL: Record<string, number> = { X: 118, x: 92, o: 64, g: 36 }

/** The pattern without its separators. */
export const steps = (p: string) => p.replace(/[\s|]/g, '')

const rep = (bar: string, n = 2) => Array(n).fill(bar).join('|')

export const BEATS: BeatDef[] = [
  // ---- Ambient ----
  {
    id: 'ambient-pulse',
    name: 'Ambient pulse',
    style: 'Ambient',
    desc: 'soft kick and rim, a whispering shaker, big room',
    bpm: 72,
    grid: 16,
    bars: 2,
    tone: 'warm',
    room: 0.55,
    parts: {
      kick: 'x-------o-------|x-------o-----g-',
      rim: '------------o---|------------o---',
      shaker: 'o-g-o-g-o-g-o-g-|o-g-o-g-o-g-o-gg',
    },
  },
  {
    id: 'ambient-float',
    name: 'Floating ride',
    style: 'Ambient',
    desc: 'ride pings and a low heartbeat, lots of space',
    bpm: 64,
    grid: 16,
    bars: 2,
    tone: 'warm',
    room: 0.7,
    parts: {
      ride: 'o---g---o---g---|o---g---o---g-g-',
      kick: 'x-----------o---|--------x-------',
      tomL: '----------------|------------g-o-',
    },
  },
  // ---- Chill ----
  {
    id: 'downtempo',
    name: 'Downtempo',
    style: 'Chill',
    desc: 'laid-back kick and snare, ticking sixteenths',
    bpm: 88,
    grid: 16,
    bars: 2,
    swing: 0.12,
    tone: 'warm',
    room: 0.3,
    parts: {
      kick: 'X-----x---x-----|X-----x-------x-',
      snare: '----X-------X---|----X-------X--g',
      hat: 'x-ogx-o-x-ogx-o-|x-ogx-o-x-ogx-og',
      ohat: '----------------|--------------o-',
    },
  },
  {
    id: 'lofi',
    name: 'Lo-fi hip hop',
    style: 'Chill',
    desc: 'dusty swung boom bap, vinyl crackle',
    bpm: 80,
    grid: 16,
    bars: 2,
    swing: 0.33,
    tone: 'lofi',
    room: 0.2,
    parts: {
      kick: 'X------x--x-----|X------x-x----g-',
      snare: '----X-------X---|----X-----g-X---',
      hat: 'x-o-x-o-x-o-x-o-|x-o-x-o-x-o-x-oo',
      rim: '--------------g-|----------------',
    },
  },
  // ---- Pop & rock ----
  {
    id: 'pop',
    name: 'Pop',
    style: 'Pop & rock',
    desc: 'classic pop groove, eighth hats, tambourine on 2 and 4',
    bpm: 100,
    grid: 16,
    bars: 2,
    tone: 'clean',
    room: 0.22,
    parts: {
      kick: 'X-----x-X-------|X-----x-X-x-----',
      snare: rep('----X-------X---'),
      hat: rep('x-o-x-o-x-o-x-o-'),
      tamb: rep('----x-------x---'),
      crash: 'X---------------|----------------',
    },
    fill: { kick: 'X-----x-X-------', snare: '----X-------XgXX', hat: 'x-o-x-o-x-o-----' },
  },
  {
    id: 'four-floor',
    name: 'Four on the floor',
    style: 'Pop & rock',
    desc: 'dance kick on every beat, clap, open hats on the off-beat',
    bpm: 120,
    grid: 16,
    bars: 1,
    tone: 'clean',
    room: 0.18,
    parts: {
      kick: 'X---X---X---X---',
      clap: '----X-------X---',
      ohat: '--x---x---x---x-',
      hat: 'g-g-g-g-g-g-g-gg',
    },
  },
  {
    id: 'rock',
    name: 'Rock',
    style: 'Pop & rock',
    desc: 'straight-ahead rock, driving eighths, crash on the one',
    bpm: 112,
    grid: 16,
    bars: 2,
    tone: 'clean',
    room: 0.25,
    parts: {
      kick: 'X-----x-X-x-----|X-----x-X-x---x-',
      snare: rep('----X-------X---'),
      hat: rep('X-x-X-x-X-x-X-x-'),
      crash: 'X---------------|----------------',
    },
    fill: { kick: 'X-----x-X-------', snare: '----X-------xxXX', tomH: '--------x-x-----', tomL: '------------x---', hat: 'X-x-X-x---------' },
  },
  {
    id: 'halftime',
    name: 'Half-time ballad',
    style: 'Pop & rock',
    desc: 'slow heavy backbeat on 3, room to breathe',
    bpm: 72,
    grid: 16,
    bars: 2,
    tone: 'warm',
    room: 0.35,
    parts: {
      kick: 'X-------x-x-----|X-----x---------',
      snare: rep('--------X-------'),
      hat: 'x-o-x-o-x-o-x-o-|x-o-x-o-x-o-x---',
      ohat: '----------------|--------------o-',
      crash: 'X---------------|----------------',
    },
  },
  // ---- Shuffle & 6/8 ----
  {
    id: 'shuffle',
    name: 'Blues shuffle',
    style: 'Shuffle & 6/8',
    desc: 'triplet shuffle, long-short hats, ghosted snare',
    bpm: 96,
    grid: 12,
    bars: 2,
    tone: 'warm',
    room: 0.25,
    parts: {
      kick: 'X-----x-----|X-----x---o-',
      snare: '--gX-----gX-|--gX-----gX-',
      hat: rep('x-ox-ox-ox-o'),
    },
    fill: { kick: 'X-----------', snare: '---X-----xxx', tomH: '------x-x---', hat: 'x-ox-o------' },
  },
  {
    id: 'six-eight',
    name: '6/8 ballad',
    style: 'Shuffle & 6/8',
    desc: 'two 6/8 bars per looper bar, click on the dotted quarter',
    bpm: 56,
    grid: 12,
    bars: 2,
    tone: 'warm',
    room: 0.4,
    parts: {
      kick: 'X-----x-----|X-----x---o-',
      snare: rep('---x-----x--'),
      hat: rep('xooxooxooxoo'),
      crash: 'X-----------|------------',
    },
    fill: { kick: 'X-----x-----', snare: '---x----ooxx', tomL: '------x-----', hat: 'xooxoo------' },
  },
  // ---- Christmas ----
  {
    id: 'sleigh-ride',
    name: 'Sleigh ride',
    style: 'Christmas',
    desc: 'jingling sleigh bells over a bright pop beat',
    bpm: 116,
    grid: 16,
    bars: 2,
    tone: 'clean',
    room: 0.3,
    parts: {
      kick: rep('X-------X-x-----'),
      snare: rep('----X-------X---'),
      sleigh: 'X-x-x-x-X-x-x-x-|X-x-x-x-X-x-xxxx',
      tamb: rep('----x-------x---'),
    },
  },
  {
    id: 'jingle-shuffle',
    name: 'Jingle shuffle',
    style: 'Christmas',
    desc: 'swinging Christmas shuffle, sleigh bells on the triplets',
    bpm: 120,
    grid: 12,
    bars: 2,
    tone: 'warm',
    room: 0.3,
    parts: {
      kick: rep('X-----x-----'),
      rim: rep('---x-----x--'),
      sleigh: rep('X-xx-xX-xx-x'),
      ride: rep('o--o-go--o-g'),
    },
  },
  // ---- Sci-fi ----
  {
    id: 'scifi-pulse',
    name: 'Sci-fi pulse',
    style: 'Sci-fi',
    desc: '808 sub, laser snare, ticking hats and computer blips',
    bpm: 104,
    grid: 16,
    bars: 2,
    tone: 'scifi',
    room: 0.3,
    parts: {
      sub: 'X-----x---X-----|X-----x---x---o-',
      snare: rep('----x-------x---'),
      zap: rep('----X-------X---'),
      hat: rep('xgogxgogxgogxgog'),
      blip: '--o-----o--x----|--o---x-----o-o-',
    },
  },
  {
    id: 'space-drift',
    name: 'Space drift',
    style: 'Sci-fi',
    desc: 'slow sub booms, sonar pings and passing air',
    bpm: 70,
    grid: 16,
    bars: 2,
    tone: 'scifi',
    room: 0.6,
    parts: {
      sub: 'X---------------|--------o-------',
      blip: 'x---------------|--------g-------',
      air: '----------------|x---------------',
      rim: '------------g---|------g-----g---',
      shaker: 'g---g---g---g---|g---g---g---g---',
    },
  },
]

export const beatById = (id: string | null | undefined) => BEATS.find((b) => b.id === id) ?? null

/** One hit of a rendered beat: when (in steps from the loop's start), which voice, how hard (1–127). */
export interface Hit {
  step: number
  voice: BeatVoice
  vel: number
}

/**
 * The hits for `bars` looper bars of a beat, in step order: the pattern repeats; the crash only sounds on the
 * loop's first bar; the fill (if any) is the whole last bar when there are 2 bars or more.
 */
export function beatHits(def: BeatDef, bars: number): Hit[] {
  const hits: Hit[] = []
  for (let bar = 0; bar < bars; bar++) {
    const fill = def.fill && bars >= 2 && bar === bars - 1
    const parts = fill ? def.fill! : def.parts
    const pb = fill ? 0 : bar % def.bars
    for (const [voice, pat] of Object.entries(parts) as [BeatVoice, string][]) {
      if (voice === 'crash' && bar !== 0) continue
      const s = steps(pat).slice(pb * def.grid, (pb + 1) * def.grid)
      for (let k = 0; k < s.length; k++) {
        const vel = VEL[s[k]]
        if (vel) hits.push({ step: bar * def.grid + k, voice, vel })
      }
    }
  }
  return hits.sort((a, b) => a.step - b.step)
}

/**
 * How many bars, and at what tempo, a beat plays to fill a loop of `loopSec` exactly at about `bpm`: the whole
 * number of 4-beat bars nearest to it (at least 1), the tempo nudged so they fit to the sample.
 */
export function fitBars(loopSec: number, bpm: number): { bars: number; bpm: number } {
  const bar = 240 / bpm
  const bars = Math.max(1, Math.round(loopSec / bar))
  return { bars, bpm: (bars * 240) / loopSec }
}
