// Built-in pad sounds: drum hits from the band's recorded samples, and vocal and effect sounds made in code
// (rendered once at the context's rate in an OfflineAudioContext, 32-bit float, peak at −1 dBFS). Nothing to
// download, nothing licensed. The vocals are synthesised (formant voices), so they are "oohs" and "aahs", not
// words; real vocals come from a recorded or loaded sound.
import { loadManifest } from '../audio/sampler/bank'
import type { DrumPiece } from '../audio/sampler/types'
import { PACK, packBuffer } from './vocalPack'
import { BEATS } from './beatPatterns'

export type SoundGroup = 'Ambient' | 'Christmas' | 'Sci-fi' | 'Jazz' | 'Blues' | 'Alt rock' | 'Pop' | 'Party' | 'Vocals' | 'FX' | 'Drums' | 'Vocal pack'

export interface SoundDef {
  id: string
  name: string
  group: SoundGroup
  /** Loops well (a sustained pad): suggests Loop mode. */
  loops?: boolean
  /** A few words for the sample browser's search and list. */
  desc?: string
  /** Other groups it shows under (a pack choir is also a Vocal). */
  also?: SoundGroup[]
  /** Recorded pack sounds: kind, search tags, mood, key or held note, tempo, and where it came from. */
  kind?: string
  tags?: string[]
  mood?: string[]
  key?: string
  note?: string
  bpm?: number
  credit?: { title: string; author: string; url: string }
}

const DRUMS: { piece: DrumPiece; name: string; desc?: string }[] = [
  { piece: 'kick', desc: 'deep bass drum hit, beat 1 and 3', name: 'Kick' },
  { piece: 'snare', desc: 'crack on beats 2 and 4', name: 'Snare' },
  { piece: 'hatClosed', desc: 'tight hi-hat tick for eighths', name: 'Hi-hat' },
  { piece: 'hatOpen', desc: 'open, sizzling hi-hat', name: 'Open hat' },
  { piece: 'rimshot', desc: 'woody rim click, soft backbeat', name: 'Rim' },
  { piece: 'crash', desc: 'big cymbal crash for a new section', name: 'Crash' },
  { piece: 'ride', desc: 'ride cymbal ping', name: 'Ride' },
  { piece: 'tomHigh', desc: 'high tom for fills', name: 'Tom high' },
  { piece: 'tomLow', desc: 'low floor tom for fills', name: 'Tom low' },
]

export const SOUNDS: SoundDef[] = [
  ...DRUMS.map((d) => ({ id: `drum:${d.piece}`, name: d.name, group: 'Drums' as const, desc: `${d.desc ?? ''} (recorded kit)` })),
  { id: 'amb:pad', name: 'Warm pad', group: 'Ambient', loops: true, desc: 'lush Am9 synth pad, slowly breathing, A minor' },
  { id: 'amb:shimmer', name: 'Shimmer', group: 'Ambient', loops: true, desc: 'high glassy sparkle, A minor, very wet' },
  { id: 'amb:drone', name: 'Deep drone', group: 'Ambient', loops: true, desc: 'low A drone with its fifth, dark' },
  { id: 'amb:texture', name: 'Rain texture', group: 'Ambient', loops: true, desc: 'soft rain and droplets, no pitch' },
  { id: 'amb:bell', name: 'Glass bell', group: 'Ambient', desc: 'FM glass bell on A, long airy tail' },
  { id: 'amb:swell', name: 'Swell', group: 'Ambient', desc: 'the warm pad fading in and out, into a new section' },
  { id: 'xmas:jingle', name: 'Jingle bells', group: 'Christmas', desc: 'one shake of sleigh bells' },
  { id: 'xmas:sleigh', name: 'Sleigh ride', group: 'Christmas', desc: '2.5 s of sleigh bells shaking, festive' },
  { id: 'xmas:glock', name: 'Glockenspiel', group: 'Christmas', desc: 'glockenspiel twinkle up a C major chord' },
  { id: 'xmas:chimes', name: 'Church bells', group: 'Christmas', desc: 'church bells, ding dong, C and G' },
  { id: 'xmas:choir', name: 'Carol choir', group: 'Christmas', loops: true, desc: 'carol choir singing aah on C major' },
  { id: 'xmas:snow', name: 'Snowfall', group: 'Christmas', loops: true, desc: 'twinkling C major sparkle over a winter wind' },
  { id: 'sci:pad', name: 'Analog pad', group: 'Sci-fi', loops: true, desc: 'warm detuned analog synth pad, Dm9, slowly breathing, D minor' },
  { id: 'sci:arp', name: 'Synth arp', group: 'Sci-fi', loops: true, desc: 'plucky analog arpeggio in sixteenths, Dm then Bb, ping-pong echo, two bars at 120 BPM' },
  { id: 'sci:bass', name: 'Pulse bass', group: 'Sci-fi', loops: true, desc: 'driving eighth-note synth bass, D then Bb, two bars at 120 BPM' },
  { id: 'sci:drone', name: 'Space drone', group: 'Sci-fi', loops: true, desc: 'deep low D drone with a slow rumble, dark and vast' },
  { id: 'sci:choir', name: 'Space choir', group: 'Sci-fi', loops: true, desc: 'distant choir oh on D minor, huge reverb, eerie' },
  { id: 'sci:data', name: 'Computer bleeps', group: 'Sci-fi', loops: true, desc: 'soft computer bleeps and chatter, D minor, two bars at 120 BPM' },
  { id: 'sci:laser', name: 'Laser zap', group: 'Sci-fi', desc: 'FM laser zap diving down, left to right' },
  { id: 'sci:beeps', name: 'Radio beeps', group: 'Sci-fi', desc: 'telemetry beeps from a far probe, with static' },
  { id: 'sci:robot', name: 'Robot voice', group: 'Sci-fi', desc: 'metallic robot singing ah into oh on D' },
  { id: 'sci:sweep', name: 'Warp sweep', group: 'Sci-fi', desc: 'resonant synth sweep rising into warp, build up' },
  { id: 'sci:impact', name: 'Ship landing', group: 'Sci-fi', desc: 'sub boom and a metal clang, a big hit for a drop' },
  { id: 'jazz:rhodes', name: 'Rhodes chord', group: 'Jazz', desc: 'electric piano Fmaj9, soft and warm, F major' },
  { id: 'jazz:comp', name: 'Rhodes comping', group: 'Jazz', loops: true, desc: 'electric piano comping Gm9 C13 Fmaj9, ii-V-I in F, four bars at 100 BPM' },
  { id: 'jazz:walk', name: 'Walking bass', group: 'Jazz', loops: true, desc: 'upright walking bass over Gm7 C7 Fmaj7, four bars at 100 BPM' },
  { id: 'jazz:vibes', name: 'Vibraphone', group: 'Jazz', desc: 'vibraphone up Fmaj7 with motor tremolo' },
  { id: 'jazz:horns', name: 'Horn stab', group: 'Jazz', desc: 'big band brass stab on C13' },
  { id: 'jazz:scat', name: 'Scat', group: 'Jazz', desc: 'sung doo-bee-dah scat phrase, F major' },
  { id: 'blues:organ', name: 'Hammond E7', group: 'Blues', loops: true, desc: 'tonewheel organ holding E7, slow rotary speaker' },
  { id: 'blues:bass', name: 'Shuffle bass', group: 'Blues', loops: true, desc: 'E shuffle bass line, two bars at 96 BPM' },
  { id: 'blues:harp', name: 'Harmonica wail', group: 'Blues', desc: 'blues harmonica bending up and crying on B, E blues' },
  { id: 'blues:piano', name: 'Piano E7', group: 'Blues', desc: 'blues piano hit, grace slide into E7' },
  { id: 'blues:stab', name: 'Band stop hit', group: 'Blues', desc: 'horns, bass and cymbal stop on E9' },
  { id: 'alt:scratch', name: 'DJ scratch', group: 'Alt rock', desc: 'turntable scratch, back and forth' },
  { id: 'alt:backspin', name: 'Backspin', group: 'Alt rock', desc: 'record pulled back fast, slowing to a stop' },
  { id: 'alt:piano', name: 'Dark piano', group: 'Alt rock', loops: true, desc: 'moody piano figure Dm Bb F C, four bars at 100 BPM, D minor' },
  { id: 'alt:shout', name: 'Gang shout', group: 'Alt rock', desc: 'crowd of voices shouting hey' },
  { id: 'alt:feedback', name: 'Amp feedback', group: 'Alt rock', desc: 'guitar amp feedback swelling and breaking up' },
  { id: 'alt:glitch', name: 'Glitch stutter', group: 'Alt rock', desc: 'chord chopped faster and faster, D minor' },
  { id: 'pop:stab', name: 'Supersaw stab', group: 'Pop', desc: 'bright wide synth chord stab, C major' },
  { id: 'pop:pluck', name: 'Pluck loop', group: 'Pop', loops: true, desc: 'eighth-note synth plucks C G Am F, four bars at 110 BPM' },
  { id: 'pop:chop', name: 'Pop vocal chop', group: 'Pop', desc: 'sung oh-oh ah chop, C major, one bar at 110 BPM' },
  { id: 'pop:snap', name: 'Finger snap', group: 'Pop', desc: 'crisp finger snap for 2 and 4' },
  { id: 'pop:sparkle', name: 'Sparkle', group: 'Pop', desc: 'glittery synth run up C major with echo' },
  { id: 'pop:pad', name: 'Bright pad', group: 'Pop', loops: true, desc: 'wide bright supersaw pad on Cadd9, happy' },
  { id: 'party:stab', name: 'House stab', group: 'Party', desc: 'house piano and organ stab on Am7' },
  { id: 'party:bass', name: 'House bass', group: 'Party', loops: true, desc: 'off-beat house bass A, F, G, two bars at 124 BPM' },
  { id: 'party:siren', name: 'Dub siren', group: 'Party', desc: 'wailing dub siren with echo' },
  { id: 'party:whistle', name: 'Party whistle', group: 'Party', desc: 'samba whistle: two tweets and a long trill' },
  { id: 'party:cheer', name: 'Crowd cheer', group: 'Party', desc: 'crowd cheering and clapping, woo' },
  { id: 'party:hey', name: 'Hey!', group: 'Party', desc: 'party crowd shouting hey' },
  { id: 'vox:choir', name: 'Choir aah', group: 'Vocals', loops: true, desc: 'choir aah on A minor, wide hall' },
  { id: 'vox:ooh', name: 'Vox ooh', group: 'Vocals', loops: true, desc: 'soft vocal ooh on A, airy' },
  { id: 'vox:stab', name: 'Vox stab', group: 'Vocals', desc: 'short sung stab, punchy' },
  { id: 'vox:hum', name: 'Low hum', group: 'Vocals', loops: true, desc: 'low hummed A, warm bed' },
  { id: 'vox:solo', name: 'Solo aah', group: 'Vocals', loops: true, desc: 'one female voice singing aah on E, gentle vibrato, A minor' },
  { id: 'vox:angel', name: 'Angel ee', group: 'Vocals', loops: true, desc: 'high airy soprano ee on A, ethereal' },
  { id: 'vox:monk', name: 'Monk chant', group: 'Vocals', loops: true, desc: 'deep male oh chant on A and E, cathedral' },
  { id: 'vox:oohmaj', name: 'Ooh major', group: 'Vocals', loops: true, desc: 'warm ooh choir on C major, happy' },
  { id: 'vox:breath', name: 'Breathy air', group: 'Vocals', loops: true, desc: 'whispered breath texture, no pitch' },
  { id: 'vox:phrase', name: 'Vocal phrase', group: 'Vocals', desc: 'short sung ooh melody E D C A, A minor' },
  { id: 'vox:swell', name: 'Choir swell', group: 'Vocals', desc: 'choir rising from nothing to full, into a new section' },
  { id: 'vox:chop', name: 'Vocal chops', group: 'Vocals', desc: 'one bar of chopped ah stutters at 120 BPM, A minor' },
  { id: 'fx:riser', name: 'Riser', group: 'FX', desc: 'noise and pitch rising, build up' },
  { id: 'fx:down', name: 'Downlifter', group: 'FX', desc: 'falling sweep after a drop' },
  { id: 'fx:impact', name: 'Impact', group: 'FX', desc: 'big boom hit for a drop' },
  { id: 'fx:revcrash', name: 'Reverse crash', group: 'FX', desc: 'reversed cymbal swell into the one' },
  { id: 'fx:subdrop', name: 'Sub drop', group: 'FX', desc: 'deep sub bass drop' },
  { id: 'fx:horn', name: 'Air horn', group: 'FX', desc: 'party air horn' },
  { id: 'fx:laser', name: 'Laser', group: 'FX', desc: 'zappy synth laser' },
  { id: 'fx:vinyl', name: 'Tape stop', group: 'FX', desc: 'tape stop, slowing down to a halt' },
]

const packDesc = (p: (typeof PACK)[number]) =>
  [
    p.mood.join(', '),
    p.key,
    p.note && `on ${p.note.replace(/-?\d+$/, '')}`,
    p.bpm && `${p.bpm} BPM`,
    p.tags.filter((t) => !p.mood.includes(t)).slice(0, 4).join(', '),
  ]
    .filter(Boolean)
    .join(' · ')

SOUNDS.push(
  ...PACK.map(
    (p): SoundDef => ({
      id: p.id,
      name: p.name,
      group: 'Vocal pack',
      also: p.cat === 'Christmas' ? ['Christmas', 'Vocals'] : p.cat === 'FX' ? ['FX', 'Vocals'] : ['Vocals'],
      loops: p.loops,
      desc: packDesc(p),
      kind: p.cat,
      tags: p.tags,
      mood: p.mood,
      key: p.key,
      note: p.note,
      bpm: p.bpm,
      credit: { title: p.src.title, author: p.src.author, url: p.src.url },
    }),
  ),
)

// Drum beats (beatPatterns.ts) as looping pads: rendered at the looper's tempo when hit.
SOUNDS.push(
  ...BEATS.map(
    (b): SoundDef => ({ id: `beat:${b.id}`, name: `${b.name} beat`, group: 'Drums', loops: true, desc: `drum loop, ${b.style.toLowerCase()}: ${b.desc}, at the looper's tempo`, tags: ['loop', 'beat', 'groove'] }),
  ),
)

export type SoundFilter = 'All' | 'Favorites' | SoundGroup

// ---- Search ------------------------------------------------------------------------------------------------
// Every word typed must match the sound somewhere (name, kind, tags, mood, key, note, tempo, author,
// description), by the start of a word, or anywhere for words of 4+ letters. Words have their usual
// stand-ins (aah finds ah and ahh, xmas finds Christmas and Santa, calm finds soft and chill), and keys
// read as musicians type them: "Am", "a minor", "F#", "f sharp", "Bb", "Dm7". Best matches come first:
// a hit in the name beats one in the tags, which beats one in the description.

const SYNONYMS: string[][] = [
  ['ah', 'aah', 'ahh', 'aa', 'aaah', 'haaa'],
  ['ooh', 'oo', 'oooo', 'ouuuh', 'uuu', 'oh'],
  ['hum', 'humming', 'hummed', 'hums', 'mmm'],
  ['breath', 'breathe', 'breathing', 'inhale', 'exhale', 'sigh'],
  ['whisper', 'whispers', 'whispering', 'whispered'],
  ['xmas', 'christmas', 'santa', 'festive', 'holiday'],
  ['jazz', 'jazzy', 'swing', 'bebop', 'lounge'],
  ['party', 'dance', 'house', 'club', 'disco'],
  ['rock', 'alt', 'alternative', 'nu-metal', 'metal', 'grunge'],
  ['scifi', 'sci-fi', 'space', 'synth', 'synthwave', 'retro', 'robot', 'alien', 'cosmic'],
  ['vox', 'vocal', 'vocals', 'voice', 'voices', 'sung', 'singing', 'sings'],
  ['choir', 'choirs', 'choral', 'chorus', 'chant'],
  ['chop', 'chops', 'chopped', 'stutter'],
  ['riser', 'rise', 'build', 'buildup', 'crescendo', 'swell', 'uplifter'],
  ['calm', 'soft', 'gentle', 'chill', 'relax', 'warm'],
  ['dreamy', 'dream', 'dreaming', 'ethereal', 'floating', 'airy'],
  ['dark', 'eerie', 'moody', 'deep'],
  ['happy', 'joyful', 'cheerful', 'celebration'],
  ['heavenly', 'heaven', 'angelic', 'angel', 'holy', 'divine', 'church', 'cathedral'],
  ['female', 'woman', 'girl', 'soprano'],
  ['male', 'man', 'men', 'tenor'],
  ['reverse', 'reversed'],
  ['loop', 'loops', 'loopable', 'bed', 'sustain'],
  ['hit', 'stab', 'one shot', 'shot'],
  ['pad', 'pads', 'drone'],
]
const SYN = new Map<string, string[]>()
for (const g of SYNONYMS) for (const w of g) SYN.set(w, [...new Set([...(SYN.get(w) ?? []), ...g])])

const FLATS: Record<string, string> = { db: 'c#', eb: 'd#', gb: 'f#', ab: 'g#', bb: 'a#' }
const isNote = (w: string) => /^[a-g]#?$/.test(w)

/** Lower case words, with keys spelled one way: "F sharp minor" and "F#m" both become "f# minor". */
function words(text: string): string[] {
  const out: string[] = []
  const t = text
    .toLowerCase()
    .replace(/♯/g, '#')
    .replace(/\b([a-g])\s*-?sharp\b/g, '$1#')
    .replace(/\b([a-g])\s*-?flat\b/g, '$1b')
  for (let w of t.split(/[^a-z0-9#]+/).filter(Boolean)) {
    if (FLATS[w.replace(/m(in)?(7|9)?$/, '')] && /^[a-g]b(m|min)?(7|9)?$/.test(w)) {
      const m = w.match(/^([a-g]b)(m|min)?/)!
      out.push(FLATS[m[1]])
      if (m[2]) out.push('minor')
      continue
    }
    const k = w.match(/^([a-g]#?)(m|min|maj|major|minor)(7|9)?$/)
    if (k) {
      out.push(k[1], k[2].startsWith('maj') ? 'major' : 'minor')
      continue
    }
    if (w === 'min') w = 'minor'
    if (w === 'maj') w = 'major'
    const bpm = w.match(/^(\d{2,3})bpm$/)
    if (bpm) {
      out.push(bpm[1], 'bpm')
      continue
    }
    out.push(w)
  }
  return out
}

interface Hay {
  s: SoundDef
  i: number
  fields: { w: string[]; text: string; weight: number }[]
}
let hays: Hay[] | null = null
function hayOf(s: SoundDef, i: number): Hay {
  const f = (text: string, weight: number) => ({ w: words(text), text: words(text).join(' '), weight })
  const note = s.note ? `${s.note} ${s.note.replace(/-?\d+$/, '')}` : ''
  return {
    s,
    i,
    fields: [
      f(s.name, 4),
      f(`${s.kind ?? ''} ${s.group} ${(s.also ?? []).join(' ')} ${(s.tags ?? []).join(' ')} ${(s.mood ?? []).join(' ')}`, 2),
      f(`${s.key ?? ''} ${note} ${s.bpm ? `${s.bpm} bpm` : ''} ${s.loops ? 'loop bed' : 'one shot hit'}`, 2),
      f(`${s.desc ?? ''} ${s.credit ? `${s.credit.author} freesound cc0 recorded` : ''}`, 1),
    ],
  }
}

/** How well one typed word matches a field: 0 no, 1 by a word's start or inside a long word, 2 a whole word.
 *  Note names and words of one or two letters ("ho", "ah") only match whole words. */
function hit(word: string, field: Hay['fields'][number]): number {
  if (isNote(word)) return field.w.includes(word) ? 2 : 0
  let got = 0
  for (const alt of SYN.get(word) ?? [word]) {
    if (alt.includes(' ')) {
      if (field.text.includes(alt)) return 2
      continue
    }
    if (field.w.includes(alt)) return 2
    if (alt.length > 2 && (field.w.some((w) => w.startsWith(alt)) || (alt.length >= 4 && field.text.includes(alt)))) got = 1
  }
  return got
}

/** Sounds that match every word typed, best match first; starred ones before the rest. */
export function searchSounds(query: string, group: SoundFilter, favs: string[] = []) {
  hays ??= SOUNDS.map(hayOf)
  const q = words(query)
  const found: { s: SoundDef; i: number; score: number }[] = []
  for (const h of hays) {
    const s = h.s
    if (group === 'Favorites' ? !favs.includes(s.id) : group !== 'All' && s.group !== group && !s.also?.includes(group)) continue
    let score = 0
    let all = true
    for (const w of q) {
      let best = 0
      for (const f of h.fields) {
        const m = hit(w, f)
        if (m) best = Math.max(best, f.weight + m - 1)
      }
      if (!best) {
        all = false
        break
      }
      score += best
    }
    if (all) found.push({ s, i: h.i, score })
  }
  const star = (id: string) => (favs.includes(id) ? 0 : 1)
  return found.sort((a, b) => star(a.s.id) - star(b.s.id) || b.score - a.score || a.i - b.i).map((x) => x.s)
}

/** Handy words to search by, for the browser's quick picks. */
export const QUICK_SEARCHES = ['choir', 'ooh', 'aah', 'hum', 'breath', 'whisper', 'chop', 'riser', 'ho ho ho', 'calm', 'dreamy', 'dark', 'heavenly', 'festive', 'space', 'jazz', 'blues', 'party', 'female', 'male', 'loop']

export const soundName = (id: string) => SOUNDS.find((s) => s.id === id)?.name ?? id

// ---- Drums: the band's samples, a firm hit, loaded on their own ------------------------------------------

const drumCache = new Map<string, Promise<AudioBuffer | null>>()
function drum(ctx: BaseAudioContext, piece: DrumPiece): Promise<AudioBuffer | null> {
  const key = `${ctx.sampleRate}:${piece}`
  let p = drumCache.get(key)
  if (!p) {
    p = (async () => {
      const m = await loadManifest()
      const layers = m.instruments.drums?.pieces?.[piece]?.layers
      if (!layers?.length) return null
      const sorted = [...layers].sort((a, b) => a.vel - b.vel)
      const l = sorted[Math.max(0, sorted.length - 2)]
      const r = await fetch(`${import.meta.env.BASE_URL}samples/band/${l.files[0]}`)
      if (!r.ok) return null
      return ctx.decodeAudioData(await r.arrayBuffer())
    })().catch(() => null)
    p.then((b) => b || drumCache.delete(key))
    drumCache.set(key, p)
  }
  return p
}

// ---- Synthesis helpers ---------------------------------------------------------------------------------

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

function noise(ctx: BaseAudioContext, sec: number): AudioBufferSourceNode {
  const b = ctx.createBuffer(1, Math.ceil(sec * ctx.sampleRate), ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const s = ctx.createBufferSource()
  s.buffer = b
  return s
}

/** A stereo hall: decorrelated noise tails, darkening as they decay. */
function hall(ctx: BaseAudioContext, sec: number, bright = 0.5): AudioBuffer {
  const len = Math.round(sec * ctx.sampleRate)
  const b = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate
      const a = bright * Math.exp(-t * 2.5) + 0.05
      lp += a * (Math.random() * 2 - 1 - lp)
      d[i] = lp * Math.exp((-6.9 * t) / sec) * Math.min(1, t / 0.01)
    }
  }
  return b
}

/** dry + reverb into the destination. */
function withVerb(ctx: OfflineAudioContext, input: AudioNode, mix: number, sec = 2.2, bright = 0.5) {
  const dry = ctx.createGain()
  dry.gain.value = 1
  const conv = ctx.createConvolver()
  conv.buffer = hall(ctx, sec, bright)
  const wet = ctx.createGain()
  wet.gain.value = mix
  input.connect(dry).connect(ctx.destination)
  input.connect(conv).connect(wet).connect(ctx.destination)
}

function normalise(b: AudioBuffer, peakDb = -1): AudioBuffer {
  let peak = 0
  for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) peak = Math.max(peak, Math.abs(v))
  const k = peak > 0 ? Math.pow(10, peakDb / 20) / peak : 1
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c)
    for (let i = 0; i < d.length; i++) d[i] *= k
  }
  return b
}

// Vowel formants (frequency, bandwidth, level dB), a blend of male and female averages.
const VOWELS: Record<string, [number, number, number][]> = {
  a: [
    [750, 90, 0],
    [1180, 110, -6],
    [2800, 150, -18],
    [3500, 200, -24],
  ],
  o: [
    [400, 80, 0],
    [800, 90, -10],
    [2600, 140, -26],
    [3300, 200, -32],
  ],
  u: [
    [320, 70, 0],
    [700, 90, -16],
    [2500, 140, -30],
    [3300, 200, -36],
  ],
  e: [
    [480, 80, 0],
    [1900, 120, -10],
    [2600, 150, -14],
    [3400, 200, -22],
  ],
}

/**
 * A group of voices singing a vowel: each a band-limited sawtooth (the glottis) with its own detune, vibrato
 * and onset, plus a little breath, through the vowel's formant filters. `glide` morphs from another vowel.
 */
function voices(ctx: OfflineAudioContext, notes: number[], perNote: number, vowel: string, start: number, dur: number, out: AudioNode, opts: { attack?: number; release?: number; glide?: string; tight?: boolean } = {}) {
  const attack = opts.attack ?? 0.25
  const release = opts.release ?? 0.5
  const bus = ctx.createGain()
  const filters = VOWELS[vowel].map(([f, bw, db], k) => {
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = f / bw
    const from = opts.glide ? VOWELS[opts.glide][k][0] : f
    bp.frequency.setValueAtTime(from, start)
    if (opts.glide) bp.frequency.linearRampToValueAtTime(f, start + 0.18)
    const g = ctx.createGain()
    g.gain.value = Math.pow(10, db / 20) * (f / 600)
    bus.connect(bp).connect(g).connect(out)
    return bp
  })
  void filters
  for (const m of notes)
    for (let v = 0; v < perNote; v++) {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = midiHz(m)
      osc.detune.value = (Math.random() - 0.5) * 18
      const vib = ctx.createOscillator()
      vib.frequency.value = 4.8 + Math.random() * 1.2
      const vibAmt = ctx.createGain()
      vibAmt.gain.value = 0
      const t0 = start + (opts.tight ? 0 : Math.random() * 0.06)
      // Vibrato grows in after the onset, as singers do.
      vibAmt.gain.setValueAtTime(0, t0)
      vibAmt.gain.linearRampToValueAtTime(14 + Math.random() * 8, t0 + Math.min(0.8, dur * 0.5))
      vib.connect(vibAmt).connect(osc.detune)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0, t0)
      env.gain.linearRampToValueAtTime(1 / (notes.length * perNote), t0 + attack)
      env.gain.setValueAtTime(1 / (notes.length * perNote), t0 + dur - release)
      env.gain.linearRampToValueAtTime(0, t0 + dur)
      // A gentle low-pass: a voice, not a buzz.
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 4200
      osc.connect(lp).connect(env).connect(bus)
      osc.start(t0)
      vib.start(t0)
      osc.stop(t0 + dur + 0.05)
      vib.stop(t0 + dur + 0.05)
    }
  // Breath: soft noise through the same formants.
  const n = noise(ctx, dur)
  const ng = ctx.createGain()
  ng.gain.setValueAtTime(0, start)
  ng.gain.linearRampToValueAtTime(0.012, start + attack)
  ng.gain.linearRampToValueAtTime(0, start + dur)
  n.connect(ng).connect(bus)
  n.start(start)
}

async function render(sec: number, rate: number, build: (ctx: OfflineAudioContext) => void): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(sec * rate), rate)
  build(ctx)
  const b = await ctx.startRendering()
  // A 1 ms fade in and 20 ms fade out, so a sound never starts or stops with a click.
  const fin = Math.round(rate * 0.001)
  const fout = Math.min(b.length >> 2, Math.round(rate * 0.02))
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c)
    for (let i = 0; i < fin; i++) d[i] *= i / fin
    for (let i = 0; i < fout; i++) d[d.length - 1 - i] *= i / fout
  }
  return normalise(b)
}

/** Brings a dense one-shot down to `maxDb` RMS, so a whistle or a feedback squeal isn't far louder than a piano hit. */
function tame(b: AudioBuffer, maxDb = -16): AudioBuffer {
  let ss = 0
  let n = 0
  for (let c = 0; c < b.numberOfChannels; c++)
    for (const v of b.getChannelData(c)) {
      ss += v * v
      n++
    }
  const db = 10 * Math.log10(ss / Math.max(1, n) + 1e-12)
  if (db <= maxDb) return b
  const k = Math.pow(10, (maxDb - db) / 20)
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c)
    for (let i = 0; i < d.length; i++) d[i] *= k
  }
  return b
}

/**
 * A seamless loop: renders `sec` plus `fade` seconds of a sound that sustains throughout, then crossfades the
 * extra tail (equal power) over the start, so the end runs straight into the beginning with no gap or click.
 */
async function renderLoop(sec: number, fade: number, rate: number, build: (ctx: OfflineAudioContext, total: number) => void): Promise<AudioBuffer> {
  const total = sec + fade
  const ctx = new OfflineAudioContext(2, Math.ceil(total * rate), rate)
  build(ctx, total)
  const full = await ctx.startRendering()
  const n = Math.round(sec * rate)
  const f = Math.round(fade * rate)
  const out = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: rate })
  for (let c = 0; c < 2; c++) {
    const src = full.getChannelData(c)
    const dst = out.getChannelData(c)
    dst.set(src.subarray(0, n))
    for (let i = 0; i < f; i++) {
      const x = (i / f) * (Math.PI / 2)
      dst[i] = src[i] * Math.sin(x) + src[n + i] * Math.cos(x)
    }
  }
  // Beds sit under the guitar: well below full scale, so three can run at once without squashing.
  return normalise(out, -10)
}

function reverse(b: AudioBuffer, ctx: BaseAudioContext): AudioBuffer {
  const out = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate)
  for (let c = 0; c < b.numberOfChannels; c++) out.copyToChannel(b.getChannelData(c).slice().reverse(), c)
  return out
}

// ---- Christmas: small bells, glockenspiel, church bells, a carol choir (all in C major) ------------------

/** One shake of a strap of small bells: a handful of tiny inharmonic bells struck within a few milliseconds. */
function jingle(c: BaseAudioContext, out: AudioNode, at: number, amp: number) {
  const bells = 7
  for (let b = 0; b < bells; b++) {
    const f = 2600 + Math.random() * 3800
    const t0 = at + Math.random() * 0.035
    const pan = c.createStereoPanner()
    pan.pan.value = Math.random() * 1.2 - 0.6
    pan.connect(out)
    for (const [ratio, lvl, dec] of [
      [1, 1, 0.22],
      [2.76, 0.45, 0.12],
      [5.4, 0.2, 0.06],
    ]) {
      const o = c.createOscillator()
      o.frequency.value = Math.min(19000, f * ratio)
      const g = c.createGain()
      const d = dec * (0.7 + Math.random() * 0.6)
      g.gain.setValueAtTime(0, t0)
      g.gain.linearRampToValueAtTime((amp * lvl) / bells, t0 + 0.002)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d)
      o.connect(g).connect(pan)
      o.start(t0)
      o.stop(t0 + d + 0.02)
    }
  }
  // The rattle of the strap: a short burst of bright noise.
  const n = noise(c, 0.08) as AudioBufferSourceNode
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 6000
  const g = c.createGain()
  g.gain.setValueAtTime(amp * 0.12, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07)
  n.connect(hp).connect(g).connect(out)
  n.start(at)
}

/** A struck metal bar (glockenspiel): bright fundamental, the bar's 2.76 and 5.4 overtones dying fast. */
function glockNote(c: BaseAudioContext, out: AudioNode, m: number, at: number, amp: number) {
  for (const [ratio, lvl, dec] of [
    [1, 1, 1.6],
    [2.76, 0.3, 0.35],
    [5.4, 0.12, 0.12],
  ]) {
    const o = c.createOscillator()
    o.frequency.value = midiHz(m) * ratio
    const g = c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(amp * lvl, at + 0.002)
    g.gain.exponentialRampToValueAtTime(0.0001, at + dec)
    o.connect(g).connect(out)
    o.start(at)
    o.stop(at + dec + 0.02)
  }
}

/** A church bell: hum, prime, minor third, fifth and nominal, each ringing for its own time. */
function churchBell(c: BaseAudioContext, out: AudioNode, m: number, at: number, amp: number) {
  for (const [ratio, lvl, dec] of [
    [0.5, 0.5, 6],
    [1, 0.8, 4.5],
    [1.2, 0.45, 3.5],
    [1.5, 0.25, 2.5],
    [2, 0.6, 2.8],
    [2.5, 0.2, 1.5],
    [3, 0.15, 1.1],
    [4.2, 0.08, 0.6],
  ]) {
    const o = c.createOscillator()
    o.frequency.value = midiHz(m) * ratio
    o.detune.value = (Math.random() - 0.5) * 6
    const g = c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(amp * lvl, at + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, at + dec)
    o.connect(g).connect(out)
    o.start(at)
    o.stop(at + dec + 0.05)
  }
}

const XMAS: Record<string, (rate: number) => Promise<AudioBuffer>> = {
  'xmas:jingle': (rate) => render(1.2, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.25, 1.2, 0.8)
    jingle(c, bus, 0, 1)
  }),
  // Two and a half seconds of shaking on eighth notes at about 120 BPM, swelling in and out.
  'xmas:sleigh': (rate) => render(3.2, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1.4, 0.8)
    for (let k = 0; k < 11; k++) {
      const x = k / 10
      jingle(c, bus, k * 0.25 + (Math.random() - 0.5) * 0.01, (0.35 + 0.65 * Math.sin(Math.PI * x)) * (k % 2 ? 0.7 : 1))
    }
  }),
  // A twinkle up the C major chord: C6 E6 G6 C7 E7.
  'xmas:glock': (rate) => render(3.5, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.45, 2.5, 0.7)
    ;[84, 88, 91, 96, 100].forEach((m, k) => glockNote(c, bus, m, k * 0.11, 0.5 - k * 0.04))
  }),
  // Ding, dong: C5 then G4, a big stone room.
  'xmas:chimes': (rate) => render(8, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.6, 5, 0.4)
    churchBell(c, bus, 72, 0, 0.5)
    churchBell(c, bus, 67, 1.1, 0.45)
  }),
  // C major: C3 C4 E4 G4 sung on "aah", a warm hall.
  'xmas:choir': (rate) => renderLoop(8, 2, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.55, 3, 0.45)
    voices(c, [48, 60, 64, 67], 3, 'a', 0, t + 0.5, bus, { attack: 0.5, release: 0.01 })
  }),
  // High sines in C major (C6 E6 G6 D7) twinkling slowly over a soft winter wind.
  'xmas:snow': (rate) => renderLoop(12, 3, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 1.1, 5, 0.6)
    ;[84, 88, 91, 98].forEach((m, k) => {
      const o = c.createOscillator()
      o.frequency.value = midiHz(m)
      o.detune.value = (Math.random() - 0.5) * 6
      const g = c.createGain()
      g.gain.value = 0.045
      const trem = c.createOscillator()
      trem.frequency.value = 0.12 + k * 0.09
      const td = c.createGain()
      td.gain.value = 0.04
      trem.connect(td).connect(g.gain)
      o.connect(g).connect(bus)
      o.start(0)
      trem.start(0)
      o.stop(t + 0.1)
      trem.stop(t + 0.1)
    })
    const n = noise(c, t + 0.1)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.2
    bp.frequency.value = 700
    const lfo = c.createOscillator()
    lfo.frequency.value = 1 / 7
    const depth = c.createGain()
    depth.gain.value = 350
    lfo.connect(depth).connect(bp.frequency)
    const g = c.createGain()
    g.gain.value = 0.05
    n.connect(bp).connect(g).connect(c.destination)
    n.start(0)
    lfo.start(0)
  }),
}

// ---- Sci-fi: analog synths, lasers, beeps and a space choir (all in D minor, rhythmic ones at 120 BPM) -------

/**
 * A rhythmic loop: renders `sec` plus a `tail` for echoes and reverb, then adds the tail back over the start,
 * the way the loop would sound going round: notes keep their attack on the one, and the echoes carry over.
 */
async function renderWrap(sec: number, tail: number, rate: number, build: (ctx: OfflineAudioContext, sec: number) => void): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil((sec + tail) * rate), rate)
  build(ctx, sec)
  const full = await ctx.startRendering()
  const n = Math.round(sec * rate)
  const out = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: rate })
  for (let c = 0; c < 2; c++) {
    const src = full.getChannelData(c)
    const dst = out.getChannelData(c)
    dst.set(src.subarray(0, n))
    for (let i = n; i < src.length; i++) dst[i % n] += src[i]
  }
  return normalise(out, -10)
}

/** A ping-pong echo (left, right, left...) into `out`; returns its input. */
function pingPong(c: BaseAudioContext, out: AudioNode, time: number, feedback: number, mix: number): AudioNode {
  const input = c.createGain()
  const merge = c.createChannelMerger(2)
  const dl = c.createDelay(2)
  const dr = c.createDelay(2)
  dl.delayTime.value = time
  dr.delayTime.value = time
  const fl = c.createGain()
  const fr = c.createGain()
  fl.gain.value = feedback
  fr.gain.value = feedback
  const tone = c.createBiquadFilter()
  tone.frequency.value = 3500
  const wet = c.createGain()
  wet.gain.value = mix
  input.connect(out)
  input.connect(tone).connect(dl)
  dl.connect(fl).connect(dr)
  dr.connect(fr).connect(dl)
  dl.connect(merge, 0, 0)
  dr.connect(merge, 0, 1)
  merge.connect(wet).connect(out)
  return input
}

/** One analog-style synth note: two detuned saws through a lowpass whose cutoff snaps open and closes. */
function synthNote(c: BaseAudioContext, out: AudioNode, m: number, at: number, dur: number, o: { amp?: number; cut?: number; env?: number; q?: number; type?: OscillatorType; pan?: number } = {}) {
  const lp = c.createBiquadFilter()
  lp.Q.value = o.q ?? 6
  const cut = o.cut ?? 500
  lp.frequency.setValueAtTime(cut + (o.env ?? 3000), at)
  lp.frequency.exponentialRampToValueAtTime(cut, at + Math.min(dur, 0.18))
  const g = c.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(o.amp ?? 0.3, at + 0.004)
  g.gain.setTargetAtTime(0, at + dur, 0.03)
  const p = c.createStereoPanner()
  p.pan.value = o.pan ?? 0
  lp.connect(g).connect(p).connect(out)
  for (const d of [-8, 8]) {
    const osc = c.createOscillator()
    osc.type = o.type ?? 'sawtooth'
    osc.frequency.value = midiHz(m)
    osc.detune.value = d
    osc.connect(lp)
    osc.start(at)
    osc.stop(at + dur + 0.3)
  }
}

const BEAT = 0.5 // 120 BPM

const SCIFI: Record<string, (rate: number) => Promise<AudioBuffer>> = {
  // Dm9 (D3 A3 C4 E4 F4) on pairs of detuned saws, a slow filter breathing in a big hall.
  'sci:pad': (rate) => renderLoop(12, 3, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.7, 4.5, 0.4)
    const lp = c.createBiquadFilter()
    lp.Q.value = 2
    lp.frequency.value = 1000
    const lfo = c.createOscillator()
    lfo.frequency.value = 1 / 7.5
    const depth = c.createGain()
    depth.gain.value = 550
    lfo.connect(depth).connect(lp.frequency)
    lfo.start(0)
    lp.connect(bus)
    ;[50, 57, 60, 64, 65].forEach((m, k) => {
      const g = c.createGain()
      g.gain.setValueAtTime(0, 0)
      g.gain.linearRampToValueAtTime(0.06, 1.5)
      const p = c.createStereoPanner()
      p.pan.value = (k % 2 ? 1 : -1) * 0.25 * k
      g.connect(p).connect(lp)
      for (const d of [-9, 0, 9]) {
        const o = c.createOscillator()
        o.type = 'sawtooth'
        o.frequency.value = midiHz(m)
        o.detune.value = d + (Math.random() - 0.5) * 3
        o.connect(g)
        o.start(0)
        o.stop(t + 0.1)
      }
    })
  }),
  // Two bars of sixteenths: Dm then Bb, a plucky analog arp with a ping-pong echo.
  'sci:arp': (rate) => renderWrap(4, 3, rate, (c, sec) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.25, 2, 0.5)
    const echo = pingPong(c, bus, BEAT * 0.75, 0.4, 0.45)
    const bars = [
      [62, 69, 65, 69, 74, 69, 65, 69],
      [58, 65, 62, 65, 70, 65, 62, 65],
    ]
    const step = BEAT / 4
    for (let i = 0; i * step < sec - 1e-6; i++) {
      const bar = bars[Math.floor(i / 16) % 2]
      const m = bar[i % 8]
      synthNote(c, echo, m, i * step, step * 0.6, { amp: i % 4 === 0 ? 0.32 : 0.24, cut: 700, env: 3800, q: 7 })
    }
  }),
  // A driving eighth-note bass: D for a bar, then Bb, with the filter snapping on every note.
  'sci:bass': (rate) => renderWrap(4, 0.5, rate, (c, sec) => {
    const bus = c.createGain()
    bus.connect(c.destination)
    const step = BEAT / 2
    for (let i = 0; i * step < sec - 1e-6; i++) {
      const root = i < 8 ? 38 : 34
      const m = i % 4 === 3 ? root + 12 : root
      synthNote(c, bus, m, i * step, step * 0.8, { amp: 0.4, cut: 180, env: 1400, q: 8 })
    }
  }),
  // Low D sines that beat slowly against each other, under a deep rumble.
  'sci:drone': (rate) => renderLoop(12, 3, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.5, 5, 0.25)
    ;[
      [26, -4, -0.3],
      [38, 3, 0.3],
      [45, 0, 0],
      [50, -6, -0.5],
      [50, 6, 0.5],
    ].forEach(([m, d, pan], k) => {
      const o = c.createOscillator()
      o.type = k > 2 ? 'triangle' : 'sine'
      o.frequency.value = midiHz(m)
      o.detune.value = d
      const g = c.createGain()
      g.gain.value = k > 2 ? 0.05 : 0.18
      const p = c.createStereoPanner()
      p.pan.value = pan
      o.connect(g).connect(p).connect(bus)
      o.start(0)
      o.stop(t + 0.1)
    })
    const n = noise(c, t + 0.1)
    const lp = c.createBiquadFilter()
    lp.frequency.value = 160
    lp.Q.value = 3
    const lfo = c.createOscillator()
    lfo.frequency.value = 1 / 6
    const depth = c.createGain()
    depth.gain.value = 70
    lfo.connect(depth).connect(lp.frequency)
    lfo.start(0)
    const ng = c.createGain()
    ng.gain.value = 0.25
    n.connect(lp).connect(ng).connect(bus)
    n.start(0)
  }),
  // A distant choir singing "oh" on D minor (D3 A3 D4 F4), drifting in a huge space.
  'sci:choir': (rate) => renderLoop(10, 3, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 1.1, 6, 0.55)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 220
    hp.connect(bus)
    voices(c, [50, 57, 62, 65], 3, 'o', 0, t + 0.5, hp, { attack: 0.8, release: 0.01 })
  }),
  // Computer chatter: soft high bleeps in D minor pentatonic on a sixteenth grid, two bars at 120 BPM.
  'sci:data': (rate) => renderWrap(4, 2, rate, (c, sec) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.35, 1.6, 0.8)
    const echo = pingPong(c, bus, BEAT * 0.5, 0.3, 0.35)
    const notes = [86, 89, 91, 93, 96, 98]
    const step = BEAT / 4
    // A fixed pattern so the loop is the same every time.
    const hits = [0, 3, 5, 6, 10, 13, 14, 16, 19, 22, 24, 26, 27, 30]
    hits.forEach((i, k) => {
      if (i * step >= sec) return
      const o = c.createOscillator()
      o.type = k % 3 ? 'sine' : 'square'
      o.frequency.value = midiHz(notes[(k * 5 + (k >> 1)) % notes.length])
      const g = c.createGain()
      const at = i * step
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(k % 3 ? 0.12 : 0.04, at + 0.003)
      g.gain.setTargetAtTime(0, at + 0.05, 0.015)
      const p = c.createStereoPanner()
      p.pan.value = ((k * 7) % 5) / 2.5 - 0.8
      o.connect(g).connect(p).connect(echo)
      o.start(at)
      o.stop(at + 0.2)
    })
  }),
  // A laser: an FM zap diving from high to low, bouncing left to right.
  'sci:laser': (rate) => render(1.4, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.35, 1.2, 0.8)
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(3200, 0)
    o.frequency.exponentialRampToValueAtTime(90, 0.42)
    const mod = c.createOscillator()
    mod.frequency.setValueAtTime(1800, 0)
    mod.frequency.exponentialRampToValueAtTime(40, 0.42)
    const md = c.createGain()
    md.gain.value = 900
    mod.connect(md).connect(o.frequency)
    const lp = c.createBiquadFilter()
    lp.frequency.value = 6000
    const g = c.createGain()
    g.gain.setValueAtTime(0.5, 0)
    g.gain.exponentialRampToValueAtTime(0.001, 0.45)
    const p = c.createStereoPanner()
    p.pan.setValueAtTime(-0.6, 0)
    p.pan.linearRampToValueAtTime(0.6, 0.4)
    o.connect(lp).connect(g).connect(p).connect(bus)
    for (const x of [o, mod]) {
      x.start(0)
      x.stop(0.5)
    }
  }),
  // Radio telemetry: a short run of sine beeps, as from a probe far away, with a crackle of static.
  'sci:beeps': (rate) => render(2.6, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1.4, 0.7)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1800
    bp.Q.value = 0.8
    bp.connect(bus)
    const seq: [number, number, number][] = [
      [0, 1760, 0.08],
      [0.12, 1760, 0.08],
      [0.3, 2349, 0.2],
      [0.62, 1568, 0.06],
      [0.72, 1568, 0.06],
      [0.82, 2093, 0.3],
    ]
    for (const [at, f, d] of seq) {
      const o = c.createOscillator()
      o.frequency.value = f
      const g = c.createGain()
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(0.35, at + 0.004)
      g.gain.setValueAtTime(0.35, at + d)
      g.gain.linearRampToValueAtTime(0, at + d + 0.01)
      o.connect(g).connect(bp)
      o.start(at)
      o.stop(at + d + 0.05)
    }
    const n = noise(c, 1.3)
    const ng = c.createGain()
    ng.gain.setValueAtTime(0.06, 0)
    ng.gain.linearRampToValueAtTime(0, 1.3)
    n.connect(ng).connect(bp)
    n.start(0)
  }),
  // A robot singing "ah" into "oh" on D, ring-modulated so it sounds made of metal.
  'sci:robot': (rate) => render(2.6, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.35, 1.6, 0.6)
    const ring = c.createGain()
    ring.gain.value = 0
    const car = c.createOscillator()
    car.frequency.value = 73.4 // D2: the ring stays in tune
    car.connect(ring.gain)
    car.start(0)
    const dry = c.createGain()
    dry.gain.value = 0.35
    const vox = c.createGain()
    vox.connect(ring).connect(bus)
    vox.connect(dry).connect(bus)
    voices(c, [62], 1, 'o', 0.02, 1.7, vox, { attack: 0.03, release: 0.3, glide: 'a', tight: true })
  }),
  // A warp: a resonant filter sweeping up a saw chord and noise, then a short whoosh away.
  'sci:sweep': (rate) => render(4.8, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.5, 2.2, 0.6)
    const lp = c.createBiquadFilter()
    lp.Q.value = 12
    lp.frequency.setValueAtTime(150, 0)
    lp.frequency.exponentialRampToValueAtTime(7000, 3.6)
    lp.frequency.exponentialRampToValueAtTime(300, 4.2)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, 0)
    g.gain.exponentialRampToValueAtTime(0.5, 3.6)
    g.gain.exponentialRampToValueAtTime(0.001, 4.3)
    lp.connect(g).connect(bus)
    for (const m of [38, 50, 57, 62]) {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = midiHz(m)
      o.detune.setValueAtTime(0, 0)
      o.detune.linearRampToValueAtTime(1200, 4)
      o.connect(lp)
      o.start(0)
      o.stop(4.4)
    }
    const n = noise(c, 4.4)
    const ng = c.createGain()
    ng.gain.value = 0.2
    n.connect(ng).connect(lp)
    n.start(0)
  }),
  // A ship landing: a sub boom, a metallic clang of inharmonic partials, and a long dark tail.
  'sci:impact': (rate) => render(5, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.7, 4, 0.3)
    const o = c.createOscillator()
    o.frequency.setValueAtTime(110, 0)
    o.frequency.exponentialRampToValueAtTime(32, 0.6)
    const g = c.createGain()
    g.gain.setValueAtTime(1, 0)
    g.gain.exponentialRampToValueAtTime(0.001, 2)
    o.connect(g).connect(bus)
    o.start(0)
    o.stop(2.1)
    ;[147, 311, 523, 787, 1103, 1597].forEach((f, k) => {
      const p = c.createOscillator()
      p.frequency.value = f
      const pg = c.createGain()
      pg.gain.setValueAtTime(0.12 / (k + 1), 0)
      pg.gain.exponentialRampToValueAtTime(0.0005, 1.2 + k * 0.25)
      const pan = c.createStereoPanner()
      pan.pan.value = (k % 2 ? 1 : -1) * 0.4
      p.connect(pg).connect(pan).connect(bus)
      p.start(0)
      p.stop(3)
    })
    const n = noise(c, 0.4)
    const lp = c.createBiquadFilter()
    lp.frequency.value = 2500
    const ng = c.createGain()
    ng.gain.setValueAtTime(0.5, 0)
    ng.gain.exponentialRampToValueAtTime(0.001, 0.35)
    n.connect(lp).connect(ng).connect(bus)
    n.start(0)
  }),
}

// ---- Jazz, Blues, Alt rock, Pop and Party: keys, organ, horns, bass lines and party effects ----------------

/** Seconds in `bars` 4/4 bars at `bpm`. */
const barsSec = (bars: number, bpm: number) => (bars * 240) / bpm

/**
 * An electric piano note (tine type): an FM pair whose bark fades in a moment, a quiet high tine ping, and a
 * long soft decay, panned a little by pitch like a stereo tremolo-less suitcase.
 */
function ePiano(c: BaseAudioContext, out: AudioNode, m: number, at: number, dur: number, amp = 0.22) {
  const f = midiHz(m)
  const car = c.createOscillator()
  car.frequency.value = f
  const mod = c.createOscillator()
  mod.frequency.value = f
  const idx = c.createGain()
  idx.gain.setValueAtTime(f * 1.6, at)
  idx.gain.exponentialRampToValueAtTime(f * 0.15, at + 0.35)
  mod.connect(idx).connect(car.frequency)
  const tine = c.createOscillator()
  tine.frequency.value = f * 14
  const tg = c.createGain()
  tg.gain.setValueAtTime(amp * 0.12, at)
  tg.gain.exponentialRampToValueAtTime(0.0001, at + 0.08)
  const g = c.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(amp, at + 0.004)
  g.gain.setTargetAtTime(amp * 0.5, at + 0.01, 0.4)
  g.gain.setTargetAtTime(0, at + dur, 0.12)
  const p = c.createStereoPanner()
  p.pan.value = Math.max(-0.6, Math.min(0.6, (m - 62) / 30))
  car.connect(g).connect(p).connect(out)
  tine.connect(tg).connect(p)
  for (const o of [car, mod, tine]) {
    o.start(at)
    o.stop(at + dur + 0.8)
  }
}

/** A tonewheel organ chord: drawbars 88 8000 000 style (sub, fundamental, fifth, octave...) with a rotary speaker. */
function organ(c: BaseAudioContext, out: AudioNode, notes: number[], at: number, dur: number, amp = 0.05, fast = false) {
  const bus = c.createGain()
  bus.gain.setValueAtTime(0, at)
  bus.gain.linearRampToValueAtTime(1, at + 0.01)
  bus.gain.setValueAtTime(1, at + dur)
  bus.gain.linearRampToValueAtTime(0, at + dur + 0.04)
  // The rotary speaker: a wobble in level and a sweep across the stereo field.
  const rot = c.createOscillator()
  rot.frequency.value = fast ? 6.6 : 0.8
  const trem = c.createGain()
  trem.gain.value = 0.18
  const lvl = c.createGain()
  lvl.gain.value = 0.82
  rot.connect(trem).connect(lvl.gain)
  const pan = c.createStereoPanner()
  const pd = c.createGain()
  pd.gain.value = 0.5
  rot.connect(pd).connect(pan.pan)
  rot.start(at)
  rot.stop(at + dur + 0.1)
  const sat = c.createWaveShaper()
  sat.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(((i / 1023) * 2 - 1) * 1.6))
  bus.connect(sat).connect(lvl).connect(pan).connect(out)
  const bars: [number, number][] = [
    [0.5, 1],
    [1, 1],
    [1.5, 0.8],
    [2, 0.5],
    [4, 0.25],
  ]
  for (const m of notes)
    for (const [r, a] of bars) {
      const o = c.createOscillator()
      o.frequency.value = midiHz(m) * r
      const g = c.createGain()
      g.gain.value = amp * a
      o.connect(g).connect(bus)
      o.start(at)
      o.stop(at + dur + 0.1)
    }
}

/** An acoustic-ish piano note: a few slightly stretched partials, each dying faster the higher it is, and a hammer knock. */
function piano(c: BaseAudioContext, out: AudioNode, m: number, at: number, amp = 0.2, len = 3) {
  const f = midiHz(m)
  const p = c.createStereoPanner()
  p.pan.value = Math.max(-0.5, Math.min(0.5, (m - 60) / 36))
  p.connect(out)
  for (let k = 1; k <= 8; k++) {
    const o = c.createOscillator()
    o.frequency.value = f * k * Math.sqrt(1 + 0.0004 * k * k)
    const g = c.createGain()
    const a = (amp / (k * 0.9)) * (k === 1 ? 1 : 0.8)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(a, at + 0.003)
    g.gain.setTargetAtTime(0, at + 0.004, (len / (1 + k * 0.7)) * (f > 600 ? 0.5 : 1) * 0.4)
    o.connect(g).connect(p)
    o.start(at)
    o.stop(at + len + 0.5)
  }
  const n = noise(c, 0.03)
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = Math.min(4000, f * 4)
  const ng = c.createGain()
  ng.gain.value = amp * 0.25
  n.connect(bp).connect(ng).connect(p)
  n.start(at)
}

/** A plucked upright or electric bass note. */
function bassNote(c: BaseAudioContext, out: AudioNode, m: number, at: number, dur: number, amp = 0.5, bright = 900) {
  const o = c.createOscillator()
  o.type = 'triangle'
  o.frequency.value = midiHz(m)
  const s = c.createOscillator()
  s.type = 'sawtooth'
  s.frequency.value = midiHz(m)
  const sg = c.createGain()
  sg.gain.value = 0.25
  const lp = c.createBiquadFilter()
  lp.frequency.setValueAtTime(bright, at)
  lp.frequency.exponentialRampToValueAtTime(bright * 0.35, at + 0.25)
  const g = c.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(amp, at + 0.006)
  g.gain.setTargetAtTime(amp * 0.55, at + 0.01, 0.15)
  g.gain.setTargetAtTime(0, at + dur, 0.03)
  o.connect(lp)
  s.connect(sg).connect(lp)
  lp.connect(g).connect(out)
  for (const x of [o, s]) {
    x.start(at)
    x.stop(at + dur + 0.3)
  }
}

/** A brass section stab: saws per note, scooping up into pitch, with a filter that opens on the attack. */
function brass(c: BaseAudioContext, out: AudioNode, notes: number[], at: number, dur: number, amp = 0.09) {
  const lp = c.createBiquadFilter()
  lp.Q.value = 1.2
  lp.frequency.setValueAtTime(500, at)
  lp.frequency.linearRampToValueAtTime(3800, at + 0.05)
  lp.frequency.setTargetAtTime(1600, at + 0.08, 0.15)
  const g = c.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(1, at + 0.03)
  g.gain.setTargetAtTime(0.6, at + 0.06, 0.1)
  g.gain.setTargetAtTime(0, at + dur, 0.05)
  lp.connect(g).connect(out)
  notes.forEach((m, k) =>
    [-6, 6].forEach((d) => {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(midiHz(m - 0.6), at)
      o.frequency.exponentialRampToValueAtTime(midiHz(m), at + 0.06)
      o.detune.value = d + k
      const og = c.createGain()
      og.gain.value = amp
      o.connect(og).connect(lp)
      o.start(at)
      o.stop(at + dur + 0.4)
    }),
  )
}

/** A wide supersaw chord: seven detuned saws per note. */
function superSaw(c: BaseAudioContext, out: AudioNode, notes: number[], at: number, dur: number, amp: number, cut = 5000) {
  const lp = c.createBiquadFilter()
  lp.frequency.value = cut
  lp.connect(out)
  for (const m of notes)
    for (let v = 0; v < 7; v++) {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = midiHz(m)
      o.detune.value = (v - 3) * 9
      const p = c.createStereoPanner()
      p.pan.value = (v - 3) / 3.5
      const g = c.createGain()
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(amp, at + 0.01)
      g.gain.setValueAtTime(amp, at + dur)
      g.gain.linearRampToValueAtTime(0, at + dur + 0.25)
      o.connect(g).connect(p).connect(lp)
      o.start(at)
      o.stop(at + dur + 0.3)
    }
}

/** A crowd shouting together ("hey!"): many short voices on a rough pitch, with a breathy burst. */
function shout(c: OfflineAudioContext, out: AudioNode, at: number, base = 52) {
  voices(c, [base, base + 3, base + 7, base + 12], 3, 'a', at, 0.32, out, { attack: 0.02, release: 0.12, glide: 'e' })
  const n = noise(c, 0.3)
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 1400
  bp.Q.value = 0.8
  const g = c.createGain()
  g.gain.setValueAtTime(0.25, at)
  g.gain.exponentialRampToValueAtTime(0.001, at + 0.28)
  n.connect(bp).connect(g).connect(out)
  n.start(at)
}

/** A short scratch: a buffer of sound rubbed back and forth by changing its playback rate. */
function scratchSrc(c: BaseAudioContext, at: number, moves: [number, number][]) {
  // A rich tone and a breath, the sort of thing DJs scratch.
  const len = Math.round(c.sampleRate * 1.2)
  const b = c.createBuffer(1, len, c.sampleRate)
  const d = b.getChannelData(0)
  let ph = 0
  for (let i = 0; i < len; i++) {
    const t = i / c.sampleRate
    ph += (180 + 120 * Math.sin(t * 9)) / c.sampleRate
    d[i] = 0.6 * Math.sin(ph * 2 * Math.PI) * Math.sin(ph * 6 * Math.PI) + 0.25 * (Math.random() * 2 - 1) * (0.5 + 0.5 * Math.sin(t * 23))
  }
  const s = c.createBufferSource()
  s.buffer = b
  s.loop = true
  s.playbackRate.setValueAtTime(0.0001, at)
  let t = at
  for (const [dt, rate] of moves) {
    s.playbackRate.linearRampToValueAtTime(Math.max(0.0001, Math.abs(rate)), t + dt)
    t += dt
  }
  s.start(at)
  s.stop(t + 0.05)
  return s
}

const GENRES: Record<string, (rate: number) => Promise<AudioBuffer>> = {
  // ---- Jazz: F major, ii-V-I, 100 BPM ----
  // Fmaj9: F3 A3 C4 E4 G4, a soft roll.
  'jazz:rhodes': (rate) => render(4.5, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 2, 0.4)
    ;[53, 57, 60, 64, 67].forEach((m, k) => ePiano(c, bus, m, k * 0.02, 3))
  }),
  // Gm9 | C13 | Fmaj9 | Fmaj9, comped on 1 and the "and" of 2 (the Charleston), four bars at 100 BPM.
  'jazz:comp': (rate) => renderWrap(barsSec(4, 100), 2, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.28, 2, 0.4)
    const beat = 60 / 100
    const chords = [
      [55, 58, 62, 65, 69],
      [52, 58, 62, 64, 69],
      [53, 57, 60, 64, 67],
      [53, 57, 60, 64, 67],
    ]
    chords.forEach((ch, bar) => {
      const t0 = bar * 4 * beat
      for (const [off, len] of [
        [0, 0.9],
        [1.5, 1.2],
      ])
        ch.forEach((m, k) => ePiano(c, bus, m, t0 + off * beat + k * 0.008, len * beat, 0.16))
    })
  }),
  // A walking bass line under the same four bars: one note a beat, leading into each chord.
  'jazz:walk': (rate) => renderWrap(barsSec(4, 100), 1, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.15, 1.2, 0.3)
    const beat = 60 / 100
    const line = [43, 45, 46, 47, 48, 50, 52, 42, 41, 45, 48, 45, 41, 40, 38, 44]
    line.forEach((m, i) => bassNote(c, bus, m, i * beat, beat * 0.85, 0.5, 700))
  }),
  // Vibraphone up an Fmaj7 chord, with the motor tremolo.
  'jazz:vibes': (rate) => render(5, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.35, 2.4, 0.5)
    const motor = c.createOscillator()
    motor.frequency.value = 5.5
    const depth = c.createGain()
    depth.gain.value = 0.3
    const trem = c.createGain()
    trem.gain.value = 0.7
    motor.connect(depth).connect(trem.gain)
    motor.start(0)
    trem.connect(bus)
    ;[65, 69, 72, 76, 77].forEach((m, k) => {
      const at = k * 0.16
      for (const [r, a, d] of [
        [1, 0.3, 2.6],
        [4, 0.06, 0.4],
        [10, 0.02, 0.1],
      ]) {
        const o = c.createOscillator()
        o.frequency.value = midiHz(m) * r
        const g = c.createGain()
        g.gain.setValueAtTime(0, at)
        g.gain.linearRampToValueAtTime(a, at + 0.002)
        g.gain.exponentialRampToValueAtTime(0.0001, at + d)
        o.connect(g).connect(trem)
        o.start(at)
        o.stop(at + d + 0.05)
      }
    })
  }),
  // A big-band horn stab on C13 (C3 Bb3 E4 A4 D5), short and punchy.
  'jazz:horns': (rate) => render(2.2, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1.6, 0.5)
    brass(c, bus, [48, 58, 64, 69, 74], 0, 0.28)
  }),
  // Scat: "doo-bee-dah" on A4 C5 A4 F4.
  'jazz:scat': (rate) => render(2.4, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.25, 1.4, 0.5)
    const notes: [number, string, string, number, number][] = [
      [69, 'u', 'u', 0, 0.2],
      [72, 'e', 'u', 0.24, 0.18],
      [69, 'a', 'e', 0.45, 0.22],
      [65, 'a', 'a', 0.72, 0.5],
    ]
    for (const [m, v, from, at, d] of notes) voices(c, [m], 1, v, at, d, bus, { attack: 0.02, release: 0.08, glide: from, tight: true })
  }),

  // ---- Blues: E, shuffle at 96 BPM ----
  // A Hammond on E7 (E3 G#3 B3 D4), slow rotor, warm and holding.
  'blues:organ': (rate) => renderLoop(8, 2, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 2, 0.35)
    organ(c, bus, [52, 56, 59, 62], 0, t, 0.045)
  }),
  // Two bars of shuffle bass: E, G#, B, C#, B, G# with the long-short triplet feel.
  'blues:bass': (rate) => renderWrap(barsSec(2, 96), 0.5, rate, (c) => {
    const bus = c.createGain()
    bus.connect(c.destination)
    const beat = 60 / 96
    const line = [40, 40, 44, 44, 47, 47, 49, 49, 47, 47, 44, 44, 40, 40, 44, 44]
    line.forEach((m, i) => {
      const b = Math.floor(i / 2)
      const at = b * beat + (i % 2 ? (beat * 2) / 3 : 0)
      bassNote(c, bus, m, at, i % 2 ? beat / 3 : (beat * 2) / 3 - 0.02, i % 2 ? 0.4 : 0.55, 800)
    })
  }),
  // A harmonica wail: a reed bending up from G to G# then crying on B, with a hand vibrato.
  'blues:harp': (rate) => render(3, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.25, 1.4, 0.5)
    const o = c.createOscillator()
    o.type = 'square'
    o.frequency.setValueAtTime(midiHz(67), 0)
    o.frequency.linearRampToValueAtTime(midiHz(68), 0.35)
    o.frequency.setValueAtTime(midiHz(68), 0.7)
    o.frequency.linearRampToValueAtTime(midiHz(71), 0.8)
    const vib = c.createOscillator()
    vib.frequency.value = 5
    const vd = c.createGain()
    vd.gain.setValueAtTime(0, 0)
    vd.gain.linearRampToValueAtTime(5, 1.4)
    vib.connect(vd).connect(o.frequency)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1300
    bp.Q.value = 0.9
    const lp = c.createBiquadFilter()
    lp.frequency.value = 3500
    const g = c.createGain()
    g.gain.setValueAtTime(0, 0)
    g.gain.linearRampToValueAtTime(0.5, 0.08)
    g.gain.setValueAtTime(0.5, 1.9)
    g.gain.linearRampToValueAtTime(0, 2.3)
    const n = noise(c, 2.3)
    const ng = c.createGain()
    ng.gain.value = 0.04
    n.connect(ng).connect(bp)
    o.connect(bp).connect(lp).connect(g).connect(bus)
    for (const x of [o, vib]) {
      x.start(0)
      x.stop(2.4)
    }
    n.start(0)
  }),
  // A blues piano hit: a G to G# grace slide into E7 (E3 B3 D4 G#4).
  'blues:piano': (rate) => render(3.5, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.25, 1.6, 0.4)
    piano(c, bus, 67, 0, 0.12, 0.2)
    ;[40, 52, 59, 62, 68].forEach((m) => piano(c, bus, m, 0.06, 0.16, 2.8))
  }),
  // The band's stop hit on E9 (horns and a cymbal-like noise splash).
  'blues:stab': (rate) => render(2.6, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.35, 1.8, 0.5)
    brass(c, bus, [52, 56, 62, 66], 0, 0.22, 0.1)
    bassNote(c, bus, 40, 0, 0.3, 0.6)
    const n = noise(c, 1.6)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 5000
    const g = c.createGain()
    g.gain.setValueAtTime(0.18, 0)
    g.gain.exponentialRampToValueAtTime(0.001, 1.5)
    n.connect(hp).connect(g).connect(bus)
    n.start(0)
  }),

  // ---- Alt rock: D minor, 100 BPM ----
  // A DJ scratch: two quick back-and-forth rubs and a longer pull.
  'alt:scratch': (rate) => render(1.2, rate, (c) => {
    const bus = c.createGain()
    bus.connect(c.destination)
    const s = scratchSrc(c, 0, [
      [0.06, 2.2],
      [0.06, 0.1],
      [0.06, 2.4],
      [0.06, 0.1],
      [0.1, 1.6],
      [0.18, 0.2],
    ])
    const g = c.createGain()
    g.gain.value = 0.8
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 120
    s.connect(hp).connect(g).connect(bus)
  }),
  // A backspin: the record pulled backwards fast, slowing to a stop.
  'alt:backspin': (rate) => render(1.6, rate, (c) => {
    const s = scratchSrc(c, 0, [
      [0.05, 4],
      [1.1, 0.05],
    ])
    const lp = c.createBiquadFilter()
    lp.frequency.setValueAtTime(8000, 0)
    lp.frequency.exponentialRampToValueAtTime(300, 1.15)
    const g = c.createGain()
    g.gain.setValueAtTime(0.8, 0)
    g.gain.linearRampToValueAtTime(0, 1.2)
    s.connect(lp).connect(g).connect(c.destination)
  }),
  // A moody piano figure, one note a beat: Dm, Bb, F, C, four bars at 100 BPM.
  'alt:piano': (rate) => renderWrap(barsSec(4, 100), 3, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.45, 3, 0.35)
    const beat = 60 / 100
    const bars = [
      [62, 65, 69, 65],
      [58, 62, 65, 62],
      [57, 60, 65, 60],
      [55, 60, 64, 60],
    ]
    const roots = [38, 34, 41, 36]
    bars.forEach((ns, b) => {
      piano(c, bus, roots[b], b * 4 * beat, 0.14, 3)
      ns.forEach((m, k) => piano(c, bus, m + 12, (b * 4 + k) * beat, k ? 0.09 : 0.12, 2))
    })
  }),
  // A gang shout: "hey!".
  'alt:shout': (rate) => render(1.6, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1, 0.6)
    shout(c, bus, 0, 50)
  }),
  // Guitar-amp feedback: a high note swelling and breaking up, as when you turn to the amp.
  'alt:feedback': (rate) => render(4.5, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1.8, 0.4)
    const o = c.createOscillator()
    o.frequency.value = midiHz(86)
    const vib = c.createOscillator()
    vib.frequency.value = 5.5
    const vd = c.createGain()
    vd.gain.setValueAtTime(0, 0)
    vd.gain.linearRampToValueAtTime(12, 3)
    vib.connect(vd).connect(o.frequency)
    const pre = c.createGain()
    pre.gain.setValueAtTime(0.05, 0)
    pre.gain.exponentialRampToValueAtTime(4, 3)
    const sh = c.createWaveShaper()
    sh.curve = Float32Array.from({ length: 2048 }, (_, i) => Math.tanh(((i / 2047) * 2 - 1) * 3))
    const lp = c.createBiquadFilter()
    lp.frequency.value = 5000
    const g = c.createGain()
    g.gain.setValueAtTime(0.4, 0)
    g.gain.setValueAtTime(0.4, 3.6)
    g.gain.linearRampToValueAtTime(0, 4)
    o.connect(pre).connect(sh).connect(lp).connect(g).connect(bus)
    for (const x of [o, vib]) {
      x.start(0)
      x.stop(4.1)
    }
  }),
  // A glitch: a tiny slice of a chord repeated faster and faster, then cut.
  'alt:glitch': (rate) => render(1.6, rate, (c) => {
    const bus = c.createGain()
    bus.connect(c.destination)
    let t = 0
    let gap = 0.12
    for (let k = 0; k < 18 && t < 1.3; k++) {
      superSaw(c, bus, [50, 57, 62], t, gap * 0.45, 0.035, 2500 + k * 300)
      t += gap
      gap = Math.max(0.025, gap * 0.85)
    }
  }),

  // ---- Pop: C major, 110 BPM ----
  // A bright supersaw stab on C major (C4 E4 G4 C5).
  'pop:stab': (rate) => render(1.6, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1.4, 0.6)
    superSaw(c, bus, [60, 64, 67, 72], 0, 0.18, 0.03, 7000)
    bassNote(c, bus, 36, 0, 0.25, 0.4, 600)
  }),
  // Eighth-note plucks: C, G, Am, F, one chord a bar, four bars at 110 BPM.
  'pop:pluck': (rate) => renderWrap(barsSec(4, 110), 2, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1.6, 0.6)
    const echo = pingPong(c, bus, (60 / 110) * 0.75, 0.3, 0.35)
    const step = 60 / 110 / 2
    const chords = [
      [60, 64, 67, 72],
      [59, 62, 67, 71],
      [57, 60, 64, 69],
      [57, 60, 65, 69],
    ]
    const order = [0, 2, 1, 3, 2, 1, 3, 2]
    chords.forEach((ch, b) => order.forEach((k, i) => synthNote(c, echo, ch[k] + 12, (b * 8 + i) * step, step * 0.5, { amp: i % 2 ? 0.16 : 0.22, cut: 900, env: 5000, q: 3, type: 'square' })))
  }),
  // A sung chop: "oh-oh, ah-ah" in C major, one bar at 110 BPM.
  'pop:chop': (rate) => render(2.8, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1.4, 0.6)
    const step = 60 / 110 / 2
    const hits: [number, number, string][] = [
      [0, 76, 'o'],
      [1, 76, 'o'],
      [3, 79, 'a'],
      [4, 76, 'a'],
      [6, 72, 'o'],
    ]
    for (const [i, m, v] of hits) voices(c, [m], 2, v, i * step, step * 0.85, bus, { attack: 0.01, release: 0.05, tight: true })
  }),
  // A finger snap.
  'pop:snap': (rate) => render(0.8, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.25, 0.7, 0.7)
    const n = noise(c, 0.12)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 2400
    bp.Q.value = 1.6
    const g = c.createGain()
    g.gain.setValueAtTime(1, 0)
    g.gain.exponentialRampToValueAtTime(0.001, 0.09)
    n.connect(bp).connect(g).connect(bus)
    n.start(0)
    const o = c.createOscillator()
    o.frequency.setValueAtTime(1800, 0)
    o.frequency.exponentialRampToValueAtTime(900, 0.02)
    const og = c.createGain()
    og.gain.setValueAtTime(0.4, 0)
    og.gain.exponentialRampToValueAtTime(0.001, 0.03)
    o.connect(og).connect(bus)
    o.start(0)
    o.stop(0.05)
  }),
  // Glitter: a quick run up C major in bell-like synth tones, chorused.
  'pop:sparkle': (rate) => render(3, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.5, 2.2, 0.8)
    const echo = pingPong(c, bus, 0.2, 0.35, 0.4)
    ;[84, 88, 91, 96, 100, 103].forEach((m, k) => {
      const at = k * 0.06
      for (const d of [-7, 7]) {
        const o = c.createOscillator()
        o.type = 'triangle'
        o.frequency.value = midiHz(m)
        o.detune.value = d
        const g = c.createGain()
        g.gain.setValueAtTime(0, at)
        g.gain.linearRampToValueAtTime(0.1, at + 0.003)
        g.gain.exponentialRampToValueAtTime(0.0005, at + 0.7)
        o.connect(g).connect(echo)
        o.start(at)
        o.stop(at + 0.75)
      }
    })
  }),
  // A bright pad on Cadd9 (C3 G3 D4 E4 G4).
  'pop:pad': (rate) => renderLoop(8, 2, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.5, 3, 0.6)
    const lp = c.createBiquadFilter()
    lp.frequency.value = 2600
    const lfo = c.createOscillator()
    lfo.frequency.value = 1 / 4
    const d = c.createGain()
    d.gain.value = 900
    lfo.connect(d).connect(lp.frequency)
    lfo.start(0)
    lp.connect(bus)
    const g = c.createGain()
    g.gain.setValueAtTime(0, 0)
    g.gain.linearRampToValueAtTime(1, 0.8)
    g.connect(lp)
    superSaw(c, g, [48, 55, 62, 64, 67], 0, t, 0.012, 9000)
  }),

  // ---- Party: A minor house, 124 BPM ----
  // A house piano/organ stab on Am7 (A3 C4 E4 G4).
  'party:stab': (rate) => render(1.8, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1.2, 0.6)
    ;[57, 60, 64, 67, 69].forEach((m) => piano(c, bus, m, 0, 0.16, 0.8))
    organ(c, bus, [57, 60, 64, 67], 0, 0.18, 0.03, true)
  }),
  // Off-beat house bass: A for a bar, then F and G, two bars at 124 BPM.
  'party:bass': (rate) => renderWrap(barsSec(2, 124), 0.5, rate, (c) => {
    const bus = c.createGain()
    bus.connect(c.destination)
    const beat = 60 / 124
    const notes = [45, 45, 45, 45, 41, 41, 43, 43]
    notes.forEach((m, i) => synthNote(c, bus, m - 12, i * beat + beat / 2, beat * 0.4, { amp: 0.45, cut: 200, env: 1600, q: 5 }))
  }),
  // A dub siren: rising and falling wails.
  'party:siren': (rate) => render(3.6, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1.5, 0.6)
    const echo = pingPong(c, bus, 0.36, 0.45, 0.5)
    const o = c.createOscillator()
    o.type = 'square'
    const lfo = c.createOscillator()
    lfo.type = 'sawtooth'
    lfo.frequency.value = 3
    const d = c.createGain()
    d.gain.value = 300
    lfo.connect(d).connect(o.frequency)
    o.frequency.value = 700
    const lp = c.createBiquadFilter()
    lp.frequency.value = 2400
    const g = c.createGain()
    g.gain.setValueAtTime(0.2, 0)
    g.gain.setValueAtTime(0.2, 1.5)
    g.gain.linearRampToValueAtTime(0, 1.6)
    o.connect(lp).connect(g).connect(echo)
    for (const x of [o, lfo]) {
      x.start(0)
      x.stop(1.7)
    }
  }),
  // A party whistle: two short tweets and a long one.
  'party:whistle': (rate) => render(1.8, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.2, 1, 0.7)
    for (const [at, d] of [
      [0, 0.12],
      [0.2, 0.12],
      [0.4, 0.6],
    ]) {
      const o = c.createOscillator()
      o.frequency.value = 2900
      const trill = c.createOscillator()
      trill.frequency.value = 38
      const td = c.createGain()
      td.gain.value = 160
      trill.connect(td).connect(o.frequency)
      const g = c.createGain()
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(0.35, at + 0.01)
      g.gain.setValueAtTime(0.35, at + d)
      g.gain.linearRampToValueAtTime(0, at + d + 0.02)
      o.connect(g).connect(bus)
      for (const x of [o, trill]) {
        x.start(at)
        x.stop(at + d + 0.05)
      }
    }
  }),
  // A crowd cheering: many voices and a wash of applause swelling and fading.
  'party:cheer': (rate) => render(4.5, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.4, 2, 0.5)
    // Applause: thousands of tiny bandpassed clicks, done as noise shaped by a fast random gate.
    const n = noise(c, 4)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1800
    bp.Q.value = 0.6
    const g = c.createGain()
    g.gain.setValueAtTime(0, 0)
    g.gain.linearRampToValueAtTime(0.5, 0.4)
    g.gain.setValueAtTime(0.5, 2.4)
    g.gain.linearRampToValueAtTime(0, 4)
    n.connect(bp).connect(g).connect(bus)
    n.start(0)
    // "Woo!" voices sliding up, scattered.
    for (let k = 0; k < 7; k++) {
      const at = 0.1 + Math.random() * 1.2
      const m = 62 + Math.floor(Math.random() * 14)
      const vg = c.createGain()
      vg.gain.value = 0.7
      vg.connect(bus)
      voices(c, [m], 1, k % 2 ? 'u' : 'o', at, 0.6 + Math.random() * 0.5, vg, { attack: 0.05, release: 0.3, glide: 'u' })
    }
  }),
  // The crowd shouting "hey!", higher and brighter than the rock one.
  'party:hey': (rate) => render(1.4, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.25, 0.9, 0.7)
    shout(c, bus, 0, 57)
  }),
}

const MAKERS: Record<string, (rate: number, ctx: BaseAudioContext) => Promise<AudioBuffer | null>> = {
  ...XMAS,
  ...SCIFI,
  ...Object.fromEntries(Object.entries(GENRES).map(([id, make]) => [id, (rate: number) => make(rate).then((b) => tame(b))])),
  // A minor: A3 C4 E4, three voices each, a long hall.
  'vox:choir': (rate) => renderLoop(8, 2, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.5, 2.8)
    voices(c, [57, 60, 64], 3, 'a', 0, t + 0.5, bus, { attack: 0.5, release: 0.01 })
  }),
  'vox:ooh': (rate) => renderLoop(8, 2, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.5, 2.8)
    voices(c, [64, 69], 3, 'u', 0, t + 0.5, bus, { attack: 0.4, release: 0.01 })
  }),
  'vox:stab': (rate) => render(1.6, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.35, 1.4, 0.7)
    voices(c, [64, 69, 72], 2, 'a', 0, 0.45, bus, { attack: 0.02, release: 0.18, glide: 'e' })
  }),
  // A single female voice: E5 on "aah", a long hall.
  'vox:solo': (rate) => renderLoop(8, 2, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.55, 3, 0.5)
    voices(c, [76], 1, 'a', 0, t + 0.5, bus, { attack: 0.6, release: 0.01 })
  }),
  // High and airy: A5 and E6 on "ee", very wet.
  'vox:angel': (rate) => renderLoop(10, 2.5, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 1, 4.5, 0.7)
    voices(c, [81, 88], 2, 'e', 0, t + 0.5, bus, { attack: 1, release: 0.01 })
  }),
  // Low men's voices on "oh": A2 and E3, in a cathedral-sized room.
  'vox:monk': (rate) => renderLoop(10, 2.5, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.7, 4.5, 0.3)
    voices(c, [45, 52, 57], 3, 'o', 0, t + 0.5, bus, { attack: 0.8, release: 0.01 })
  }),
  // C major: C4 E4 G4 C5 on "ooh".
  'vox:oohmaj': (rate) => renderLoop(8, 2, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.5, 2.8)
    voices(c, [60, 64, 67, 72], 2, 'u', 0, t + 0.5, bus, { attack: 0.5, release: 0.01 })
  }),
  // Breath with no pitch: noise through slowly moving vowel formants.
  'vox:breath': (rate) => renderLoop(8, 2, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.6, 3, 0.6)
    const n = noise(c, t + 0.1)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 300
    n.connect(hp)
    VOWELS.a.forEach(([f, bw, db], k) => {
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.Q.value = (f / bw) * 0.6
      bp.frequency.value = f
      const lfo = c.createOscillator()
      lfo.frequency.value = 0.11 + k * 0.05
      const d = c.createGain()
      d.gain.value = f * 0.25
      lfo.connect(d).connect(bp.frequency)
      lfo.start(0)
      const g = c.createGain()
      g.gain.value = Math.pow(10, db / 20) * 0.6
      hp.connect(bp).connect(g).connect(bus)
    })
    n.start(0)
  }),
  // A short sung line on "ooh": E5 D5 C5 A4, each note gliding into the next.
  'vox:phrase': (rate) => render(4.6, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.5, 2.6, 0.5)
    ;[76, 74, 72, 69].forEach((m, k) => voices(c, [m], 1, 'u', k * 0.55, k === 3 ? 1.6 : 0.62, bus, { attack: 0.06, release: k === 3 ? 0.7 : 0.08, glide: k ? 'o' : undefined }))
  }),
  // The A minor choir from silence to full over three seconds, then cut: a lift into the next section.
  'vox:swell': (rate) => render(4.2, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.5, 2, 0.5)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, 0)
    g.gain.exponentialRampToValueAtTime(1, 3)
    g.gain.setValueAtTime(1, 3.05)
    g.gain.linearRampToValueAtTime(0, 3.25)
    g.connect(bus)
    voices(c, [57, 60, 64, 69], 2, 'a', 0, 3.3, g, { attack: 0.2, release: 0.05 })
  }),
  // One bar at 120 BPM: short "ah" chops on A, C and E in a sixteenth-note rhythm.
  'vox:chop': (rate) => render(2.4, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.25, 1.2, 0.6)
    const step = 0.125
    const hits: [number, number][] = [
      [0, 69],
      [2, 69],
      [3, 72],
      [6, 76],
      [8, 69],
      [10, 72],
      [11, 72],
      [14, 76],
    ]
    for (const [i, m] of hits) voices(c, [m], 1, 'a', i * step, 0.11, bus, { attack: 0.005, release: 0.04, tight: true })
  }),
  'vox:hum': (rate) => renderLoop(8, 2, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.35, 2.5, 0.3)
    voices(c, [45, 52], 3, 'u', 0, t + 0.5, bus, { attack: 0.6, release: 0.01 })
  }),
  // Am9 (A C E G B) on detuned saws through a slowly breathing low-pass, in a long hall.
  'amb:pad': (rate) => renderLoop(12, 3, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.6, 4, 0.35)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 0.7
    lp.frequency.value = 1100
    const lfo = c.createOscillator()
    lfo.frequency.value = 1 / 6
    const depth = c.createGain()
    depth.gain.value = 450
    lfo.connect(depth).connect(lp.frequency)
    lfo.start(0)
    lp.connect(bus)
    for (const m of [45, 57, 60, 64, 67, 71])
      for (const det of [-9, 0, 8]) {
        const o = c.createOscillator()
        o.type = 'sawtooth'
        o.frequency.value = midiHz(m)
        o.detune.value = det + (Math.random() - 0.5) * 3
        const g = c.createGain()
        g.gain.setValueAtTime(0, 0)
        g.gain.linearRampToValueAtTime(m < 50 ? 0.09 : 0.05, 1.5)
        o.connect(g).connect(lp)
        o.start(0)
        o.stop(t + 0.1)
      }
  }),
  // High, glassy: A and E an octave and two up, sine partials with slow tremolo, very wet.
  'amb:shimmer': (rate) => renderLoop(12, 3, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 1.2, 5, 0.6)
    ;[81, 88, 93, 96, 100].forEach((m, k) => {
      const o = c.createOscillator()
      o.frequency.value = midiHz(m)
      o.detune.value = (Math.random() - 0.5) * 8
      const g = c.createGain()
      g.gain.value = 0.05
      const trem = c.createOscillator()
      trem.frequency.value = 0.15 + k * 0.07
      const td = c.createGain()
      td.gain.value = 0.045
      trem.connect(td).connect(g.gain)
      o.connect(g).connect(bus)
      o.start(0)
      trem.start(0)
      o.stop(t + 0.1)
      trem.stop(t + 0.1)
    })
  }),
  // A low A with its fifth, slowly beating, under a dark filter.
  'amb:drone': (rate) => renderLoop(12, 3, rate, (c, t) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.4, 3.5, 0.2)
    const lp = c.createBiquadFilter()
    lp.frequency.value = 420
    lp.connect(bus)
    for (const [m, det, type] of [
      [33, 0, 'sawtooth'],
      [33, 6, 'sawtooth'],
      [40, -4, 'triangle'],
      [45, 3, 'triangle'],
    ] as [number, number, OscillatorType][]) {
      const o = c.createOscillator()
      o.type = type
      o.frequency.value = midiHz(m)
      o.detune.value = det
      const g = c.createGain()
      g.gain.setValueAtTime(0, 0)
      g.gain.linearRampToValueAtTime(0.25, 2)
      o.connect(g).connect(lp)
      o.start(0)
      o.stop(t + 0.1)
    }
  }),
  // Soft rain: pink-ish noise with sparse droplets, filtered and wide.
  'amb:texture': (rate) => renderLoop(10, 2, rate, (c, t) => {
    const n = noise(c, t + 0.1)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 400
    const lp = c.createBiquadFilter()
    lp.frequency.value = 5000
    const g = c.createGain()
    g.gain.value = 0.18
    n.connect(hp).connect(lp).connect(g).connect(c.destination)
    n.start(0)
    // Droplets: tiny filtered clicks scattered across both sides.
    const drops = c.createBuffer(2, Math.ceil(t * c.sampleRate), c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = drops.getChannelData(ch)
      for (let k = 0; k < t * 14; k++) {
        const at = Math.floor(Math.random() * (d.length - 400))
        const amp = 0.2 + Math.random() * 0.5
        for (let i = 0; i < 300; i++) d[at + i] += amp * (Math.random() * 2 - 1) * Math.exp(-i / 40)
      }
    }
    const ds = c.createBufferSource()
    ds.buffer = drops
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 3000
    bp.Q.value = 0.8
    const dg = c.createGain()
    dg.gain.value = 0.5
    ds.connect(bp).connect(dg).connect(c.destination)
    ds.start(0)
  }),
  // An FM bell on A5 with a long, airy tail.
  'amb:bell': (rate) => render(6, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.8, 4.5, 0.6)
    for (const [m, amp] of [
      [81, 0.5],
      [88, 0.25],
    ]) {
      const car = c.createOscillator()
      car.frequency.value = midiHz(m)
      const mod = c.createOscillator()
      mod.frequency.value = midiHz(m) * 3.5
      const mg = c.createGain()
      mg.gain.setValueAtTime(midiHz(m) * 2.5, 0)
      mg.gain.exponentialRampToValueAtTime(1, 2.5)
      mod.connect(mg).connect(car.frequency)
      const g = c.createGain()
      g.gain.setValueAtTime(0, 0)
      g.gain.linearRampToValueAtTime(amp, 0.004)
      g.gain.exponentialRampToValueAtTime(0.0005, 3.5)
      car.connect(g).connect(bus)
      car.start(0)
      mod.start(0)
      car.stop(3.6)
      mod.stop(3.6)
    }
  }),
  // The warm pad, faded in from nothing over two seconds and away: a swell into a new section.
  'amb:swell': async (rate, ctx) => {
    const padBuf = await soundBuffer(ctx, 'amb:pad')
    if (!padBuf) return null
    return render(4.5, rate, (c) => {
      const s = c.createBufferSource()
      s.buffer = padBuf
      const g = c.createGain()
      g.gain.setValueAtTime(0.0001, 0)
      g.gain.exponentialRampToValueAtTime(1, 2.2)
      g.gain.linearRampToValueAtTime(0, 4.4)
      const lp = c.createBiquadFilter()
      lp.frequency.setValueAtTime(300, 0)
      lp.frequency.exponentialRampToValueAtTime(6000, 2.2)
      s.connect(lp).connect(g).connect(c.destination)
      s.start(0)
    })
  },
  'fx:riser': (rate) => render(4.6, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.4, 1.6, 0.7)
    const n = noise(c, 4.2)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 3
    bp.frequency.setValueAtTime(250, 0)
    bp.frequency.exponentialRampToValueAtTime(9000, 4)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, 0)
    g.gain.exponentialRampToValueAtTime(1, 4)
    g.gain.linearRampToValueAtTime(0, 4.1)
    n.connect(bp).connect(g).connect(bus)
    n.start(0)
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(110, 0)
    o.frequency.exponentialRampToValueAtTime(880, 4)
    const lp = c.createBiquadFilter()
    lp.frequency.value = 2500
    const og = c.createGain()
    og.gain.setValueAtTime(0.0001, 0)
    og.gain.exponentialRampToValueAtTime(0.25, 4)
    og.gain.linearRampToValueAtTime(0, 4.1)
    o.connect(lp).connect(og).connect(bus)
    o.start(0)
    o.stop(4.2)
  }),
  'fx:down': (rate) => render(3.2, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.4, 1.8, 0.5)
    const n = noise(c, 2.6)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 2.5
    bp.frequency.setValueAtTime(9000, 0)
    bp.frequency.exponentialRampToValueAtTime(180, 2.4)
    const g = c.createGain()
    g.gain.setValueAtTime(1, 0)
    g.gain.exponentialRampToValueAtTime(0.001, 2.5)
    n.connect(bp).connect(g).connect(bus)
    n.start(0)
  }),
  'fx:impact': async (rate, ctx) => {
    const crash = await drum(ctx, 'crash')
    return render(4, rate, (c) => {
      const bus = c.createGain()
      withVerb(c, bus, 0.6, 3.2, 0.4)
      const o = c.createOscillator()
      o.frequency.setValueAtTime(130, 0)
      o.frequency.exponentialRampToValueAtTime(38, 0.4)
      const g = c.createGain()
      g.gain.setValueAtTime(1, 0)
      g.gain.exponentialRampToValueAtTime(0.001, 1.6)
      const sh = c.createWaveShaper()
      sh.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(((i / 1023) * 2 - 1) * 2.5))
      o.connect(sh).connect(g).connect(bus)
      o.start(0)
      o.stop(1.7)
      const n = noise(c, 0.3)
      const lp = c.createBiquadFilter()
      lp.frequency.value = 1800
      const ng = c.createGain()
      ng.gain.setValueAtTime(0.5, 0)
      ng.gain.exponentialRampToValueAtTime(0.001, 0.25)
      n.connect(lp).connect(ng).connect(bus)
      n.start(0)
      if (crash) {
        const s = c.createBufferSource()
        s.buffer = crash
        const cg = c.createGain()
        cg.gain.value = 0.5
        s.connect(cg).connect(bus)
        s.start(0)
      }
    })
  },
  'fx:revcrash': async (_rate, ctx) => {
    const crash = await drum(ctx, 'crash')
    return crash ? normalise(reverse(crash, ctx)) : null
  },
  'fx:subdrop': (rate) => render(2.2, rate, (c) => {
    const o = c.createOscillator()
    o.frequency.setValueAtTime(90, 0)
    o.frequency.exponentialRampToValueAtTime(28, 1.8)
    const g = c.createGain()
    g.gain.setValueAtTime(0, 0)
    g.gain.linearRampToValueAtTime(1, 0.01)
    g.gain.exponentialRampToValueAtTime(0.001, 2.1)
    const sh = c.createWaveShaper()
    sh.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(((i / 1023) * 2 - 1) * 1.8))
    o.connect(sh).connect(g).connect(c.destination)
    o.start(0)
    o.stop(2.15)
  }),
  'fx:horn': (rate) => render(2.4, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 1.5, 0.6)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1100
    bp.Q.value = 0.8
    bp.connect(bus)
    // bap, bap, baaap
    for (const [t, d] of [
      [0, 0.16],
      [0.22, 0.16],
      [0.44, 0.9],
    ])
      for (const det of [-14, -4, 6, 15]) {
        const o = c.createOscillator()
        o.type = 'sawtooth'
        o.frequency.setValueAtTime(455, t)
        o.frequency.linearRampToValueAtTime(470, t + 0.05)
        o.detune.value = det
        const g = c.createGain()
        g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(0.25, t + 0.015)
        g.gain.setValueAtTime(0.25, t + d - 0.04)
        g.gain.linearRampToValueAtTime(0, t + d)
        o.connect(g).connect(bp)
        o.start(t)
        o.stop(t + d + 0.02)
      }
  }),
  'fx:laser': (rate) => render(1.2, rate, (c) => {
    const bus = c.createGain()
    withVerb(c, bus, 0.3, 0.9, 0.8)
    const o = c.createOscillator()
    o.type = 'square'
    o.frequency.setValueAtTime(2400, 0)
    o.frequency.exponentialRampToValueAtTime(160, 0.32)
    const lp = c.createBiquadFilter()
    lp.frequency.value = 5000
    const g = c.createGain()
    g.gain.setValueAtTime(0.5, 0)
    g.gain.exponentialRampToValueAtTime(0.001, 0.35)
    o.connect(lp).connect(g).connect(bus)
    o.start(0)
    o.stop(0.4)
  }),
  // A chord whose pitch and speed sag to a stop, like a tape machine switched off.
  'fx:vinyl': (rate) => render(1.6, rate, (c) => {
    const bus = c.createGain()
    const lp = c.createBiquadFilter()
    lp.frequency.setValueAtTime(5000, 0)
    lp.frequency.exponentialRampToValueAtTime(300, 1.1)
    bus.connect(lp).connect(c.destination)
    for (const m of [45, 57, 60, 64]) {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(midiHz(m), 0)
      o.frequency.exponentialRampToValueAtTime(midiHz(m) / 8, 1.2)
      const g = c.createGain()
      g.gain.setValueAtTime(0.2, 0)
      g.gain.linearRampToValueAtTime(0, 1.25)
      o.connect(g).connect(bus)
      o.start(0)
      o.stop(1.3)
    }
  }),
}

const cache = new Map<string, Promise<AudioBuffer | null>>()

/** The sound's buffer at this context's rate (made or loaded on first use); null if it can't be had. */
export function soundBuffer(ctx: BaseAudioContext, id: string): Promise<AudioBuffer | null> {
  if (id.startsWith('drum:')) return drum(ctx, id.slice(5) as DrumPiece)
  if (id.startsWith('cc0:')) return packBuffer(ctx, id)
  if (id.startsWith('beat:')) return import('./beats').then((m) => m.padBeat(ctx, id))
  const key = `${ctx.sampleRate}:${id}`
  let p = cache.get(key)
  if (!p) {
    const make = MAKERS[id]
    p = make ? make(ctx.sampleRate, ctx).catch(() => null) : Promise.resolve(null)
    cache.set(key, p)
  }
  return p
}
