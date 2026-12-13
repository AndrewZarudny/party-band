// The pedalboard: what each box is and what its knobs set. Shared by the Tone builder tab and the audio
// panel's quick editor, so both show the same knobs with the same ranges.
import type { Block, Tone } from './tone'
import { isOn, withBlock } from './tone'

export interface KnobDef {
  key: 'gate' | 'comp' | 'octave' | 'drive' | 'driveTone' | 'driveLevel' | 'gain' | 'bass' | 'mid' | 'treble' | 'presence' | 'level' | 'chorus' | 'delay' | 'delayMs' | 'delayFb' | 'reverb' | 'reverbSec' | 'trem' | 'tremRate' | 'shimmer' | 'freezeLevel'
  label: string
  min: number
  max: number
  step: number
  def: number
  unit?: string
}

const k = (key: KnobDef['key'], label: string, min: number, max: number, step: number, def: number, unit?: string): KnobDef => ({ key, label, min, max, step, def, unit })

export type Slot = Block | 'amp'

export interface BoxDef {
  id: Slot
  name: string
  what: string
  knobs: KnobDef[]
  /** The knob that turns the box on: at 0 it does nothing (the cab is a switch instead). */
  main?: KnobDef['key']
  /** Where switching the box on starts, if its main knob is at 0. */
  start?: Partial<Tone>
}

export const BOXES: BoxDef[] = [
  {
    id: 'gate',
    name: 'Noise gate',
    what: 'Silences hiss and hum between notes. Turn it up until the noise stops when you mute the strings, no further.',
    knobs: [k('gate', 'Threshold', 0, 10, 0.5, 3)],
    main: 'gate',
    start: { gate: 3 },
  },
  {
    id: 'comp',
    name: 'Compressor',
    what: 'Evens out loud and soft picking and adds sustain. Great for funk and country clean tones.',
    knobs: [k('comp', 'Sustain', 0, 10, 0.5, 5)],
    main: 'comp',
    start: { comp: 5 },
  },
  {
    id: 'octave',
    name: 'Octave',
    what: 'Adds a note an octave below. All the way up, only the low octave plays: your guitar becomes a bass.',
    knobs: [k('octave', 'Mix', 0, 10, 0.5, 5)],
    main: 'octave',
    start: { octave: 5 },
  },
  {
    id: 'drive',
    name: 'Overdrive',
    what: 'A mid-boosted drive pedal in front of the amp. Low drive and high level pushes the amp into crunch; more drive for a lead.',
    knobs: [k('drive', 'Drive', 0, 10, 0.5, 5), k('driveTone', 'Tone', 0, 10, 0.5, 5), k('driveLevel', 'Level', 0, 10, 0.5, 5)],
    main: 'drive',
    start: { drive: 5, driveTone: 5, driveLevel: 5 },
  },
  {
    id: 'amp',
    name: 'Amp',
    what: 'The heart of the tone: pick an amp, then set its gain and EQ.',
    knobs: [
      k('gain', 'Gain', 0, 10, 0.1, 3),
      k('bass', 'Bass', -12, 12, 0.5, 0),
      k('mid', 'Middle', -12, 12, 0.5, 0),
      k('treble', 'Treble', -12, 12, 0.5, 0),
      k('presence', 'Presence', -12, 12, 0.5, 0),
      k('level', 'Master', 0, 10, 0.1, 5),
    ],
  },
  {
    id: 'cab',
    name: 'Cabinet',
    what: 'The speaker box. Leave it on for an electric sound; off for an acoustic or DI sound.',
    knobs: [],
  },
  {
    id: 'trem',
    name: 'Tremolo',
    what: 'The volume pulses up and down. Slow and deep for a dreamy throb under ambient chords, fast for surf.',
    knobs: [k('trem', 'Depth', 0, 10, 0.5, 4), k('tremRate', 'Speed', 0.5, 12, 0.1, 4, 'Hz')],
    main: 'trem',
    start: { trem: 4 },
  },
  {
    id: 'chorus',
    name: 'Chorus',
    what: 'A shimmering, doubled sound. A little for clean chords, more for 80s and dreamy tones.',
    knobs: [k('chorus', 'Mix', 0, 10, 0.5, 4)],
    main: 'chorus',
    start: { chorus: 4 },
  },
  {
    id: 'delay',
    name: 'Delay',
    what: 'Echoes of what you play, bouncing left and right. Short time for slapback, longer for leads; turn Repeats up for long ambient trails (at 10 they almost never stop).',
    knobs: [k('delay', 'Mix', 0, 10, 0.5, 3), k('delayMs', 'Time', 80, 2000, 10, 380, 'ms'), k('delayFb', 'Repeats', 0, 10, 0.5, 3.7)],
    main: 'delay',
    start: { delay: 3 },
  },
  {
    id: 'reverb',
    name: 'Reverb',
    what: 'The room around the amp. A touch makes any tone sound alive; lots for ambient.',
    knobs: [k('reverb', 'Mix', 0, 10, 0.5, 3), k('reverbSec', 'Decay', 1, 20, 0.5, 2.4, 's')],
    main: 'reverb',
    start: { reverb: 3 },
  },
  {
    id: 'shimmer',
    name: 'Shimmer',
    what: 'A second reverb that rises an octave and keeps climbing, like a choir or strings behind you. Lovely on slow chords. Its tail follows the Reverb decay.',
    knobs: [k('shimmer', 'Mix', 0, 10, 0.5, 4)],
    main: 'shimmer',
    start: { shimmer: 4 },
  },
]

/** Sets one knob; turning a pedal's knob switches the pedal on, since you want to hear what you're changing. */
export function turnKnob(t: Tone, box: BoxDef, key: KnobDef['key'], v: number): Tone {
  let next: Tone = { ...t, [key]: v }
  if (box.id !== 'amp' && box.id !== 'cab' && !isOn(next, box.id)) next = withBlock(next, box.id, true)
  return next
}
