// Question generators for the Theory lessons. Each takes a random source, so tests can seed it.
import { pc } from '../music/theory'
import {
  CHORD_FORMULAS,
  CIRCLE,
  INTERVALS,
  MAJOR_KEYS,
  MAJOR_PENT,
  MINOR_PENT,
  MODES,
  NATURALS,
  NOTE_NAMES,
  NUMERALS,
  STRING_LABEL,
  above,
  chordNotes,
  intervalOf,
  keyChords,
  majorScale,
  midiAt,
  pcOf,
  signature,
  spellScale,
  splitChord,
} from './notes'

export type Rand = () => number
export type Skill = 'notes' | 'intervals' | 'scales' | 'keys' | 'chords' | 'color' | 'ear'

export const SKILL_LABEL: Record<Skill, string> = {
  notes: 'Notes on the neck',
  intervals: 'Intervals',
  scales: 'Scales',
  keys: 'Keys',
  chords: 'Chords',
  color: 'Ambient color',
  ear: 'Ear',
}

export interface Spot {
  string: number
  fret: number
  label?: string
}

interface Base {
  prompt: string
  why: string // shown after the answer
  skill: Skill
  show?: Spot[] // markers on a fretboard next to the question
  listen?: { midis: number[]; together?: boolean } // a sound to hear (ear questions play it at once)
}

export interface ChoiceQ extends Base {
  kind: 'choice'
  options: string[]
  answer: number
  /** The options are chord names (or chord progressions), shown with how to hold them on hover. */
  chordOptions?: boolean
}

export interface FretQ extends Base {
  kind: 'fret'
  pcs: number[] // every one of these must be found (any octave unless midis is set)
  midis?: number[] // exact pitches only (octaves, intervals above a marker)
  strings?: number[] // allowed strings; all when unset
  from: number
  to: number
}

export type Question = ChoiceQ | FretQ

const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length) % xs.length]
const int = (lo: number, hi: number, r: Rand) => lo + Math.floor(r() * (hi - lo + 1))

function shuffle<T>(xs: T[], r: Rand): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** A choice question with the right answer and up to three distinct wrong ones, shuffled. */
function choice(base: Base, right: string, wrong: string[], r: Rand): ChoiceQ {
  const ws = shuffle([...new Set(wrong.filter((w) => w !== right))], r).slice(0, 3)
  const options = shuffle([right, ...ws], r)
  return { ...base, kind: 'choice', options, answer: options.indexOf(right) }
}

const chordChoice = (q: ChoiceQ): ChoiceQ => ({ ...q, chordOptions: true })

const nameOf = (p: number) => NOTE_NAMES[pc(p)]
const easyKeys = ['C', 'G', 'D', 'A', 'E', 'F']

// ---- Unit 1: the fretboard map -------------------------------------------------------------

export function halfWhole(r: Rand): Question {
  const n = pick(NOTE_NAMES, r)
  const whole = r() < 0.5
  const up = whole ? 2 : 1
  const right = nameOf((pcOf(n) ?? 0) + up)
  return choice(
    {
      prompt: `What note is a ${whole ? 'whole step (2 frets)' : 'half step (1 fret)'} above ${n}?`,
      why: `${n} plus ${up} fret${up > 1 ? 's' : ''} is ${right}.${!whole && (n === 'E' || n === 'B') ? ` There is no sharp between ${n} and ${right}.` : ''}`,
      skill: 'notes',
    },
    right,
    [nameOf((pcOf(n) ?? 0) + 3 - up), nameOf((pcOf(n) ?? 0) + up + 1), nameOf((pcOf(n) ?? 0) - up), n],
    r,
  )
}

export function noSharp(r: Rand): Question {
  const pairs = [
    ['E', 'F'],
    ['B', 'C'],
  ]
  const [a, b] = pick(pairs, r)
  return choice(
    { prompt: `Which pair of natural notes is only one fret apart?`, why: `E–F and B–C are the two half steps in the alphabet. Every other pair of letters is two frets apart.`, skill: 'notes' },
    `${a} and ${b}`,
    ['C and D', 'F and G', 'G and A', 'A and B', 'D and E'],
    r,
  )
}

/** Tap a named note on the low E or A string (frets 0 to 12). */
export function findOnLowStrings(r: Rand): Question {
  const s = r() < 0.5 ? 0 : 1
  const n = pick(NATURALS, r)
  const p = pcOf(n) ?? 0
  const fret = pc(p - midiAt(s, 0))
  return {
    kind: 'fret',
    prompt: `Tap ${n} on the ${STRING_LABEL[s]} string.`,
    why: `${n} sits at fret ${fret}${fret + 12 <= 12 ? ` (and ${fret + 12})` : ''} on the ${STRING_LABEL[s]} string.`,
    skill: 'notes',
    pcs: [p],
    strings: [s],
    from: 0,
    to: 12,
  }
}

export function nameOnLowStrings(r: Rand): Question {
  const s = r() < 0.5 ? 0 : 1
  const fret = pick([0, 1, 3, 5, 7, 8, 10, 12], r)
  const right = nameOf(midiAt(s, fret))
  return choice(
    { prompt: `What note is this?`, why: `Fret ${fret} on the ${STRING_LABEL[s]} string is ${right}. Count up from the open string, or use the dots: 5 on E is A, 7 on A is E.`, skill: 'notes', show: [{ string: s, fret, label: '?' }] },
    right,
    [nameOf(midiAt(s, fret) + 1), nameOf(midiAt(s, fret) - 1), nameOf(midiAt(s, fret) + 2), nameOf(midiAt(s, fret) - 2)],
    r,
  )
}

/** The octave shape: two strings up, two frets up (three across the B string). */
export function octaveShape(r: Rand): Question {
  const s = int(0, 3, r)
  const fret = int(1, 7, r)
  const m = midiAt(s, fret)
  const shift = s + 2 >= 4 && s < 4 ? 3 : 2
  return {
    kind: 'fret',
    prompt: `Tap the same note one octave higher.`,
    why: `Two strings up, ${shift} frets up${shift === 3 ? ' (one more fret, because the G-to-B string gap is a major 3rd)' : ''}: string ${STRING_LABEL[s + 2]}, fret ${fret + shift}.`,
    skill: 'notes',
    show: [{ string: s, fret, label: nameOf(m) }],
    pcs: [pc(m)],
    midis: [m + 12],
    from: 0,
    to: 12,
  }
}

// ---- Unit 2: intervals ---------------------------------------------------------------------

const TAUGHT = [1, 2, 3, 4, 5, 7, 9, 10, 11, 12]

export function intervalFrets(r: Rand): Question {
  const iv = intervalOf(pick(TAUGHT, r))
  const askFrets = r() < 0.5
  if (askFrets)
    return choice(
      { prompt: `How many frets (half steps) is a ${iv.name}?`, why: `A ${iv.name} is ${iv.semis} half steps.`, skill: 'intervals' },
      String(iv.semis),
      [String(iv.semis + 1), String(iv.semis - 1), String(iv.semis + 2), String(iv.semis - 2)].filter((x) => Number(x) > 0),
      r,
    )
  return choice(
    { prompt: `${iv.semis} half steps make which interval?`, why: `${iv.semis} half steps is a ${iv.name}.`, skill: 'intervals' },
    iv.name,
    INTERVALS.filter((x) => x.semis > 0 && Math.abs(x.semis - iv.semis) <= 3).map((x) => x.name),
    r,
  )
}

export function intervalBetween(r: Rand): Question {
  const root = pick(['C', 'D', 'E', 'F', 'G', 'A'], r)
  const iv = intervalOf(pick([3, 4, 5, 7, 9, 10, 11], r))
  const top = above(root, iv.semis)
  return choice(
    { prompt: `${root} up to ${top} is which interval?`, why: `${root} to ${top} is ${iv.semis} half steps: a ${iv.name}.`, skill: 'intervals' },
    iv.name,
    INTERVALS.filter((x) => x.semis > 0 && x.semis < 12 && Math.abs(x.semis - iv.semis) <= 2).map((x) => x.name),
    r,
  )
}

/** Tap an interval above a marked root, as a shape on the neck. */
export function intervalShape(r: Rand): Question {
  const semis = pick([3, 4, 7, 12, 5], r)
  const iv = intervalOf(semis)
  const s = int(0, 2, r)
  const fret = int(2, 7, r)
  const m = midiAt(s, fret)
  const hint: Record<number, string> = {
    3: 'one string up, two frets back (or 3 frets up the same string)',
    4: 'one string up, one fret back (or 4 frets up the same string)',
    5: 'one string up, same fret',
    7: 'one string up, two frets up: the power-chord shape',
    12: 'two strings up, two frets up',
  }
  return {
    kind: 'fret',
    prompt: `Tap a ${iv.name} above this ${nameOf(m)}.`,
    why: `${nameOf(m + semis)} is a ${iv.name} above ${nameOf(m)}. Shape: ${hint[semis]}.`,
    skill: 'intervals',
    show: [{ string: s, fret, label: nameOf(m) }],
    pcs: [pc(m + semis)],
    midis: [m + semis],
    from: 0,
    to: 12,
  }
}

/** Hear two notes, name the interval. Kept to the intervals ambient players use most. */
export function hearInterval(r: Rand): Question {
  const set = [3, 4, 5, 7, 12]
  const semis = pick(set, r)
  const low = int(45, 57, r)
  const together = r() < 0.4
  const iv = intervalOf(semis)
  const tips: Record<number, string> = {
    3: 'dark and soft',
    4: 'bright and sweet',
    5: 'open, like "Here Comes the Bride"',
    7: 'hollow and strong, like a power chord',
    12: 'the same note, higher',
  }
  return choice(
    { prompt: `Listen. Which interval is it?`, why: `It was a ${iv.name}: ${tips[semis]}.`, skill: 'ear', listen: { midis: [low, low + semis], together } },
    iv.name,
    set.map((x) => intervalOf(x).name),
    r,
  )
}

// ---- Unit 3: the major scale and keys ------------------------------------------------------

export function stepPattern(r: Rand): Question {
  const pos = int(0, 6, r)
  const names = ['1→2', '2→3', '3→4', '4→5', '5→6', '6→7', '7→8']
  const askHalf = r() < 0.5
  if (askHalf)
    return choice(
      { prompt: `In a major scale, which two steps are half steps?`, why: `W W H W W W H: the half steps are 3→4 and 7→8.`, skill: 'scales' },
      '3→4 and 7→8',
      ['2→3 and 6→7', '1→2 and 5→6', '4→5 and 7→8', '3→4 and 6→7'],
      r,
    )
  const step = MAJOR_STEPS_STR[pos]
  return choice(
    { prompt: `In a major scale, step ${names[pos]} is a…`, why: `The pattern is W W H W W W H, so ${names[pos]} is a ${step === 'W' ? 'whole step (2 frets)' : 'half step (1 fret)'}.`, skill: 'scales' },
    step === 'W' ? 'whole step' : 'half step',
    ['whole step', 'half step', 'minor 3rd'],
    r,
  )
}
const MAJOR_STEPS_STR = ['W', 'W', 'H', 'W', 'W', 'W', 'H']

export function scaleDegree(r: Rand): Question {
  const key = pick(MAJOR_KEYS.slice(0, 8), r)
  const deg = int(1, 6, r)
  const sc = majorScale(key)
  return choice(
    { prompt: `What is the ${ordinal(deg + 1)} note of ${key} major?`, why: `${key} major: ${sc.join(' ')}. The ${ordinal(deg + 1)} is ${sc[deg]}.`, skill: 'scales' },
    sc[deg],
    [sc[(deg + 1) % 7], sc[(deg + 6) % 7], nameOf((pcOf(sc[deg]) ?? 0) + 1), nameOf((pcOf(sc[deg]) ?? 0) - 1)],
    r,
  )
}

export function wrongNoteInScale(r: Rand): Question {
  const key = pick(['G', 'D', 'A', 'E', 'F', 'Bb'], r)
  const sc = majorScale(key)
  const i = int(1, 6, r)
  const inKey = new Set(sc.map((n) => pcOf(n)))
  const near = [1, -1].map((d) => (pcOf(sc[i]) ?? 0) + d).filter((x) => !inKey.has(pc(x)))
  const off = nameOf(pick(near.length ? near : [(pcOf(sc[i]) ?? 0) + 1], r))
  return choice(
    { prompt: `Which note is NOT in ${key} major?`, why: `${key} major is ${sc.join(' ')}.`, skill: 'scales' },
    off,
    sc.filter((n) => n !== off),
    r,
  )
}

/** Tap a scale degree of a key on the neck. */
export function degreeOnNeck(r: Rand): Question {
  const key = pick(easyKeys, r)
  const deg = pick([2, 4, 6], r) // 3rd, 5th, 7th
  const sc = majorScale(key)
  const p = pcOf(sc[deg]) ?? 0
  const rootPc = pcOf(key) ?? 0
  const rootFret = pc(rootPc - midiAt(0, 0)) || 12
  return {
    kind: 'fret',
    prompt: `Here is the root of ${key} major. Tap its ${ordinal(deg + 1)} (${deg === 2 ? 'what makes it major' : deg === 4 ? 'the strongest partner' : 'the dreamy one'}) near it.`,
    why: `The ${ordinal(deg + 1)} of ${key} major is ${sc[deg]}.`,
    skill: 'scales',
    show: [{ string: 0, fret: rootFret, label: key }],
    pcs: [p],
    from: Math.max(0, rootFret - 2),
    to: Math.min(15, rootFret + 4),
  }
}

export function keySignature(r: Rand): Question {
  const key = pick(MAJOR_KEYS.slice(0, 9), r)
  const n = signature(key)
  const label = (k: number) => (k === 0 ? 'none' : `${Math.abs(k)} ${k > 0 ? 'sharp' : 'flat'}${Math.abs(k) > 1 ? 's' : ''}`)
  const sc = majorScale(key)
  return choice(
    { prompt: `How many sharps or flats does ${key} major have?`, why: `${key} major is ${sc.join(' ')}: ${label(n)}.`, skill: 'keys' },
    label(n),
    [label(n + 1), label(n - 1), label(-n || 2), label(n + 2)],
    r,
  )
}

export function circleNext(r: Rand): Question {
  const i = int(0, 10, r)
  const up = r() < 0.6
  const from = CIRCLE[i]
  const right = up ? CIRCLE[(i + 1) % 12] : CIRCLE[(i + 11) % 12]
  return choice(
    {
      prompt: `On the circle of fifths, which key comes ${up ? 'after' : 'before'} ${from} (${up ? 'a 5th up, one more sharp' : 'a 4th up, one more flat'})?`,
      why: `${from} ${up ? 'up a 5th' : 'up a 4th'} is ${right}.`,
      skill: 'keys',
    },
    right,
    [CIRCLE[(i + 2) % 12], CIRCLE[(i + 10) % 12], up ? CIRCLE[(i + 11) % 12] : CIRCLE[(i + 1) % 12], CIRCLE[(i + 6) % 12]],
    r,
  )
}

// ---- Unit 4: chords from the scale ---------------------------------------------------------

export function triadNotes(r: Rand): Question {
  const root = pick(['C', 'D', 'E', 'F', 'G', 'A'], r)
  const q = r() < 0.5 ? '' : 'm'
  const right = chordNotes(root, q)
  const other = chordNotes(root, q === '' ? 'm' : '')
  const sus = chordNotes(root, 'sus4')
  const shifted = chordNotes(above(root, 2), q)
  return choice(
    {
      prompt: `Which notes make ${root}${q}?`,
      why: `${root}${q} = root ${right[0]}, ${q ? 'minor' : 'major'} 3rd ${right[1]}, 5th ${right[2]}. Only the 3rd changes between major and minor.`,
      skill: 'chords',
    },
    right.join(' '),
    [other.join(' '), sus.join(' '), shifted.join(' ')],
    r,
  )
}

export function thirdQuality(r: Rand): Question {
  const major = r() < 0.5
  return choice(
    { prompt: `A triad with a ${major ? 'major' : 'minor'} 3rd and a perfect 5th is…`, why: `Major 3rd (4 frets) + perfect 5th = major. Minor 3rd (3 frets) + perfect 5th = minor. Minor 3rd + flat 5th = diminished.`, skill: 'chords' },
    major ? 'major' : 'minor',
    ['major', 'minor', 'diminished', 'sus4'],
    r,
  )
}

/** Tap all three notes of a triad in one area of the neck. */
export function triadOnNeck(r: Rand): Question {
  const root = pick(['C', 'D', 'G', 'A', 'E'], r)
  const q = r() < 0.5 ? '' : 'm'
  const notes = chordNotes(root, q)
  return {
    kind: 'fret',
    prompt: `Tap the three notes of ${root}${q} (any string, frets 0 to 5): ${notes.join(', ')}.`,
    why: `${root}${q} is ${notes.join(' ')}. Every open chord shape is just these notes repeated on different strings.`,
    skill: 'chords',
    pcs: notes.map((n) => pcOf(n) ?? 0),
    from: 0,
    to: 5,
  }
}

export function chordInKey(r: Rand): Question {
  const key = pick(easyKeys, r)
  const deg = int(1, 5, r)
  const ch = keyChords(key)
  const root = majorScale(key)[deg]
  const flipped = ch[deg].endsWith('m') ? root : ch[deg].endsWith('dim') ? root + 'm' : root + 'm'
  return chordChoice(choice(
    {
      prompt: `In ${key} major, what is the ${NUMERALS[deg]} chord?`,
      why: `The chords of ${key} major: ${ch.join(', ')}. Pattern: I ii iii IV V vi vii° (big numerals major, small minor).`,
      skill: 'chords',
    },
    ch[deg],
    [flipped, ch[(deg + 1) % 7], ch[(deg + 6) % 7]],
    r,
  ))
}

export function chordNotInKey(r: Rand): Question {
  const key = pick(easyKeys, r)
  const ch = keyChords(key).slice(0, 6)
  const deg = pick([1, 2, 3, 4, 5], r)
  const root = majorScale(key)[deg]
  const wrong = ch[deg].endsWith('m') ? root : root + 'm'
  return chordChoice(choice(
    { prompt: `Which chord does NOT belong to ${key} major?`, why: `${key} major has ${keyChords(key).join(', ')}. ${wrong} would need a note outside the key.`, skill: 'chords' },
    wrong,
    shuffle(ch.filter((c) => c !== wrong), r).slice(0, 3),
    r,
  ))
}

const PROGS: { label: string; degs: number[] }[] = [
  { label: 'I–V–vi–IV', degs: [0, 4, 5, 3] },
  { label: 'vi–IV–I–V', degs: [5, 3, 0, 4] },
  { label: 'I–IV', degs: [0, 3] },
  { label: 'I–iii–IV', degs: [0, 2, 3] },
  { label: 'ii–V–I', degs: [1, 4, 0] },
]

export function progressionInKey(r: Rand): Question {
  const key = pick(easyKeys, r)
  const p = pick(PROGS, r)
  const ch = keyChords(key)
  const right = p.degs.map((d) => ch[d]).join(' ')
  const other = pick(easyKeys.filter((k) => k !== key), r)
  const ch2 = keyChords(other)
  return chordChoice(choice(
    { prompt: `Play ${p.label} in ${key}. Which chords?`, why: `In ${key}: ${ch.map((c, i) => `${NUMERALS[i]}=${c}`).join(', ')}.`, skill: 'chords' },
    right,
    [p.degs.map((d) => ch2[d]).join(' '), p.degs.map((d) => ch[(d + 1) % 7]).join(' '), p.degs.map((d) => ch[(d + 3) % 7]).join(' ')],
    r,
  ))
}

export function numeralOf(r: Rand): Question {
  const key = pick(easyKeys, r)
  const deg = int(1, 5, r)
  const ch = keyChords(key)
  return choice(
    { prompt: `In ${key} major, ${ch[deg]} is which numeral?`, why: `${ch[deg]} is built on the ${ordinal(deg + 1)} note of ${key} major, so it is ${NUMERALS[deg]}.`, skill: 'chords' },
    NUMERALS[deg],
    NUMERALS.filter((_, i) => i !== deg && i !== 0),
    r,
  )
}

// ---- Unit 5: minor keys and pentatonics ----------------------------------------------------

export function relativeMinor(r: Rand): Question {
  const key = pick(MAJOR_KEYS.slice(0, 8), r)
  const minor = majorScale(key)[5]
  const toMinor = r() < 0.6
  if (toMinor)
    return choice(
      { prompt: `What is the relative minor of ${key} major?`, why: `Count to the 6th note of ${key} major (or 3 frets down): ${minor} minor. Same notes, different home.`, skill: 'keys' },
      `${minor} minor`,
      [`${majorScale(key)[1]} minor`, `${majorScale(key)[2]} minor`, `${key} minor`, `${majorScale(key)[4]} minor`],
      r,
    )
  return choice(
    { prompt: `${minor} minor shares its notes with which major key?`, why: `Go up a minor 3rd (3 frets) from ${minor}: ${key} major.`, skill: 'keys' },
    `${key} major`,
    [`${majorScale(key)[4]} major`, `${majorScale(key)[3]} major`, `${minor} major`, `${majorScale(key)[1]} major`],
    r,
  )
}

export function minorPentNotes(r: Rand): Question {
  const root = pick(['A', 'E', 'D', 'G', 'B'], r)
  const minor = spellScale(root, [0, 2, 3, 5, 7, 8, 10])
  const pent = [minor[0], minor[2], minor[3], minor[4], minor[6]]
  const out = pick([minor[1], minor[5]], r)
  return choice(
    { prompt: `Which note is NOT in ${root} minor pentatonic?`, why: `${root} minor pentatonic = 1 b3 4 5 b7 = ${pent.join(' ')}. It drops the 2nd and b6 of the minor scale, the two notes that can clash.`, skill: 'scales' },
    out,
    pent.slice(1),
    r,
  )
}

/** Tap every note of a minor pentatonic in the first box. */
export function pentBox(r: Rand): Question {
  const root = pick(['A', 'G', 'E'], r)
  const rootFret = pc((pcOf(root) ?? 0) - midiAt(0, 0)) || 12
  const pcs = MINOR_PENT.map((i) => pc((pcOf(root) ?? 0) + i))
  return {
    kind: 'fret',
    prompt: `${root} minor pentatonic, box 1 (frets ${rootFret} to ${rootFret + 3}). Tap each of its five notes once.`,
    why: `${root} minor pentatonic is ${pcs.map(nameOf).join(' ')}. Box 1 starts on the root on the low E string.`,
    skill: 'scales',
    show: [{ string: 0, fret: rootFret, label: root }],
    pcs,
    from: rootFret,
    to: rootFret + 3,
  }
}

export function majorPentShare(r: Rand): Question {
  const key = pick(['C', 'G', 'D', 'A', 'E'], r)
  const rel = majorScale(key)[5]
  const pent = MAJOR_PENT.map((i) => nameOf((pcOf(key) ?? 0) + i))
  return choice(
    { prompt: `${key} major pentatonic uses the same five notes as which minor pentatonic?`, why: `Relative minor again: ${key} major pentatonic (${pent.join(' ')}) = ${rel} minor pentatonic. Same box, different home note.`, skill: 'scales' },
    `${rel} minor pentatonic`,
    [`${key} minor pentatonic`, `${majorScale(key)[4]} minor pentatonic`, `${majorScale(key)[1]} minor pentatonic`],
    r,
  )
}

// ---- Unit 6: ambient color -----------------------------------------------------------------

export function susNotes(r: Rand): Question {
  const root = pick(['D', 'A', 'E', 'G', 'C'], r)
  const q = pick(['sus2', 'sus4', 'add9'], r)
  const right = chordNotes(root, q)
  return choice(
    {
      prompt: `Which notes make ${root}${q}?`,
      why: `${root}${q}: ${CHORD_FORMULAS[q].name === 'add9' ? 'the major triad plus the 9th (the 2nd, an octave up)' : `the 3rd is replaced by the ${q === 'sus2' ? '2nd' : '4th'}`}: ${right.join(' ')}.`,
      skill: 'color',
    },
    right.join(' '),
    [chordNotes(root, '').join(' '), chordNotes(root, q === 'sus2' ? 'sus4' : 'sus2').join(' '), chordNotes(root, 'm').join(' ')],
    r,
  )
}

export function susWhy(r: Rand): Question {
  return choice(
    { prompt: `Why do sus chords sound open and unresolved?`, why: `With no 3rd, the chord is neither major nor minor. That is why they float under ambient pads.`, skill: 'color' },
    'They have no 3rd, so they are neither major nor minor',
    ['They have no 5th', 'They use a flat 7th', 'They are always played on open strings'],
    r,
  )
}

export function seventhNotes(r: Rand): Question {
  const root = pick(['C', 'D', 'F', 'G', 'A', 'E'], r)
  const q = pick(['maj7', 'm7', '7'], r)
  const n = chordNotes(root, q)
  return choice(
    { prompt: `${root}${q} adds which note to the triad?`, why: `${root}${q} = ${n.join(' ')}: the ${q === 'maj7' ? 'major 7th (one fret below the octave)' : 'minor 7th (two frets below the octave)'}.`, skill: 'color' },
    n[3],
    [above(root, q === 'maj7' ? 10 : 11), above(root, 9), above(root, 2)],
    r,
  )
}

export function seventhKind(r: Rand): Question {
  const opts = [
    { q: 'maj7', feel: 'dreamy and soft: the sound of most ambient pads' },
    { q: 'm7', feel: 'mellow and smooth' },
    { q: '7', feel: 'tense, it wants to move' },
  ]
  const o = pick(opts, r)
  return choice(
    { prompt: `Which 7th chord sounds ${o.feel.split(':')[0]}?`, why: `maj7 = dreamy, m7 = mellow, 7 (dominant) = tense.`, skill: 'color' },
    CHORD_FORMULAS[o.q].name,
    opts.map((x) => CHORD_FORMULAS[x.q].name),
    r,
  )
}

export function modeColor(r: Rand): Question {
  const m = pick(MODES.filter((x) => x.id !== 'ionian' && x.id !== 'aeolian'), r)
  const askName = r() < 0.5
  if (askName)
    return choice(
      { prompt: `Which mode is ${m.intervals.includes(4) ? 'major' : 'minor'} with a ${m.colorName}?`, why: `${m.name}: ${m.colorName}. It sounds ${m.feel}.`, skill: 'color' },
      m.name,
      MODES.map((x) => x.name),
      r,
    )
  const key = pick(['D', 'A', 'E', 'G'], r)
  const notes = spellScale(key, m.intervals)
  return choice(
    { prompt: `What is the color note of ${key} ${m.name}?`, why: `${key} ${m.name} = ${notes.join(' ')}. The ${m.colorName} is ${notes[m.color]}: lean on it and the mode appears.`, skill: 'color' },
    notes[m.color],
    notes.filter((_, i) => i !== m.color && i !== 0).slice(0, 5),
    r,
  )
}

/** Tap the color note of a mode on the neck. */
export function modeColorOnNeck(r: Rand): Question {
  const m = pick(MODES.filter((x) => ['lydian', 'dorian', 'mixolydian'].includes(x.id)), r)
  const key = pick(['A', 'G', 'E'], r)
  const notes = spellScale(key, m.intervals)
  const rootFret = pc((pcOf(key) ?? 0) - midiAt(0, 0)) || 12
  return {
    kind: 'fret',
    prompt: `${key} ${m.name}: tap its color note (the ${m.colorName}) near this root.`,
    why: `The ${m.colorName} of ${key} is ${notes[m.color]}.`,
    skill: 'color',
    show: [{ string: 0, fret: rootFret, label: key }],
    pcs: [pcOf(notes[m.color]) ?? 0],
    from: Math.max(0, rootFret - 2),
    to: rootFret + 4,
  }
}

export function droneFit(r: Rand): Question {
  const drone = pick(['D', 'A', 'E'], r)
  const key = drone === 'E' ? 'E' : drone === 'A' ? 'A' : 'D'
  const ch = keyChords(key)
  const fits = ch.filter((c) => {
    const { root, quality } = splitChord(c)
    return chordNotes(root, quality).some((n) => pcOf(n) === pcOf(drone))
  })
  const clash = ch.filter((c) => !fits.includes(c) && !c.endsWith('dim'))
  const right = pick(fits.filter((c) => c !== ch[0]), r) ?? ch[3]
  return choice(
    { prompt: `Your open ${drone} string drones. Which chord also contains ${drone}, so the drone blends in?`, why: `In ${key} major, ${fits.join(', ')} contain ${drone}. The others rub against it (which can sound nice too, but tense).`, skill: 'color' },
    right,
    clash,
    r,
  )
}

export function ordinal(n: number): string {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`
}

/** Every generator by name, for the lesson list and tests. */
export const GENERATORS: Record<string, (r: Rand) => Question> = {
  halfWhole,
  noSharp,
  findOnLowStrings,
  nameOnLowStrings,
  octaveShape,
  intervalFrets,
  intervalBetween,
  intervalShape,
  hearInterval,
  stepPattern,
  scaleDegree,
  wrongNoteInScale,
  degreeOnNeck,
  keySignature,
  circleNext,
  triadNotes,
  thirdQuality,
  triadOnNeck,
  chordInKey,
  chordNotInKey,
  progressionInKey,
  numeralOf,
  relativeMinor,
  minorPentNotes,
  pentBox,
  majorPentShare,
  susNotes,
  susWhy,
  seventhNotes,
  seventhKind,
  modeColor,
  modeColorOnNeck,
  droneFit,
}

/** Checks a tap or a played note against a fret question. `midi` is the pitch heard or tapped. */
export function fretHit(q: FretQ, midi: number, string?: number, fret?: number): number | null {
  if (string !== undefined && q.strings && !q.strings.includes(string)) return null
  if (fret !== undefined && (fret < q.from || fret > q.to)) return null
  if (q.midis) {
    const i = q.midis.indexOf(midi)
    return i < 0 ? null : q.pcs.indexOf(pc(q.midis[i]))
  }
  const i = q.pcs.indexOf(pc(midi))
  return i < 0 ? null : i
}

