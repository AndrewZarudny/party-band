// Ideas for a set on the Gig tab: six ready-made ones, then new ones written by Claude from the set that's going on.
import type { ThemeId } from './themes'
import { themeById } from './themes'

// Step text uses a tiny markup the card renders: **chord or action**, [5] for a key to press, _a control's name_.

export interface IdeaStep {
  head: string
  text: string
}

export interface GigIdea {
  title: string
  /** One line on the mood and the key. */
  mood: string
  tone: string
  bars: number
  bpm: number
  steps: IdeaStep[]
  tip?: string
  /** Written by Claude for this set (not one of the built-in ideas). */
  ai?: boolean
  /** The theme it was written for (ideas from before themes are Ambient). */
  theme?: ThemeId
}

export const BUILT_IN_IDEAS: GigIdea[] = [
  {
    title: 'Your first loop: A minor drift',
    mood: 'Slow and warm, in A minor like the pads.',
    tone: 'Ambient',
    bars: 4,
    bpm: 70,
    steps: [
      { head: 'Set up.', text: 'Tap the _Ambient_ tone (delay and reverb). In the looper pick _Bars_, _4_ bars, _70_ BPM and tick _Click_. Optional: press _Record the set_ to keep the whole thing.' },
      { head: 'A bed to play on.', text: 'Press [5]: the warm pad starts and keeps going (press again to stop). Everything below is in A minor, like the pad.' },
      { head: 'Track 1, the chords.', text: 'Press [Q]; four clicks count you in. One slow strum per bar, let it ring: **Am** · **Fmaj7** · **C** · **G**.' },
      { head: 'Track 2, movement.', text: "Press [W] (it waits for the top of the loop) and pick the chords as slow arpeggios, or tap [8] once for rain if you'd rather leave space." },
      { head: 'Track 3, sparkle.', text: 'Untick _Click_. Press [E] and play a few high notes or harmonics (12th fret, G B and high E strings), lots of space between them.' },
      { head: 'Now play.', text: 'Improvise slowly over it in A minor pentatonic (5th position). Strike [7] (bell) on a bar\'s first beat, bring in [6] (vocal ooh) for a lift, _Mute_ Track 1 to let it breathe. To end: [Space] stops the loops, then stop the pads and let the bell ring out.' },
    ],
    tip: 'Press a playing track to overdub more on it; Undo takes off the last overdub. A mistake on a whole track: Clear it and record again.',
  },
  {
    title: 'Open-string drone',
    mood: 'One chord that never changes, in A. Very calm, good for a slow start.',
    tone: 'Ambient',
    bars: 2,
    bpm: 60,
    steps: [
      { head: 'Set up.', text: '_Ambient_ tone, _Bars_, _2_ bars, _60_ BPM, _Click_ on.' },
      { head: 'Track 1, the drone.', text: 'Press [Q] and let the open **A** string ring for the whole loop, with the open **E** on top. Pick once, then just listen.' },
      { head: 'Track 2, the colour.', text: 'Press [W] and play **Asus2** (x02200) once per bar, softly, with your thumb.' },
      { head: 'Add the air.', text: 'Press [8] for rain and [5] for the warm pad. Untick _Click_.' },
      { head: 'Track 3, a melody that moves slowly.', text: 'Press [E] and play just the notes **A C D E G** on the B and high E strings, one note every two beats.' },
      { head: 'Now play.', text: 'Play long notes over the drone, bend into them slowly. Fade out by pulling the _Loops_ fader down with the mouse wheel.' },
    ],
  },
  {
    title: 'C major sunrise',
    mood: 'Brighter and hopeful, in C major. The A minor pad turns into lush sixth chords over it.',
    tone: 'Clean',
    bars: 4,
    bpm: 80,
    steps: [
      { head: 'Set up.', text: '_Clean_ tone, _Bars_, _4_ bars, _80_ BPM, _Click_ on.' },
      { head: 'Track 1, the chords.', text: 'Press [Q] and strum two slow strums per bar: **C** · **Em** · **Am** · **F**.' },
      { head: 'Track 2, the bass.', text: 'Press [W] and play the root of each chord on the low E and A strings, one long note per bar: **C** · **E** · **A** · **F**.' },
      { head: 'The pad.', text: 'Press [5]. Over C it sounds like C6, over F like Fmaj9: that is the warm, open sound.' },
      { head: 'Track 3, the hook.', text: 'Untick _Click_. Press [E] and play a short four-note phrase from the C major scale, the same one each bar (try **E D C G**).' },
      { head: 'Now play.', text: 'Switch to the _Ambient_ tone and play over it in C major pentatonic. Hit [7] (bell) when the loop comes back to **C**.' },
    ],
  },
  {
    title: 'Heartbeat groove',
    mood: 'A soft pulse under jazzy minor chords, in A minor. A little more movement.',
    tone: 'Jazz clean',
    bars: 2,
    bpm: 84,
    steps: [
      { head: 'Set up.', text: '_Jazz clean_ tone, _Bars_, _2_ bars, _84_ BPM, _Click_ on, and tick _Record pads into loops_.' },
      { head: 'Track 1, the beat.', text: 'Press [Q] and tap [1] (kick) on beats 1 and 3, [4] (rim) on beats 2 and 4. Keep it simple; it loops.' },
      { head: 'Track 2, the chords.', text: 'Untick _Record pads into loops_. Press [W] and play **Am7** for a bar, then **Dm7** for a bar, short and muted, on beats 2 and 4.' },
      { head: 'Track 3, a bass line.', text: 'Press [E] and walk **A** · **C** · **D** · **E** on the low strings, one note per beat.' },
      { head: 'Air.', text: 'Untick _Click_, press [5] and bring the _Pads_ fader down to about −10 dB so the pad sits under the groove.' },
      { head: 'Now play.', text: 'Improvise in A minor pentatonic with short phrases and gaps. _Mute_ Track 1 for a breakdown, unmute it to come back in.' },
    ],
  },
  {
    title: 'Floating on Fmaj7',
    mood: 'Dreamy and weightless: two chords in F lydian, the bright cousin of major.',
    tone: 'Ambient',
    bars: 4,
    bpm: 66,
    steps: [
      { head: 'Set up.', text: '_Ambient_ tone, _Bars_, _4_ bars, _66_ BPM, _Click_ on.' },
      { head: 'Track 1, the chords.', text: 'Press [Q]: **Fmaj7** for two bars, **G/F** (G chord over a low F) for two bars. One strum each, let them ring.' },
      { head: 'Track 2, the swells.', text: 'Press [W], turn the guitar volume down, pick a high **E** and **B**, and roll the volume up so the notes fade in.' },
      { head: 'Pads.', text: 'Press [6] (vocal ooh) and [8] (rain). Untick _Click_.' },
      { head: 'Track 3, the floating note.', text: 'Press [E] and play the **B** note (high E string, 7th fret) over and over, slowly. It is the note that makes lydian sound like floating.' },
      { head: 'Now play.', text: 'Play the C major scale starting on F. Lean on **B** and **E**. Tap [7] (bell) now and then, and end with [Space] and the rain still going.' },
    ],
  },
  {
    title: 'Call and answer with the choir',
    mood: 'A longer, singing loop in A minor. You play a phrase, the vocal pad answers.',
    tone: 'Ambient',
    bars: 8,
    bpm: 72,
    steps: [
      { head: 'Set up.', text: '_Ambient_ tone, _Bars_, _8_ bars, _72_ BPM, _Click_ on.' },
      { head: 'Track 1, the chords.', text: 'Press [Q], one chord every two bars: **Am** · **Em** · **F** · **C**.' },
      { head: 'Track 2, the melody.', text: 'Untick _Click_. Press [W] and play a slow melody on the B string, one phrase per chord, leaving the second bar of each pair empty.' },
      { head: 'Track 3, the harmony.', text: 'Press [E] and play the same melody again, three frets higher on the same string (or on the high E string). Two voices.' },
      { head: 'The answer.', text: 'Fill the empty bars with [6] (vocal ooh) and [7] (bell): your guitar calls, they answer.' },
      { head: 'Now play.', text: 'Mute Tracks 2 and 3 and improvise new calls over the chords. Unmute them for the last time round and stop with [Space].' },
    ],
  },
]

export const XMAS_IDEAS: GigIdea[] = [
  {
    title: 'Jingle Bells party loop',
    mood: 'The chorus everyone knows, in C major, with sleigh bells on the beat.',
    tone: 'Clean',
    bars: 8,
    bpm: 120,
    steps: [
      { head: 'Set up.', text: '_Clean_ tone, _Bars_, _8_ bars, _120_ BPM, _Click_ on.' },
      { head: 'Track 1, the chords.', text: 'Press [Q] and strum four times per bar: **C** · **C** · **C** · **C** · **F** · **C** · **D7** · **G**. Easier: play **G7** in place of **D7**.' },
      { head: 'Track 2, the beat.', text: 'Tick _Record pads into loops_. Press [W] and tap [1] (kick) on beats 1 and 3, [2] (snare) on 2 and 4. Tap [3] (jingle bells) on every beat if you can keep up.' },
      { head: 'The sleigh.', text: 'Untick _Record pads into loops_ and _Click_. Hit [4] (sleigh ride) at the top of the loop.' },
      { head: 'Now play the tune.', text: 'Over the loop, on the top two strings: **E E E**, **E E E**, **E G C D E** (E open, G 3rd fret high E; C 1st fret B, D 3rd fret B). Then let people sing.' },
      { head: 'The ending.', text: 'Stop with [Space] on the last **G**, then hit [7] (church bells) and strum one big **C**.' },
    ],
    tip: 'Sing it once through yourself before you record: you will know where the chords change.',
  },
  {
    title: 'One-chord Christmas groove',
    mood: 'A short, bouncy party loop on C: easy to start, fun to play over.',
    tone: 'Funk clean',
    bars: 1,
    bpm: 112,
    steps: [
      { head: 'Set up.', text: '_Funk clean_ tone, _Bars_, _1_ bar, _112_ BPM, _Click_ on, tick _Record pads into loops_.' },
      { head: 'Track 1, the beat.', text: 'Press [Q]: [1] kick on 1 and 3, [2] snare on 2 and 4, [3] jingle on the "and" after each beat. One bar is all it takes.' },
      { head: 'Track 2, the chops.', text: 'Untick _Record pads into loops_. Press [W] and play short, muted **C** chords on beats 2 and 4.' },
      { head: 'Track 3, the bass.', text: 'Press [E] and play **C** on beat 1 and **G** on beat 3 on the low strings.' },
      { head: 'Make it festive.', text: 'Untick _Click_. Bring in [5] (carol choir) for a few bars, hit [6] (glockenspiel) when the room gets loud.' },
      { head: 'Now play.', text: 'Solo in C major pentatonic (**C D E G A**). _Mute_ Track 1 for a breakdown, then unmute it and hit [4] (sleigh ride) to bring it back.' },
    ],
  },
  {
    title: 'Cosy by the fire',
    mood: 'Slow and warm, jazzy sevenths in C major, for the quiet part of the evening.',
    tone: 'Jazz clean',
    bars: 4,
    bpm: 72,
    steps: [
      { head: 'Set up.', text: '_Jazz clean_ tone, _Bars_, _4_ bars, _72_ BPM, _Click_ on.' },
      { head: 'Track 1, the chords.', text: 'Press [Q] and play one soft strum per bar: **Cmaj7** · **Am7** · **Dm7** · **G7**.' },
      { head: 'Track 2, the bass.', text: 'Press [W] and play the roots on the low strings, two per bar: **C** · **A** · **D** · **G**.' },
      { head: 'The room.', text: 'Untick _Click_. Press [5] (carol choir) and [8] (snowfall), and bring the _Pads_ fader down until they sit under the guitar.' },
      { head: 'Track 3, the sparkle.', text: 'Press [E] and hit [6] (glockenspiel) on the first beat of the loop, then play a few slow notes from **C E G A**.' },
      { head: 'Now play.', text: 'Play slow melodies over it. To end: [Space], then [7] (church bells) and let the snowfall run out.' },
    ],
  },
  {
    title: 'Sleigh-ride shuffle',
    mood: 'Quick, swinging and cheeky: the classic I-VI-ii-V turnaround in C.',
    tone: 'Clean',
    bars: 2,
    bpm: 126,
    steps: [
      { head: 'Set up.', text: '_Clean_ tone, _Bars_, _2_ bars, _126_ BPM, _Click_ on, tick _Record pads into loops_.' },
      { head: 'Track 1, the beat.', text: 'Press [Q]: [1] kick on every beat, [2] snare on 2 and 4, [3] jingle on 2 and 4 too.' },
      { head: 'Track 2, the chords.', text: 'Untick _Record pads into loops_. Press [W], two chords per bar, short strums: **C** · **A7** · **Dm7** · **G7**.' },
      { head: 'Track 3, the walking bass.', text: 'Press [E] and walk one note per beat: **C E A C#** · **D F G B**. Too fast? Play just the roots.' },
      { head: 'Now play.', text: 'Untick _Click_. Solo with C major pentatonic, hit [4] (sleigh ride) every few loops and [6] (glockenspiel) to end a phrase.' },
    ],
  },
  {
    title: 'Silent snowfall',
    mood: 'Ambient Christmas: slow, sparkly and peaceful, in C major.',
    tone: 'Shimmer pad',
    bars: 4,
    bpm: 60,
    steps: [
      { head: 'Set up.', text: '_Shimmer pad_ tone, _Bars_, _4_ bars, _60_ BPM, _Click_ on.' },
      { head: 'A bed.', text: 'Press [8] (snowfall); it keeps going until you press it again.' },
      { head: 'Track 1, the chords.', text: 'Press [Q], one strum per bar, let it ring: **C** · **G/B** · **Am** · **F**.' },
      { head: 'Track 2, the swells.', text: 'Press [W], turn the guitar volume down, pick high notes from the chord and roll the volume up so they fade in.' },
      { head: 'Track 3, the bells.', text: 'Untick _Click_. Press [E] and tap [6] (glockenspiel) once at the start of bar 1 and once at bar 3.' },
      { head: 'Now play.', text: 'Bring in [5] (carol choir) for the middle, play a slow melody, and finish with [7] (church bells) as the loops stop.' },
    ],
  },
]

export const SCIFI_IDEAS: GigIdea[] = [
  {
    title: 'Night drive in D minor',
    mood: 'A retro synth groove at 120 BPM, like the end titles of an 80s space film.',
    tone: 'Ambient',
    bars: 2,
    bpm: 120,
    steps: [
      { head: 'Set up.', text: '_Ambient_ tone, _Bars_, _2_ bars, _120_ BPM, _Click_ on. The arp and bass pads are two bars at 120 BPM, so they sit right on the loop.' },
      { head: 'The engine.', text: "On the first click of a bar press [7] (pulse bass), then [6] (synth arp) on the next bar's first click. Both go D for a bar, then Bb." },
      { head: 'Track 1, the chords.', text: 'Press [Q] and play one long strum per bar: **Dm** · **Bb**. Let them ring into the delay.' },
      { head: 'Track 2, the beat.', text: 'Tick _Record pads into loops_. Press [W], tap [1] (kick) on every beat and [2] (snare) on 2 and 4. Untick it after.' },
      { head: 'Now play.', text: 'Untick _Click_. Play slow, high notes in D minor pentatonic (10th position: D F G A C) and bend into them. Hit [4] (laser) at the end of a phrase now and then.' },
      { head: 'The ending.', text: 'Stop the bass and arp with [7] and [6], let one **Dm** ring, then [Space] to stop the loops.' },
    ],
    tip: 'Pull the Loops fader down a little under the arp: the arp carries the drive, your chords are the colour.',
  },
  {
    title: 'Drifting through space',
    mood: 'No beat at all: a slow, vast soundscape on a low D, eerie and calm.',
    tone: 'Ambient',
    bars: 4,
    bpm: 70,
    steps: [
      { head: 'Set up.', text: '_Ambient_ tone, _Bars_, _4_ bars, _70_ BPM, _Click_ on.' },
      { head: 'The void.', text: 'Press [8] (space drone) and [5] (analog pad). Both hold D minor and keep going.' },
      { head: 'Track 1, the open D.', text: 'Press [Q] and let the open **D** string ring once per bar, with the open **A** string under it.' },
      { head: 'Track 2, the signal.', text: 'Press [W] and play harmonics at the 12th and 7th frets on the D, G and B strings, one every few beats.' },
      { head: 'Now play.', text: 'Untick _Click_. Play slow melodies with only these notes: **D E F A C**, long notes and slides. Hit [4] (laser) once or twice at most: rare is spooky.' },
      { head: 'Contact.', text: 'With 12 pads showing, tap [C] (radio beeps) in a quiet gap and bring in [Z] (space choir) for the last minute. End on [V] (robot voice).' },
    ],
    tip: 'Turn the pad and the drone down with their pad sliders, so your guitar sits on top of them.',
  },
  {
    title: 'Countdown to launch',
    mood: 'A build from quiet to huge in D minor: a sweep, a drop, then the full engine.',
    tone: 'Clean',
    bars: 2,
    bpm: 120,
    steps: [
      { head: 'Set up.', text: '_Clean_ tone, _Bars_, _2_ bars, _120_ BPM, _Click_ on, and show _12_ pads.' },
      { head: 'Track 1, a pulse.', text: 'Press [Q] and pick eighth notes on the open **D** string for the whole loop, palm-muted.' },
      { head: 'Track 2, the riff.', text: 'Press [W] and play **D F G A**, then **Bb A G F**, one note per beat on the A and D strings.' },
      { head: 'The countdown.', text: 'Untick _Click_. Press [X] (computer bleeps) and play the riff along. Strike [B] (warp sweep) four beats before the top of the loop.' },
      { head: 'Launch.', text: 'On the one: hit [N] (ship landing), start [3] (sci-fi beat), [7] (pulse bass) and [6] (synth arp), and play big **Dm** · **Bb** · **C** · **Dm** chords over it all.' },
      { head: 'Back to orbit.', text: 'Stop the pads, _Mute_ Track 2, and fade out on the pulse alone.' },
    ],
  },
]

export const JAZZ_IDEAS: GigIdea[] = [
  {
    title: 'Your first ii-V-I in F',
    mood: 'A gentle swing in F major: the chord change all of jazz is built on.',
    tone: 'Jazz clean',
    bars: 4,
    bpm: 100,
    steps: [
      { head: 'Set up.', text: '_Jazz clean_ tone, _Bars_, _4_ bars, _100_ BPM, _Click_ on. The Rhodes and the walking bass are four bars at 100 BPM, so they line up with the loop. Show _16_ pads.' },
      { head: 'The band.', text: 'On the first click of a bar press [6] (walking bass), and on the next bar\'s first click [5] (Rhodes comping). They play **Gm7** · **C7** · **Fmaj7** · **Fmaj7**.' },
      { head: 'The drums.', text: 'Press [1] for the swing beat: ride cymbal, hi-hat on 2 and 4. It follows the looper\'s tempo.' },
      { head: 'Track 1, your chords.', text: 'Press [Q] and play the same chords as short stabs on beats 2 and 4, using three-note shapes: **Gm7** (3x33xx), **C7** (x323xx), **Fmaj7** (1x22xx).' },
      { head: 'Now play.', text: 'Untick _Click_. Play the F major pentatonic (F G A C D), 5th fret, short phrases with space. Land on **A** or **E** over Fmaj7: they sound the most jazzy.' },
      { head: 'The ending.', text: 'Hit [Z] (horn stab) on the last bar, stop everything with [Space], and strike [7] (Rhodes chord) to finish.' },
    ],
    tip: 'Swing means long-short eighths: say "doo-bah doo-bah" as you play and your notes will swing too.',
  },
  {
    title: 'Bossa nova on two chords',
    mood: 'Soft and sunny, Brazilian style: two chords, nylon-string feel.',
    tone: 'Clean',
    bars: 2,
    bpm: 128,
    steps: [
      { head: 'Set up.', text: '_Clean_ tone, _Bars_, _2_ bars, _128_ BPM, _Click_ on.' },
      { head: 'The groove.', text: 'Press [2] for the bossa nova beat.' },
      { head: 'Track 1, the chords.', text: 'Press [Q] and play **Am7** (x0201x) for a bar and **D9** (x5455x) for a bar. Pluck the bass note with your thumb on 1 and 3 and the top strings together with your fingers in between.' },
      { head: 'Track 2, colour.', text: 'Press [W] and strike [8] (vibraphone) at the start of each **Am7**.' },
      { head: 'Now play.', text: 'Untick _Click_. Play a slow melody from the A minor pentatonic (A C D E G), 5th position, with gentle slides.' },
    ],
  },
]

export const BLUES_IDEAS: GigIdea[] = [
  {
    title: '12-bar shuffle in E',
    mood: 'The classic blues: three chords, twelve bars, a shuffle you can feel in your chest.',
    tone: 'Blues crunch',
    bars: 12,
    bpm: 96,
    steps: [
      { head: 'Set up.', text: '_Blues crunch_ tone, _Bars_, _12_ bars, _96_ BPM, _Click_ on. Show _16_ pads.' },
      { head: 'The groove.', text: 'Press [1] for the shuffle beat, then [5] (Hammond organ on E7) for a warm bed under the start.' },
      { head: 'Track 1, the rhythm.', text: 'Press [Q] and play the shuffle riff, long-short: the open low E with the A string at the 2nd fret, then at the 4th fret, back and forth. Move it across: four bars of **E**, two of **A** (A and D strings), two of **E**, then **B** · **A** · **E** · **B**.' },
      { head: 'Stop the organ.', text: 'Press [5] again once the track is going so it doesn\'t fight the **A** and **B** bars.' },
      { head: 'Now play.', text: 'Untick _Click_. Solo in the E minor pentatonic (open position or 12th fret: E G A B D). Bend the G string from A to B, and answer each phrase with a rest.' },
      { head: 'The ending.', text: 'On the last **B**, hit [Z] (band stop hit), let it ring, then [Space].' },
    ],
    tip: 'Call and response: play a short phrase, then let [7] (harmonica) answer it.',
  },
  {
    title: 'Slow blues after midnight',
    mood: 'A slow 12/8 blues in A: room for long bends and big notes.',
    tone: 'Blues lead (drive pedal)',
    bars: 4,
    bpm: 60,
    steps: [
      { head: 'Set up.', text: '_Blues lead (drive pedal)_ tone, _Bars_, _4_ bars, _60_ BPM, _Click_ on. Show _16_ pads.' },
      { head: 'The groove.', text: 'Press [2] for the slow 12/8 blues beat.' },
      { head: 'Track 1, two chords.', text: 'Press [Q]: two bars of **A7** (x02020), two of **D7** (xx0212), one strum on each beat, letting them ring.' },
      { head: 'Now play.', text: 'Untick _Click_. A minor pentatonic at the 5th fret (A C D E G). Bend the 7th fret on the G string up a whole step, slowly, and add vibrato at the top.' },
      { head: 'Feel it.', text: 'Strike [8] (blues piano) between your phrases, and save [Z] (band stop hit) for the very end.' },
    ],
  },
]

export const ALTROCK_IDEAS: GigIdea[] = [
  {
    title: 'Heavy drop D riff',
    mood: 'Loud and syncopated, early-2000s alt-metal style, in D.',
    tone: 'Modern metal',
    bars: 2,
    bpm: 100,
    steps: [
      { head: 'Set up.', text: 'Tune your low E string down to D (it should match the open D string an octave lower). _Modern metal_ tone, _Bars_, _2_ bars, _100_ BPM, _Click_ on. Show _16_ pads.' },
      { head: 'The drums.', text: 'Press [1] for the nu-metal beat.' },
      { head: 'Track 1, the riff.', text: 'Press [Q] and chug the open low **D** in sixteenths with your palm muting, and hit **F5** (3rd fret, one finger across the low two strings) and **G5** (5th fret) on the kick hits.' },
      { head: 'Track 2, the hook.', text: 'Press [W] and strike [5] (dark piano) at the start of the loop.' },
      { head: 'Now play.', text: 'Untick _Click_. Play the riff along, then break it up: hit [6] (scratch) in a gap, [8] (gang shout) on the 4 of the second bar.' },
      { head: 'The drop.', text: 'Stop the loops with [Space], hit [C] (sub drop), then all in again with [V] (impact) and a big **D5**.' },
    ],
    tip: 'Palm muting is half the sound: rest the side of your picking hand on the strings right by the bridge.',
  },
  {
    title: 'Quiet verse, loud chorus',
    mood: 'Moody piano verse, then the guitars kick in: the big alt rock move.',
    tone: 'Clean',
    bars: 4,
    bpm: 100,
    steps: [
      { head: 'Set up.', text: '_Clean_ tone, _Bars_, _4_ bars, _100_ BPM, _Click_ on. Show _16_ pads.' },
      { head: 'The verse.', text: 'Press [5] (dark piano): **Dm** · **Bb** · **F** · **C**. Press [Q] and pick single notes of each chord over it.' },
      { head: 'Build.', text: 'Strike [N] (riser) four beats before the top of the loop.' },
      { head: 'The chorus.', text: 'Start [2] (alt rock drive beat) on the one, switch to the _Grunge_ tone and strum power chords **D5** · **A#5** · **F5** · **C5** in eighths.' },
      { head: 'Now play.', text: 'Untick _Click_, record the chorus on [W] and solo over it in D minor pentatonic (10th fret: D F G A C).' },
    ],
  },
]

export const POP_IDEAS: GigIdea[] = [
  {
    title: 'The four chords',
    mood: 'Bright, happy and catchy: C, G, Am, F, the chords of a thousand hits.',
    tone: 'Clean',
    bars: 4,
    bpm: 110,
    steps: [
      { head: 'Set up.', text: '_Clean_ tone, _Bars_, _4_ bars, _110_ BPM, _Click_ on. The pluck loop is four bars at 110 BPM. Show _16_ pads.' },
      { head: 'The beat.', text: 'Press [1] for the pop beat.' },
      { head: 'Track 1, the chords.', text: 'Press [Q] and strum **C** · **G** · **Am** · **F**, one chord a bar: down, down-up, up-down-up.' },
      { head: 'The sparkle.', text: 'On a bar\'s first click start [5] (pluck loop), and tap [3] (snap) on 2 and 4 if you like.' },
      { head: 'Now play.', text: 'Untick _Click_. Hum a tune over it, then play it on the top two strings: C major pentatonic (C D E G A).' },
      { head: 'The big finish.', text: 'Hit [B] (riser) before the last bar, then [,] (impact) and [7] (supersaw stab) on the one, and stop.' },
    ],
    tip: 'A pop hook is short and repeats: two or three notes, played the same way every time.',
  },
  {
    title: 'Dance-pop with vocal chops',
    mood: 'A four-on-the-floor pop groove on Am, F, C, G.',
    tone: 'Funk clean',
    bars: 4,
    bpm: 120,
    steps: [
      { head: 'Set up.', text: '_Funk clean_ tone, _Bars_, _4_ bars, _120_ BPM, _Click_ on.' },
      { head: 'The beat.', text: 'Press [2] (four on the floor) and [6] (bright pad).' },
      { head: 'Track 1, the chords.', text: 'Press [Q] and play **Am** · **F** · **C** · **G** with short muted eighth strums on the top four strings.' },
      { head: 'Track 2, the hook.', text: 'Tick _Record pads into loops_, press [W] and tap [8] (vocal chop) on the first beat of bars 1 and 3. Untick it after.' },
      { head: 'Now play.', text: 'Untick _Click_. Play the A minor pentatonic at the 5th fret and end phrases on **A** or **C**.' },
    ],
  },
]

export const PARTY_IDEAS: GigIdea[] = [
  {
    title: 'Disco party in A minor',
    mood: 'Get everyone moving: a disco beat, a house bass and funky chords.',
    tone: 'Funk clean',
    bars: 2,
    bpm: 124,
    steps: [
      { head: 'Set up.', text: '_Funk clean_ tone, _Bars_, _2_ bars, _124_ BPM, _Click_ on. The house bass is two bars at 124 BPM. Show _16_ pads.' },
      { head: 'The groove.', text: 'Press [1] (disco beat) and, on a bar\'s first click, [5] (house bass).' },
      { head: 'Track 1, the chords.', text: 'Press [Q] and play **Am7** (x0201x) as short sixteenth "chicka" strums with your fretting hand lightly muting between them, then **D9** (x5455x) on the second bar.' },
      { head: 'Hype.', text: 'Untick _Click_. Hit [8] (hey!) on the 4 of a bar, [7] (air horn) when someone dances.' },
      { head: 'Build and drop.', text: 'Stop the beat with [1], strike [V] (riser) for a bar, then [B] (impact) and [1] again on the one. Add [C] (crowd cheer).' },
    ],
    tip: 'Funk strumming: keep your hand moving in sixteenths all the time and only let some strums hit the strings.',
  },
  {
    title: 'Funk jam on one chord',
    mood: 'One chord, a lot of groove: E minor funk.',
    tone: 'Funk clean',
    bars: 2,
    bpm: 108,
    steps: [
      { head: 'Set up.', text: '_Funk clean_ tone, _Bars_, _2_ bars, _108_ BPM, _Click_ on. Show _16_ pads.' },
      { head: 'The groove.', text: 'Press [2] for the party funk beat.' },
      { head: 'Track 1, the scratch.', text: 'Press [Q] and play **Em7** (022030) as muted sixteenth strums, accenting the "and" of beats 2 and 4.' },
      { head: 'Track 2, a riff.', text: 'Press [W] and play **E G A** on the low E and A strings (0, 3rd fret, open A), short and bouncy.' },
      { head: 'Now play.', text: 'Untick _Click_. Solo with E minor pentatonic at the 12th fret, hit [Z] (siren) and [X] (whistle) for fun.' },
    ],
  },
]

const THEME_IDEAS: Record<ThemeId, GigIdea[]> = {
  ambient: BUILT_IN_IDEAS,
  xmas: XMAS_IDEAS,
  scifi: SCIFI_IDEAS,
  jazz: JAZZ_IDEAS,
  blues: BLUES_IDEAS,
  altrock: ALTROCK_IDEAS,
  pop: POP_IDEAS,
  party: PARTY_IDEAS,
}
export const ideasFor = (theme: ThemeId): GigIdea[] => THEME_IDEAS[theme] ?? BUILT_IN_IDEAS

// ---- Ideas written by Claude, kept in this browser ---------------------------------------------------

const KEY = 'gig-ideas'
const MAX_SAVED = 30

export function loadSavedIdeas(): GigIdea[] {
  try {
    const arr = JSON.parse(localStorage.getItem(KEY) ?? '[]') as GigIdea[]
    return Array.isArray(arr) ? arr.filter((i) => i && typeof i.title === 'string' && Array.isArray(i.steps)).map((i) => ({ ...i, ai: true })) : []
  } catch {
    return []
  }
}

export function saveIdeas(ideas: GigIdea[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ideas.slice(-MAX_SAVED)))
  } catch {
    /* storage unavailable */
  }
}

/** The set as the idea writer sees it: settings, what's on the tracks and pads, and the tone. */
export interface SetSummary {
  theme: { name: string; feel: string }
  tone: string | null
  favoriteTones: string[]
  looper: { mode: string; bars: number; bpm: number; loopSeconds: number; tracks: { track: number; layers: number; muted: boolean }[] }
  pads: { key: string; name: string; mode: string; pitch: number; playing: boolean }[]
  ideasSoFar: string[]
  wish?: string
}

export const themeSummary = (id: ThemeId) => ({ name: themeById(id).name, feel: themeById(id).brief })

export async function fetchIdea(summary: SetSummary): Promise<{ idea?: GigIdea; error?: string }> {
  try {
    const r = await fetch('/api/gig-idea', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ set: summary }) })
    const o = (await r.json()) as { idea?: GigIdea; error?: string }
    if (!r.ok || !o.idea) return { error: o.error ?? `The idea writer answered ${r.status}.` }
    return { idea: { ...o.idea, ai: true } }
  } catch {
    return { error: "Couldn't reach the app's server for a new idea." }
  }
}

export type Token = { t: 'text' | 'b' | 'i' | 'kbd'; s: string }

/** Splits step text into plain text, **bold**, _italic_ and [key] parts. */
export function tokens(text: string): Token[] {
  const out: Token[] = []
  const re = /\*\*([^*]+)\*\*|_([^_]+)_|\[([^\]]{1,8})\]/g
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push({ t: 'text', s: text.slice(last, m.index) })
    out.push(m[1] ? { t: 'b', s: m[1] } : m[2] ? { t: 'i', s: m[2] } : { t: 'kbd', s: m[3] })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ t: 'text', s: text.slice(last) })
  return out
}
