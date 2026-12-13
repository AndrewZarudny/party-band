// The Theory learning path: six units of short lessons, then a final check. Content only.
import type { Skill } from './questions'
import { midiAt } from './notes'

export interface LearnSpot {
  string: number
  fret: number
  label?: string
  kind?: 'root' | 'scale' | 'chord' | 'target'
}

export interface LearnCard {
  text: string
  board?: { spots: LearnSpot[]; to?: number }
  sound?: { midis: number[]; together?: boolean; label: string }
}

export interface TheoryLesson {
  id: string
  title: string
  goal: string // "You can ..." after passing
  skill: Skill
  learn: LearnCard[]
  gens: string[] // question generators (questions.ts), drawn in turn
}

export interface Unit {
  id: string
  title: string
  why: string // why it matters for an ambient player
  lessons: TheoryLesson[]
}

export const GOAL = 'Know why your ambient parts work: find any note, build chords and scales from intervals, and choose color chords and modes on purpose.'

export const QUESTIONS_PER_LESSON = 8
export const PASS = 0.8 // 7 of 8 rounds up to 0.875; 6 of 8 is 0.75 and fails
export const FINAL_ID = 'final'
export const FINAL_QUESTIONS = 16

const s = (string: number, fret: number, kind: LearnSpot['kind'] = 'scale', label?: string): LearnSpot => ({ string, fret, kind, ...(label ? { label } : {}) })

export const UNITS: Unit[] = [
  {
    id: 'u1',
    title: 'The fretboard map',
    why: 'Every other idea lands on the neck. Knowing note names turns shapes into choices.',
    lessons: [
      {
        id: 'alphabet',
        title: 'The musical alphabet',
        goal: 'You can count half and whole steps from any note.',
        skill: 'notes',
        learn: [
          { text: 'Music uses 12 notes, then repeats: C C# D Eb E F F# G G# A Bb B, then C again. On guitar, one fret = one half step. Two frets = a whole step.' },
          {
            text: 'The letters A to G are the natural notes. Between most of them sits a sharp/flat, except E–F and B–C, which are only one fret apart. That one fact explains half of the neck.',
            board: { spots: [s(0, 0, 'root', 'E'), s(0, 1, 'target', 'F'), s(1, 2, 'root', 'B'), s(1, 3, 'target', 'C')], to: 5 },
          },
          { text: 'A sharp (#) raises a note one fret, a flat (b) lowers it one fret. F# and Gb are the same fret with two names.', sound: { midis: [midiAt(0, 0), midiAt(0, 1), midiAt(0, 2)], label: 'Hear E, F, F#' } },
        ],
        gens: ['halfWhole', 'noSharp', 'halfWhole', 'halfWhole'],
      },
      {
        id: 'low-strings',
        title: 'Notes on the low E and A strings',
        goal: 'You can name and find any natural note on the two bass strings.',
        skill: 'notes',
        learn: [
          {
            text: 'Learn these two strings and you can find the root of almost any chord or scale. The dots help: on the low E, fret 3 is G, 5 is A, 7 is B, 8 is C, 10 is D, 12 is E again.',
            board: { spots: [s(0, 3, 'scale', 'G'), s(0, 5, 'scale', 'A'), s(0, 7, 'scale', 'B'), s(0, 8, 'scale', 'C'), s(0, 10, 'scale', 'D'), s(0, 12, 'root', 'E')], to: 12 },
          },
          {
            text: 'The A string: fret 2 is B, 3 is C, 5 is D, 7 is E, 8 is F, 10 is G, 12 is A.',
            board: { spots: [s(1, 2, 'scale', 'B'), s(1, 3, 'scale', 'C'), s(1, 5, 'scale', 'D'), s(1, 7, 'scale', 'E'), s(1, 8, 'scale', 'F'), s(1, 10, 'scale', 'G'), s(1, 12, 'root', 'A')], to: 12 },
          },
        ],
        gens: ['findOnLowStrings', 'nameOnLowStrings'],
      },
      {
        id: 'octaves',
        title: 'Octave shapes',
        goal: 'You can move any note to the next octave without counting.',
        skill: 'notes',
        learn: [
          {
            text: 'An octave is the same note, twice as high. Shape: two strings up, two frets up. From the low E string at fret 5 (A), the octave is the D string at fret 7.',
            board: { spots: [s(0, 5, 'root', 'A'), s(2, 7, 'target', 'A')], to: 9 },
            sound: { midis: [midiAt(0, 5), midiAt(2, 7)], label: 'Hear the octave' },
          },
          {
            text: 'The G and B strings are tuned a major 3rd apart (every other pair is a 4th), so any shape that crosses onto the B string shifts up one fret: from the D or G string, it is two strings up and three frets up.',
            board: { spots: [s(2, 5, 'root', 'G'), s(4, 8, 'target', 'G'), s(3, 4, 'root', 'B'), s(5, 7, 'target', 'B')], to: 9 },
          },
        ],
        gens: ['octaveShape', 'octaveShape', 'nameOnLowStrings'],
      },
    ],
  },
  {
    id: 'u2',
    title: 'Intervals',
    why: 'Intervals are the distance between two notes. Chords, scales and melodies are all built from them.',
    lessons: [
      {
        id: 'interval-names',
        title: 'Naming intervals',
        goal: 'You know every interval by its number of frets.',
        skill: 'intervals',
        learn: [
          { text: 'Count frets from the lower note: 3 = minor 3rd, 4 = major 3rd, 5 = perfect 4th, 7 = perfect 5th, 9 = major 6th, 10 = minor 7th, 11 = major 7th, 12 = octave.' },
          { text: 'The 3rds decide major or minor. The 5th is the strong, neutral partner of the root. The 7ths and 6ths add color.', sound: { midis: [57, 60, 57, 61], label: 'Hear a minor 3rd, then a major 3rd' } },
        ],
        gens: ['intervalFrets', 'intervalBetween'],
      },
      {
        id: 'interval-shapes',
        title: 'Interval shapes on the neck',
        goal: 'You can play a 3rd, 4th, 5th or octave above any note.',
        skill: 'intervals',
        learn: [
          {
            text: 'On neighbouring strings (not crossing to B): same fret = 4th, two frets up = 5th, one fret back = major 3rd, two frets back = minor 3rd.',
            board: { spots: [s(0, 5, 'root', 'A'), s(1, 5, 'scale', '4'), s(1, 7, 'target', '5'), s(1, 4, 'scale', '3'), s(1, 3, 'scale', 'b3')], to: 9 },
          },
          { text: 'Root plus 5th is the power chord. Add the octave on top and it rings like a drone.', sound: { midis: [midiAt(0, 5), midiAt(1, 7), midiAt(2, 7)], together: true, label: 'Hear root, 5th, octave' } },
        ],
        gens: ['intervalShape'],
      },
      {
        id: 'interval-ear',
        title: 'Hearing intervals',
        goal: 'You can tell a 3rd, 4th, 5th and octave apart by ear.',
        skill: 'ear',
        learn: [
          { text: 'Minor 3rd: dark and soft. Major 3rd: bright and sweet.', sound: { midis: [52, 55, 52, 56], label: 'Hear both' } },
          { text: 'Perfect 4th: open, "Here Comes the Bride". Perfect 5th: hollow and strong. Octave: the same note, higher.', sound: { midis: [52, 57, 52, 59, 52, 64], label: 'Hear 4th, 5th, octave' } },
        ],
        gens: ['hearInterval'],
      },
    ],
  },
  {
    id: 'u3',
    title: 'The major scale and keys',
    why: 'The major scale is the ruler every other scale and chord is measured against.',
    lessons: [
      {
        id: 'major-scale',
        title: 'The major scale formula',
        goal: 'You can build a major scale from any note.',
        skill: 'scales',
        learn: [
          {
            text: 'Whole, whole, half, whole, whole, whole, half. Play it on one string to see it: from the open low E, frets 0 2 4 5 7 9 11 12 give E major.',
            board: { spots: [0, 2, 4, 5, 7, 9, 11, 12].map((f, i) => s(0, f, i === 0 || i === 7 ? 'root' : 'scale', String(i + 1 > 7 ? 1 : i + 1))), to: 12 },
            sound: { midis: [0, 2, 4, 5, 7, 9, 11, 12].map((f) => midiAt(0, f)), label: 'Hear E major' },
          },
          { text: 'Each note gets the next letter, so G major is G A B C D E F#: one sharp, because F must be raised to keep the pattern.' },
        ],
        gens: ['stepPattern', 'scaleDegree', 'wrongNoteInScale'],
      },
      {
        id: 'degrees',
        title: 'Scale degrees on the neck',
        goal: 'You can find the 3rd, 5th and 7th of a key around its root.',
        skill: 'scales',
        learn: [
          {
            text: 'Numbers name the job of each note. Around a root on the low E string, the 5th is one string up and two frets up, the 3rd is one string up and one fret back, the 7th is two strings up and one fret down.',
            board: { spots: [s(0, 3, 'root', '1'), s(1, 5, 'target', '5'), s(1, 2, 'scale', '3'), s(2, 4, 'scale', '7')], to: 7 },
          },
          { text: 'The 3rd makes it major or minor, the 5th makes it solid, the 7th makes it dreamy. Ambient players lean on 5ths and 7ths.' },
        ],
        gens: ['degreeOnNeck', 'scaleDegree'],
      },
      {
        id: 'keys',
        title: 'Keys and the circle of fifths',
        goal: 'You know how many sharps or flats the common keys have.',
        skill: 'keys',
        learn: [
          { text: 'Go up a 5th and you add one sharp: C (none), G (1), D (2), A (3), E (4), B (5). Go up a 4th and you add one flat: F (1), Bb (2), Eb (3), Ab (4).' },
          { text: 'Neighbours on the circle share six of their seven notes. That is why moving from G to D or C sounds smooth, and why those chords mix so easily.' },
        ],
        gens: ['keySignature', 'circleNext'],
      },
    ],
  },
  {
    id: 'u4',
    title: 'Chords from the scale',
    why: 'Once you see where chords come from, you can write progressions instead of copying them.',
    lessons: [
      {
        id: 'triads',
        title: 'Building triads',
        goal: 'You can spell any major or minor chord.',
        skill: 'chords',
        learn: [
          { text: 'A triad stacks two 3rds: root, 3rd, 5th. Major = major 3rd + 5th (C E G). Minor = minor 3rd + 5th (C Eb G). Only the middle note moves.', sound: { midis: [48, 52, 55], together: true, label: 'Hear C major' } },
          { text: 'An open C chord is just C E G spread over five strings: C E G C E.', board: { spots: [s(1, 3, 'root', 'C'), s(2, 2, 'chord', 'E'), s(3, 0, 'chord', 'G'), s(4, 1, 'root', 'C'), s(5, 0, 'chord', 'E')], to: 5 } },
        ],
        gens: ['triadNotes', 'thirdQuality', 'triadOnNeck'],
      },
      {
        id: 'key-chords',
        title: 'The chords of a key',
        goal: 'You can list the seven chords of any common key.',
        skill: 'chords',
        learn: [
          { text: 'Build a triad on each note of the major scale using only the scale\'s notes. You always get: I ii iii IV V vi vii°. Big numerals are major, small are minor, ° is diminished.' },
          { text: 'In G: G Am Bm C D Em F#dim. In C: C Dm Em F G Am Bdim. Any chord from that list will sound at home with the others.' },
        ],
        gens: ['chordInKey', 'chordNotInKey'],
      },
      {
        id: 'numerals',
        title: 'Progressions in numerals',
        goal: 'You can move any progression to any key.',
        skill: 'chords',
        learn: [
          { text: 'Numerals let you think in shapes, not letters. I–V–vi–IV is G D Em C in G, and C G Am F in C.' },
          { text: 'Ambient favourites: I–IV (two chords, endless), vi–IV–I–V, and I–iii–IV. Try them slowly with lots of reverb.' },
        ],
        gens: ['progressionInKey', 'numeralOf'],
      },
    ],
  },
  {
    id: 'u5',
    title: 'Minor keys and pentatonics',
    why: 'The pentatonic box you already play is a scale with a key and a home note.',
    lessons: [
      {
        id: 'relative-minor',
        title: 'Relative minor',
        goal: 'You can find the minor key that shares notes with any major key.',
        skill: 'keys',
        learn: [
          { text: 'The 6th note of a major scale is the home of its relative minor. C major and A minor use the same seven notes; only the resting note changes.' },
          { text: 'Shortcut on the neck: three frets down from the major root (a minor 3rd).', board: { spots: [s(0, 8, 'root', 'C'), s(0, 5, 'target', 'Am')], to: 9 } },
        ],
        gens: ['relativeMinor'],
      },
      {
        id: 'minor-pent',
        title: 'The minor pentatonic',
        goal: 'You know what the minor pentatonic box is made of.',
        skill: 'scales',
        learn: [
          {
            text: 'Minor pentatonic = 1 b3 4 5 b7. Five notes with no clashing half steps, which is why every note sounds safe. Box 1 of A minor pentatonic starts at fret 5.',
            board: {
              spots: [s(0, 5, 'root', 'A'), s(0, 8), s(1, 5), s(1, 7), s(2, 5), s(2, 7, 'root', 'A'), s(3, 5), s(3, 7), s(4, 5), s(4, 8), s(5, 5, 'root', 'A'), s(5, 8)],
              to: 9,
            },
          },
        ],
        gens: ['minorPentNotes', 'pentBox'],
      },
      {
        id: 'major-pent',
        title: 'Major pentatonic from the same box',
        goal: 'You can play major pentatonic using the box you already know.',
        skill: 'scales',
        learn: [
          { text: 'Major pentatonic = 1 2 3 5 6. C major pentatonic has the same notes as A minor pentatonic: the same box, but rest on C instead of A.' },
          { text: 'For ambient: over a major chord, use the major pentatonic of that chord. It sounds open and calm, with no sour notes.' },
        ],
        gens: ['majorPentShare', 'relativeMinor'],
      },
    ],
  },
  {
    id: 'u6',
    title: 'Color for ambient',
    why: 'The sound of ambient guitar comes from open chords, added notes and modes. Here is the theory behind them.',
    lessons: [
      {
        id: 'sus-add',
        title: 'Sus and add9 chords',
        goal: 'You can turn any chord into a floating sus2, sus4 or add9.',
        skill: 'color',
        learn: [
          { text: 'sus2 swaps the 3rd for the 2nd (D E A), sus4 swaps it for the 4th (D G A). With no 3rd the chord is neither happy nor sad: it floats.', sound: { midis: [50, 52, 57, 62], together: true, label: 'Hear Dsus2' } },
          { text: 'add9 keeps the 3rd and adds the 2nd an octave up (D F# A E). Bright and shimmering.', sound: { midis: [50, 57, 62, 66, 64], together: true, label: 'Hear Dadd9' } },
        ],
        gens: ['susNotes', 'susWhy'],
      },
      {
        id: 'sevenths',
        title: 'Seventh chords',
        goal: 'You know maj7, m7 and 7 by their notes and their mood.',
        skill: 'color',
        learn: [
          { text: 'maj7 adds the major 7th (one fret below the octave): dreamy. m7 adds the minor 7th to a minor chord: mellow. 7 adds the minor 7th to a major chord: tense, wants to move.', sound: { midis: [48, 52, 55, 59], together: true, label: 'Hear Cmaj7' } },
          { text: 'An easy ambient trick: play the triad, then let the 7th ring on a higher string.' },
        ],
        gens: ['seventhNotes', 'seventhKind'],
      },
      {
        id: 'modes',
        title: 'Modes with one color note',
        goal: 'You can pick Lydian, Dorian or Mixolydian on purpose.',
        skill: 'color',
        learn: [
          { text: 'A mode is a scale with one note changed from major or minor. That one note is the color. Lydian = major with a #4 (floating, the classic ambient sound). Mixolydian = major with a b7 (warm). Dorian = minor with a major 6th (hopeful).' },
          { text: 'To hear a mode, drone the root and lean on the color note. Over an open D drone, D Lydian\'s G# gives instant space.', sound: { midis: [50, 62, 64, 66, 68, 69], label: 'Hear D Lydian' } },
        ],
        gens: ['modeColor', 'modeColorOnNeck'],
      },
      {
        id: 'drones',
        title: 'Drones and pedal tones',
        goal: 'You can choose chords that sit well over an open-string drone.',
        skill: 'color',
        learn: [
          { text: 'A drone is a note that keeps ringing while the chords change, often an open string. Chords that contain the drone note blend; the others create tension against it.' },
          { text: 'In D major, an open D rings well under D, G and Bm, because all three contain a D.', sound: { midis: [50, 55, 59, 62], together: true, label: 'Hear G over a D drone' } },
        ],
        gens: ['droneFit', 'triadNotes'],
      },
    ],
  },
]

export const LESSONS: TheoryLesson[] = UNITS.flatMap((u) => u.lessons)
export const lessonById = (id: string) => LESSONS.find((l) => l.id === id)
export const unitOf = (id: string) => UNITS.find((u) => u.lessons.some((l) => l.id === id))

/** The final check draws from every lesson. */
export const FINAL_GENS = LESSONS.flatMap((l) => l.gens.slice(0, 1))
