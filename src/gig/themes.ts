// Gig themes: a theme picks the pad sounds (all 16 slots; the board shows as many as the pad count) and
// which ready-made ideas the ideas card shows. Ideas written by Claude follow the theme too.
import { soundName } from './sounds'

export type ThemeId = 'ambient' | 'xmas' | 'scifi'

export interface PadPreset {
  name: string
  mode: 'shot' | 'loop'
  vol: number
  sound: string
}

export interface GigTheme {
  id: ThemeId
  name: string
  /** One line for the picker. */
  blurb: string
  /** For Claude: the feel of a set in this theme. */
  brief: string
  pads: PadPreset[]
}

const pad = (sound: string, mode: 'shot' | 'loop' = 'shot', vol = 1): PadPreset => ({ name: soundName(sound), mode, vol, sound })

export const MAX_PADS = 16
export const PAD_COUNTS = [4, 8, 12, 16] as const

export const THEMES: GigTheme[] = [
  {
    id: 'ambient',
    name: 'Ambient',
    blurb: 'Slow, warm and spacious, in A minor.',
    brief: 'Chilled ambient music: slow tempos, long notes, reverb and delay, beds and textures, A minor and nearby keys.',
    pads: [
      pad('drum:kick'),
      pad('drum:snare'),
      pad('drum:hatClosed', 'shot', 0.8),
      pad('drum:rimshot', 'shot', 0.9),
      pad('amb:pad', 'loop', 0.8),
      pad('vox:ooh', 'loop', 0.7),
      pad('amb:bell', 'shot', 0.8),
      pad('amb:texture', 'loop', 0.6),
      pad('amb:shimmer', 'loop', 0.7),
      pad('amb:drone', 'loop', 0.7),
      pad('amb:swell', 'shot', 0.8),
      pad('vox:choir', 'loop', 0.7),
      pad('vox:hum', 'loop', 0.7),
      pad('fx:riser', 'shot', 0.8),
      pad('fx:revcrash', 'shot', 0.8),
      pad('drum:crash', 'shot', 0.8),
    ],
  },
  {
    id: 'xmas',
    name: 'Christmas party',
    blurb: 'Festive and fun: sleigh bells, glockenspiel, church bells and a carol choir, in C major.',
    brief:
      'A Christmas party: festive, warm and fun, mid tempos for a party and slow ones for a cosy moment, major keys (C and G). Traditional carols in the public domain (Jingle Bells, Deck the Halls, We Wish You a Merry Christmas, O Christmas Tree) are welcome; give their chords, not long melodies.',
    pads: [
      pad('drum:kick'),
      pad('drum:snare'),
      pad('xmas:jingle', 'shot', 0.8),
      pad('xmas:sleigh', 'shot', 0.8),
      pad('xmas:choir', 'loop', 0.7),
      pad('xmas:glock', 'shot', 0.8),
      pad('xmas:chimes', 'shot', 0.8),
      pad('xmas:snow', 'loop', 0.6),
      pad('drum:hatClosed', 'shot', 0.8),
      pad('drum:crash', 'shot', 0.8),
      pad('amb:bell', 'shot', 0.8),
      pad('amb:swell', 'shot', 0.8),
      pad('vox:stab', 'shot', 0.8),
      pad('fx:riser', 'shot', 0.8),
      pad('fx:impact', 'shot', 0.8),
      pad('drum:hatOpen', 'shot', 0.8),
    ],
  },
  {
    id: 'scifi',
    name: 'Sci-fi',
    blurb: 'Deep space: analog synths, arps, lasers and a distant choir, in D minor at 120 BPM.',
    brief:
      'A sci-fi soundtrack set: deep space, retro analog synths (think 80s film scores and synthwave), pulsing arpeggios and bass at 120 BPM, vast drones, eerie choirs and the odd laser or radio beep. D minor (Dm, Bb, C, Am, Gm), the Dorian and natural minor feel; long delays and reverb on the guitar.',
    pads: [
      pad('drum:kick'),
      pad('drum:snare'),
      pad('beat:scifi-pulse', 'loop', 0.8),
      pad('sci:laser', 'shot', 0.8),
      pad('sci:pad', 'loop', 0.8),
      pad('sci:arp', 'loop', 0.7),
      pad('sci:bass', 'loop', 0.8),
      pad('sci:drone', 'loop', 0.7),
      pad('sci:choir', 'loop', 0.7),
      pad('sci:data', 'loop', 0.6),
      pad('sci:beeps', 'shot', 0.5),
      pad('sci:robot', 'shot', 0.8),
      pad('sci:sweep', 'shot', 0.8),
      pad('sci:impact', 'shot', 0.8),
      pad('fx:subdrop', 'shot', 0.8),
      pad('drum:crash', 'shot', 0.8),
    ],
  },
]

export const themeById = (id: string | undefined): GigTheme => THEMES.find((t) => t.id === id) ?? THEMES[0]
