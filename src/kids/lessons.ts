// Kids mode: the lessons. Written for a child of about 8: one idea at a time, few words, always something to play.
// Five planets; every lesson takes 3 to 5 minutes. Songs are old tunes in the public domain, in G, on the thin strings.

export interface KidNote {
  s: number // string, 0 = low E (as everywhere in the app)
  f: number // fret
  b?: number // length in beats, 1 when missing
  w?: string // the word sung on it
}

export type GuitarPart = 'head' | 'neck' | 'body' | 'strings'
export type Art = 'guitar' | 'hand' | 'strings' | 'press' | 'rocket'

export type Step =
  | { k: 'say'; text: string; art: Art; hear?: KidNote[] }
  | { k: 'check'; text: string; items: string[] }
  | { k: 'part'; part: GuitarPart; text: string }
  | { k: 'finger'; n: 1 | 2 | 3 | 4; text: string }
  | { k: 'ear'; text: string; notes: [number, number] } // two sounds: is the second higher or lower?
  | { k: 'notes'; text: string; notes: KidNote[]; hunt?: boolean; song?: { bpm: number } } // hunt: only the name shows at first
  | { k: 'beat'; text: string; bpm: number; hits: number[]; beats: number; words?: string[]; chord?: KidChord }
  | { k: 'chord'; text: string; seq: KidChord[] }

export interface KidLesson {
  id: string
  title: string
  steps: Step[]
}

export interface Planet {
  id: string
  title: string
  colour: string
  sticker: string // earned when every lesson here is done
  stickerName: string
  lessons: KidLesson[]
}

export type KidChord = 'C' | 'G' | 'Em'

/** Small shapes on the thin strings, one finger each. -1: don't play that string. */
export const KID_CHORDS: Record<KidChord, { frets: number[]; finger: number; tip: string }> = {
  C: { frets: [-1, -1, -1, 0, 1, 0], finger: 1, tip: 'Strum only the 3 thinnest strings.' },
  G: { frets: [-1, -1, 0, 0, 0, 3], finger: 3, tip: 'Strum only the 4 thinnest strings.' },
  Em: { frets: [-1, -1, 2, 0, 0, 0], finger: 2, tip: 'Strum only the 4 thinnest strings.' },
}

export const STRING_LETTERS = ['E', 'A', 'D', 'G', 'B', 'E']
export const STRING_WORDS = ['thick E', 'A', 'D', 'G', 'B', 'thin E']

const open = (...ss: number[]): KidNote[] => ss.map((s) => ({ s, f: 0 }))
const on = (s: number, ...fs: number[]): KidNote[] => fs.map((f) => ({ s, f }))

// The notes of the songs, by letter: where they are on the thin strings.
const AT: Record<string, [number, number]> = { d: [2, 0], G: [3, 0], A: [3, 2], B: [4, 0], C: [4, 1], D: [4, 3], E: [5, 0] }

/** "B A G:2" with words "Hot cross buns": one note per letter, `:n` its length in beats. */
export function tune(notes: string, words: string): KidNote[] {
  const w = words.split(' ')
  return notes.split(/\s+/).map((x, i) => {
    const [letter, len] = x.split(':')
    const [s, f] = AT[letter]
    return { s, f, b: len ? Number(len) : 1, w: w[i] }
  })
}

export const HOT_CROSS_BUNS = tune('B A G:2 B A G:2 G:0.5 G:0.5 G:0.5 G:0.5 A:0.5 A:0.5 A:0.5 A:0.5 B A G:2', 'Hot cross buns! Hot cross buns! One a pen- ny, two a pen- ny, hot cross buns!')
export const MARY = tune(
  'B A G A B B B:2 A A A:2 B D D:2 B A G A B B B B A A B A G:4',
  'Ma- ry had a lit- tle lamb, lit- tle lamb, lit- tle lamb. Ma- ry had a lit- tle lamb, its fleece was white as snow.',
)
export const ODE = tune('B B C D D C B A G G A B B:1.5 A:0.5 A:2 B B C D D C B A G G A B A:1.5 G:0.5 G:2', '')
export const TWINKLE = tune(
  'G G D D E E D:2 C C B B A A G:2 D D C C B B A:2 D D C C B B A:2 G G D D E E D:2 C C B B A A G:2',
  'Twin- kle, twin- kle, lit- tle star, how I won- der what you are. Up a- bove the world so high, like a dia- mond in the sky. Twin- kle, twin- kle, lit- tle star, how I won- der what you are.',
)
export const JINGLE = tune(
  'B B B:2 B B B:2 B D G A B:4 C C C C C B B B B A A B A:2 D:2 B B B:2 B B B:2 B D G A B:4 C C C C C B B B D D C A G:4',
  'Jin- gle bells, jin- gle bells, jin- gle all the way! Oh what fun it is to ride in a one- horse o- pen sleigh, hey! Jin- gle bells, jin- gle bells, jin- gle all the way! Oh what fun it is to ride in a one- horse o- pen sleigh!',
)

export const PLANETS: Planet[] = [
  {
    id: 'launch',
    title: 'Launch Pad',
    colour: '#ff8a5b',
    sticker: '🚀',
    stickerName: 'Rocket',
    lessons: [
      {
        id: 'hello',
        title: 'Meet your guitar',
        steps: [
          { k: 'say', art: 'guitar', text: "Hi! I'm Pick. Let's fly to five planets and learn guitar on the way." },
          { k: 'part', part: 'head', text: 'The top of the guitar is the head. Tap the head!' },
          { k: 'part', part: 'neck', text: 'The long part is the neck. Tap the neck!' },
          { k: 'part', part: 'body', text: 'The big part is the body. Tap the body!' },
          { k: 'check', text: 'Get ready like a rock star. Tap each one when you do it.', items: ['I sit up tall', 'The guitar is on my leg', 'My arm rests on the body', 'My shoulders are soft'] },
          { k: 'beat', text: 'Now make some noise! Strum all the strings, one time for each light.', bpm: 60, hits: [0, 1, 2, 3], beats: 4 },
        ],
      },
      {
        id: 'strings',
        title: 'Six strings',
        steps: [
          { k: 'say', art: 'strings', text: 'The thick string makes a low sound, like a bear. The thin string makes a high sound, like a mouse.', hear: open(0, 5) },
          { k: 'say', art: 'strings', text: 'Each string has a name. Say it out loud: Eddie Ate Dynamite, Good Bye Eddie!', hear: open(0, 1, 2, 3, 4, 5) },
          { k: 'notes', text: 'Pluck the string that glows. Go from thick to thin.', notes: open(0, 1, 2, 3, 4, 5) },
          { k: 'notes', text: 'Now go back, from thin to thick.', notes: open(5, 4, 3, 2, 1, 0) },
        ],
      },
      {
        id: 'hunt',
        title: 'String hunt',
        steps: [
          { k: 'notes', text: 'Pluck the string that glows. It jumps around!', notes: open(0, 5, 1, 4, 2, 3) },
          { k: 'notes', hunt: true, text: 'Now I only say the name. Can you find it?', notes: open(0, 1, 5, 3) },
          { k: 'notes', hunt: true, text: 'One more hunt!', notes: open(2, 4, 0, 3, 1, 5) },
        ],
      },
      {
        id: 'high-low',
        title: 'Bear or mouse?',
        steps: [
          { k: 'ear', text: 'Listen to two sounds. Is the second one higher or lower?', notes: [40, 64] },
          { k: 'ear', text: 'And now?', notes: [64, 45] },
          { k: 'ear', text: 'Listen closely!', notes: [50, 59] },
          { k: 'ear', text: 'This one is tricky.', notes: [59, 55] },
          { k: 'notes', text: 'Play it yourself: bear, mouse, bear, mouse!', notes: open(0, 5, 0, 5) },
        ],
      },
    ],
  },
  {
    id: 'beat',
    title: 'Beat Moon',
    colour: '#ffd166',
    sticker: '🤖',
    stickerName: 'Robot drummer',
    lessons: [
      {
        id: 'steady',
        title: 'Robot steps',
        steps: [
          { k: 'say', art: 'rocket', text: 'Music has a beat, like robot steps. Stamp your foot: 1, 2, 3, 4!' },
          { k: 'beat', text: 'Strum one time on each step.', bpm: 66, hits: [0, 1, 2, 3, 4, 5, 6, 7], beats: 8, words: ['1', '2', '3', '4', '1', '2', '3', '4'] },
          { k: 'beat', text: 'Now strum only on 1 and 3.', bpm: 66, hits: [0, 2, 4, 6], beats: 8, words: ['1', '2', '3', '4', '1', '2', '3', '4'] },
        ],
      },
      {
        id: 'snacks',
        title: 'Snack rhythms',
        steps: [
          { k: 'say', art: 'rocket', text: 'Words have rhythm! "Pie" is one strum. "Ap-ple" is two quick strums. Say: pie, pie, ap-ple, pie.' },
          { k: 'beat', text: 'Strum the snacks: pie, pie, ap-ple, pie.', bpm: 60, hits: [0, 1, 2, 2.5, 3], beats: 4, words: ['pie', 'pie', 'ap-ple', 'pie'] },
          { k: 'beat', text: 'New snacks: ap-ple, pie, ap-ple, pie.', bpm: 60, hits: [0, 0.5, 1, 2, 2.5, 3], beats: 4, words: ['ap-ple', 'pie', 'ap-ple', 'pie'] },
        ],
      },
      {
        id: 'faster',
        title: 'Rocket speed',
        steps: [
          { k: 'beat', text: 'Slow rocket. Strum on each step.', bpm: 60, hits: [0, 1, 2, 3], beats: 4, words: ['1', '2', '3', '4'] },
          { k: 'beat', text: 'Faster!', bpm: 80, hits: [0, 1, 2, 3, 4, 5, 6, 7], beats: 8, words: ['1', '2', '3', '4', '1', '2', '3', '4'] },
          { k: 'beat', text: 'Rocket speed!', bpm: 100, hits: [0, 1, 2, 3, 4, 5, 6, 7], beats: 8, words: ['1', '2', '3', '4', '1', '2', '3', '4'] },
        ],
      },
    ],
  },
  {
    id: 'finger',
    title: 'Finger Planet',
    colour: '#06d6a0',
    sticker: '🦖',
    stickerName: 'Dino guitarist',
    lessons: [
      {
        id: 'fingers',
        title: 'Finger numbers',
        steps: [
          { k: 'say', art: 'hand', text: 'Fingers have numbers. The pointing finger is 1. The little finger is 4. The thumb has no number.' },
          { k: 'finger', n: 1, text: 'Tap finger 1!' },
          { k: 'finger', n: 3, text: 'Tap finger 3!' },
          { k: 'finger', n: 2, text: 'Tap finger 2!' },
          { k: 'say', art: 'press', text: 'Press the string right behind the metal line. Use the tip of your finger.', hear: on(4, 1) },
          { k: 'notes', text: 'Finger 1 on the glowing dot. Press, then pluck!', notes: on(4, 1, 1, 1) },
        ],
      },
      {
        id: 'crab',
        title: 'Crab walk',
        steps: [
          { k: 'notes', text: 'Your fingers are a crab. Walk up: no finger, then 1, 2, 3.', notes: on(4, 0, 1, 2, 3) },
          { k: 'notes', text: 'Walk back down: 3, 2, 1, no finger.', notes: on(4, 3, 2, 1, 0) },
          { k: 'notes', text: 'The crab moves to the thinnest string. Up and down!', notes: on(5, 0, 1, 2, 3, 2, 1, 0) },
        ],
      },
      {
        id: 'three-notes',
        title: 'Three magic notes',
        steps: [
          { k: 'say', art: 'strings', text: 'With three notes you can play a real song. Their names are G, A and B.', hear: tune('G A B', '') },
          { k: 'notes', text: 'Play G, A, B. For A, press with finger 2.', notes: tune('G A B', '') },
          { k: 'notes', text: 'Now B, A, G.', notes: tune('B A G', '') },
          { k: 'notes', text: 'Mix them up!', notes: tune('G B A G A B G', '') },
        ],
      },
    ],
  },
  {
    id: 'song',
    title: 'Song Planet',
    colour: '#4cc9f0',
    sticker: '👽',
    stickerName: 'Alien singer',
    lessons: [
      { id: 'buns', title: 'Hot Cross Buns', steps: songSteps('Your first song! It uses your three magic notes.', HOT_CROSS_BUNS, 84, 6) },
      { id: 'mary', title: 'Mary Had a Little Lamb', steps: songSteps('This one has a new note, D. Press with finger 3.', MARY, 96, 7) },
      { id: 'jingle', title: 'Jingle Bells', steps: songSteps('Jingle all the way! C is finger 1, D is finger 3.', JINGLE, 116, 11) },
      { id: 'ode', title: 'Ode to Joy', steps: songSteps('Beethoven wrote this tune about 200 years ago.', ODE, 100, 8) },
      { id: 'twinkle', title: 'Twinkle, Twinkle', steps: songSteps('A star song for a space traveller.', TWINKLE, 92, 7) },
    ],
  },
  {
    id: 'chord',
    title: 'Chord Galaxy',
    colour: '#c77dff',
    sticker: '🎸',
    stickerName: 'Space rocker',
    lessons: [
      {
        id: 'chord-c',
        title: 'One-finger C',
        steps: [
          { k: 'say', art: 'press', text: 'A chord is many strings at the same time. This one is called C. You need just one finger!' },
          { k: 'chord', text: 'Put finger 1 on the dot. Strum the 3 thinnest strings.', seq: ['C', 'C', 'C', 'C'] },
        ],
      },
      {
        id: 'chord-g',
        title: 'One-finger G',
        steps: [
          { k: 'chord', text: 'New chord: G. Finger 3 on the thinnest string. Strum the 4 thinnest strings.', seq: ['G', 'G', 'G', 'G'] },
          { k: 'chord', text: 'Can you still play C?', seq: ['C', 'C'] },
        ],
      },
      {
        id: 'switch',
        title: 'Chord jump',
        steps: [
          { k: 'chord', text: 'Jump from C to G and back. Take your time.', seq: ['C', 'G', 'C', 'G'] },
          { k: 'chord', text: 'Two strums on each chord.', seq: ['C', 'C', 'G', 'G', 'C', 'C', 'G', 'G'] },
        ],
      },
      {
        id: 'chord-em',
        title: 'Spooky E minor',
        steps: [
          { k: 'chord', text: 'This chord sounds a little spooky. Finger 2 on the D string. Strum the 4 thinnest strings.', seq: ['Em', 'Em', 'Em', 'Em'] },
          { k: 'chord', text: 'Spooky, then happy!', seq: ['Em', 'G', 'Em', 'C'] },
        ],
      },
      {
        id: 'row',
        title: 'Row Your Boat',
        steps: [
          { k: 'chord', text: 'This whole song needs only one chord: C!', seq: ['C', 'C'] },
          {
            k: 'beat',
            text: 'Strum C on each light, and sing!',
            bpm: 76,
            chord: 'C',
            beats: 16,
            hits: Array.from({ length: 16 }, (_, i) => i),
            words: ['Row,', 'row,', 'row your', 'boat', 'gently', 'down the', 'stream.', '♪', 'Merrily,', 'merrily,', 'merrily,', 'merrily,', 'life is', 'but a', 'dream.', '♪'],
          },
        ],
      },
    ],
  },
]

/** A song lesson: hear it, learn the first line, then play it all. */
function songSteps(intro: string, song: KidNote[], bpm: number, firstLine: number): Step[] {
  return [
    { k: 'say', art: 'rocket', text: `${intro} Listen first!`, hear: song },
    { k: 'notes', text: 'Learn the start. Play the glowing note. No rush!', notes: song.slice(0, firstLine) },
    { k: 'notes', text: 'Now the whole song. The dots wait for you.', notes: song, song: { bpm } },
  ]
}

export const KID_LESSONS: KidLesson[] = PLANETS.flatMap((p) => p.lessons)
export const kidLesson = (id: string) => KID_LESSONS.find((l) => l.id === id)
export const planetOf = (id: string) => PLANETS.find((p) => p.lessons.some((l) => l.id === id))
