// Gig themes: a theme picks the pad sounds (all 16 slots; the board shows as many as the pad count) and
// which ready-made ideas the ideas card shows. Ideas written by Claude follow the theme too.
import { soundName } from './sounds'

export type ThemeId = 'ambient' | 'xmas' | 'scifi' | 'jazz' | 'blues' | 'altrock' | 'pop' | 'party'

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
  {
    id: 'jazz',
    name: 'Jazz',
    blurb: 'A late-night club: Rhodes, walking bass, vibes and horns, ii-V-I in F, swing at 100 to 130 BPM.',
    brief:
      'A small jazz club late at night: swing and bossa nova, ii-V-I changes in F and Bb (Gm7 C7 Fmaj7, Dm7 G7 Cmaj7), seventh and ninth chords, a warm clean or jazz tone, short comping and simple melodies with chromatic approach notes. Keep it beginner friendly: shell voicings (root, 3rd and 7th) and the major and minor pentatonic.',
    pads: [
      pad('beat:jazz-swing', 'loop', 0.8),
      pad('beat:bossa', 'loop', 0.8),
      pad('drum:ride', 'shot', 0.8),
      pad('drum:rimshot', 'shot', 0.9),
      pad('jazz:comp', 'loop', 0.7),
      pad('jazz:walk', 'loop', 0.8),
      pad('jazz:rhodes', 'shot', 0.8),
      pad('jazz:vibes', 'shot', 0.8),
      pad('jazz:horns', 'shot', 0.8),
      pad('jazz:scat', 'shot', 0.8),
      pad('drum:kick'),
      pad('drum:snare', 'shot', 0.8),
      pad('drum:crash', 'shot', 0.7),
      pad('drum:hatOpen', 'shot', 0.7),
      pad('fx:revcrash', 'shot', 0.7),
      pad('fx:vinyl', 'shot', 0.8),
    ],
  },
  {
    id: 'blues',
    name: 'Blues',
    blurb: 'A juke joint: shuffle, Hammond organ, harmonica and a stop-time band hit, in E.',
    brief:
      'A blues bar: the 12-bar blues in E and A (E7 A7 B7), shuffle and slow 12/8 grooves, dominant seventh chords, the minor pentatonic and blues scale with bends and call and response. Crunchy or clean tones, a little drive. Classic public-domain style turnarounds are welcome.',
    pads: [
      pad('beat:shuffle', 'loop', 0.8),
      pad('beat:slow-blues', 'loop', 0.8),
      pad('drum:kick'),
      pad('drum:snare', 'shot', 0.9),
      pad('blues:organ', 'loop', 0.7),
      pad('blues:bass', 'loop', 0.8),
      pad('blues:harp', 'shot', 0.8),
      pad('blues:piano', 'shot', 0.8),
      pad('blues:stab', 'shot', 0.8),
      pad('drum:hatClosed', 'shot', 0.8),
      pad('drum:ride', 'shot', 0.8),
      pad('drum:crash', 'shot', 0.8),
      pad('jazz:horns', 'shot', 0.7),
      pad('party:cheer', 'shot', 0.6),
      pad('fx:vinyl', 'shot', 0.8),
      pad('drum:tomLow', 'shot', 0.9),
    ],
  },
  {
    id: 'altrock',
    name: 'Alternative rock',
    blurb: 'Heavy and loud like early-2000s alt and nu-metal: DJ scratches, dark piano and big drums, in D minor.',
    brief:
      'Early-2000s alternative rock and nu-metal: heavy, syncopated riffs on the low strings (drop D works well: low E tuned down to D), power chords, a dark piano or synth hook, DJ scratches and a big chorus. D minor and D power chords (D5 F5 G5 A#5 C5), 95 to 140 BPM. Write original riffs in the style: never copy real songs.',
    pads: [
      pad('beat:nu-metal', 'loop', 0.8),
      pad('beat:alt-drive', 'loop', 0.8),
      pad('drum:kick'),
      pad('drum:snare'),
      pad('alt:piano', 'loop', 0.8),
      pad('alt:scratch', 'shot', 0.8),
      pad('alt:backspin', 'shot', 0.8),
      pad('alt:shout', 'shot', 0.8),
      pad('alt:feedback', 'shot', 0.6),
      pad('alt:glitch', 'shot', 0.7),
      pad('fx:subdrop', 'shot', 0.8),
      pad('fx:impact', 'shot', 0.8),
      pad('drum:crash', 'shot', 0.8),
      pad('fx:riser', 'shot', 0.7),
      pad('fx:revcrash', 'shot', 0.7),
      pad('drum:tomLow', 'shot', 0.9),
    ],
  },
  {
    id: 'pop',
    name: 'Pop',
    blurb: 'Bright and catchy: plucks, a big pad, snaps and vocal chops, on C G Am F at 110 BPM.',
    brief:
      'Modern pop: the four chords everybody knows (I V vi IV: C G Am F, or G D Em C), 95 to 120 BPM, a clean or lightly chorused tone, strummed eighths or simple picked patterns, a short catchy hook. Bright, happy and easy to sing along to.',
    pads: [
      pad('beat:pop', 'loop', 0.8),
      pad('beat:four-floor', 'loop', 0.8),
      pad('pop:snap', 'shot', 0.9),
      pad('drum:kick'),
      pad('pop:pluck', 'loop', 0.7),
      pad('pop:pad', 'loop', 0.7),
      pad('pop:stab', 'shot', 0.8),
      pad('pop:chop', 'shot', 0.8),
      pad('pop:sparkle', 'shot', 0.7),
      pad('vox:oohmaj', 'loop', 0.6),
      pad('drum:snare', 'shot', 0.9),
      pad('drum:hatClosed', 'shot', 0.8),
      pad('fx:riser', 'shot', 0.7),
      pad('fx:down', 'shot', 0.7),
      pad('drum:crash', 'shot', 0.8),
      pad('fx:impact', 'shot', 0.8),
    ],
  },
  {
    id: 'party',
    name: 'Party',
    blurb: 'Get people dancing: disco and house beats, a house bass, sirens, whistles and a cheering crowd, in A minor.',
    brief:
      'A dance party: disco, funk and house at 110 to 126 BPM, one or two chord grooves in A minor or E minor (Am7 to D9, Em7 to A), funky muted sixteenth strumming on the high strings, short riffs, big build-ups and drops with the riser, the crowd and the air horn.',
    pads: [
      pad('beat:disco', 'loop', 0.8),
      pad('beat:party-funk', 'loop', 0.8),
      pad('drum:kick'),
      pad('drum:snare', 'shot', 0.9),
      pad('party:bass', 'loop', 0.8),
      pad('party:stab', 'shot', 0.8),
      pad('fx:horn', 'shot', 0.7),
      pad('party:hey', 'shot', 0.8),
      pad('party:siren', 'shot', 0.7),
      pad('party:whistle', 'shot', 0.7),
      pad('party:cheer', 'shot', 0.7),
      pad('fx:riser', 'shot', 0.7),
      pad('fx:impact', 'shot', 0.8),
      pad('drum:crash', 'shot', 0.8),
      pad('alt:scratch', 'shot', 0.8),
      pad('fx:vinyl', 'shot', 0.8),
    ],
  },
]

export const themeById = (id: string | undefined): GigTheme => THEMES.find((t) => t.id === id) ?? THEMES[0]
