// Built-in pad sounds: drum hits from the band's recorded samples, and vocal and effect sounds made in code
// (rendered once at the context's rate in an OfflineAudioContext, 32-bit float, peak at −1 dBFS). Nothing to
// download, nothing licensed. The vocals are synthesised (formant voices), so they are "oohs" and "aahs", not
// words; real vocals come from a recorded or loaded sound.
import { loadManifest } from '../audio/sampler/bank'
import type { DrumPiece } from '../audio/sampler/types'
import { PACK, packBuffer } from './vocalPack'
import { BEATS } from './beatPatterns'

export type SoundGroup = 'Ambient' | 'Christmas' | 'Vocals' | 'FX' | 'Drums' | 'Vocal pack'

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
export const QUICK_SEARCHES = ['choir', 'ooh', 'aah', 'hum', 'breath', 'whisper', 'chop', 'riser', 'ho ho ho', 'calm', 'dreamy', 'dark', 'heavenly', 'festive', 'female', 'male', 'loop']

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
  return normalise(await ctx.startRendering())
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

const MAKERS: Record<string, (rate: number, ctx: BaseAudioContext) => Promise<AudioBuffer | null>> = {
  ...XMAS,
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
