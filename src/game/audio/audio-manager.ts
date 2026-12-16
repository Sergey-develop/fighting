import { CALLS, MUSIC_IDS, SOUND_IDS, type Call, type MusicId, type SoundId } from './sounds'

/**
 * Sound files are optional. Drop files named after a SoundId into /audio
 * (e.g. audio/hit-light.mp3) or music as audio/music-fight.ogg and they are
 * picked up at build time. Missing sounds fall back to tiny procedural
 * WebAudio blips (can be disabled in settings) — no placeholder files exist.
 */
const files = import.meta.glob<string>(['/audio/*.{mp3,ogg,wav,m4a,webm}', '/audio/gef/*.mp3'], {
  eager: true,
  query: '?url',
  import: 'default',
})

const clips = new Map(Object.entries(files).map(([path, url]) => [
  decodeURIComponent(path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.'))), url,
]))
function findFile(name: string): string | null { return clips.get(name) ?? null }

// Each short take already contains its own quieter layer of the original effect.
// Include one effects-only turn in the rotation to space out repeated lines.
function specialTakes(id: string): string[] {
  return [findFile(id + '-line'), findFile(id + '-meme'), findFile(id + '-meme-2'), findFile(id + '-special')]
    .filter((url): url is string => url !== null)
}

const moves = {
  'whiff-light': 'light', 'whiff-kick': 'kick', 'whiff-heavy': 'heavy', 'special-charge': 'special',
} as const

export function fighterClip(id: string, sound: SoundId): string | null {
  if (!(sound in moves)) return null
  const action = moves[sound as keyof typeof moves]
  return findFile(id + '-' + action) ?? (action === 'kick' ? findFile(id + '-light') : null)
}

/** Extra accepted file names per sound effect (checked after the id itself). */
const SOUND_FILE_ALIASES: Partial<Record<SoundId, readonly string[]>> = {
  // confirming a choice in any menu (pick, ready, location, menu items)
  'ui-confirm': ['click'],
  // going back / cancelling uses the same click
  'ui-back': ['click'],
  // hovering with the mouse / moving the menu cursor
  'ui-move': ['hover'],
  // heavy attacks (ground and air) of every fighter
  'whiff-heavy': ['hadouken'],
  // any blow that lands (blocked hits keep their own sound)
  'hit-light': ['punch'],
  'hit-kick': ['hit-light', 'punch'],
  'hit-heavy': ['punch'],
  'hit-special': ['punch'],
}

const SOUND_URLS: Partial<Record<SoundId, string>> = {}
for (const id of SOUND_IDS) {
  for (const name of [id, ...(SOUND_FILE_ALIASES[id] ?? [])]) {
    const url = findFile(name)
    if (url) {
      SOUND_URLS[id] = url
      break
    }
  }
}
/** Accepted file names (without extension) per track, first match wins. */
const MUSIC_FILE_NAMES: Readonly<Record<MusicId, readonly string[]>> = {
  menu: ['music-menu', 'главное меню'],
  select: ['music-select', 'music-menu', 'главное меню'],
  arcade: ['music-arcade', 'music-fight', 'бой'],
  vs: ['music-vs', 'выбор персонажей'],
  fight: ['music-fight', 'бой'],
}

const MUSIC_URLS: Partial<Record<MusicId, string>> = {}
for (const id of MUSIC_IDS) {
  for (const name of MUSIC_FILE_NAMES[id]) {
    const url = findFile(name)
    if (url) {
      MUSIC_URLS[id] = url
      break
    }
  }
}

interface MusicTrack {
  id: MusicId
  source: AudioBufferSourceNode
  gain: GainNode
}

export interface AudioVolumes {
  master: number
  music: number
  sfx: number
  synthFallback: boolean
}

interface Blip {
  type: OscillatorType | 'noise'
  freq: number
  endFreq: number
  duration: number
  gain: number
}

const BLIPS: Readonly<Record<SoundId, Blip>> = {
  'ui-move': { type: 'square', freq: 660, endFreq: 660, duration: 0.04, gain: 0.12 },
  'ui-confirm': { type: 'square', freq: 520, endFreq: 1040, duration: 0.1, gain: 0.14 },
  'ui-back': { type: 'square', freq: 520, endFreq: 260, duration: 0.1, gain: 0.12 },
  jump: { type: 'triangle', freq: 220, endFreq: 520, duration: 0.12, gain: 0.2 },
  land: { type: 'noise', freq: 300, endFreq: 100, duration: 0.06, gain: 0.15 },
  'whiff-light': { type: 'noise', freq: 2200, endFreq: 1200, duration: 0.06, gain: 0.12 },
  'whiff-kick': { type: 'noise', freq: 1600, endFreq: 700, duration: 0.09, gain: 0.14 },
  'whiff-heavy': { type: 'noise', freq: 900, endFreq: 300, duration: 0.16, gain: 0.18 },
  'special-charge': { type: 'sawtooth', freq: 180, endFreq: 900, duration: 0.35, gain: 0.12 },
  'hit-light': { type: 'noise', freq: 1400, endFreq: 400, duration: 0.08, gain: 0.35 },
  'hit-kick': { type: 'noise', freq: 1100, endFreq: 210, duration: 0.13, gain: 0.4 },
  'hit-heavy': { type: 'noise', freq: 700, endFreq: 120, duration: 0.18, gain: 0.45 },
  'hit-special': { type: 'noise', freq: 1200, endFreq: 80, duration: 0.35, gain: 0.5 },
  block: { type: 'square', freq: 1300, endFreq: 900, duration: 0.06, gain: 0.15 },
  'guard-break': { type: 'sawtooth', freq: 400, endFreq: 90, duration: 0.25, gain: 0.25 },
  ko: { type: 'sawtooth', freq: 300, endFreq: 40, duration: 0.8, gain: 0.3 },
  round: { type: 'square', freq: 440, endFreq: 440, duration: 0.15, gain: 0.15 },
  fight: { type: 'square', freq: 440, endFreq: 880, duration: 0.25, gain: 0.18 },
}

export class AudioManager {
  private ctx: AudioContext | null = null
  private sfxGain: GainNode | null = null
  private noise: AudioBuffer | null = null
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>()
  private voice: { source: AudioBufferSourceNode; gain: GainNode; rank: number; url: string } | null = null
  private voiceSerial = 0
  private readonly specialCursor = new Map<string, number>()
  private duck: GainNode | null = null
  private musicBus: GainNode | null = null
  private current: MusicTrack | null = null
  /** what should be playing; survives until the AudioContext is unlocked */
  private wanted: { id: MusicId; loop: boolean } | null = null
  private unlocked = false
  private readonly loopPoints = new WeakMap<AudioBuffer, { start: number; end: number }>()
  private readonly musicEndListeners = new Set<(id: MusicId) => void>()
  volumes: AudioVolumes = { master: 0.8, music: 0.5, sfx: 0.8, synthFallback: true }

  // Decode before the first gesture without starting playback or waiting for autoplay permission.
  async preload(ids: readonly string[]): Promise<void> {
    // Audio device creation can block the first tap. Set up the graph here,
    // but wait for a genuine user gesture before playing or resuming anything.
    if (!this.ctx) this.createContext()
    if (!this.ctx) return
    for (const url of Object.values(SOUND_URLS)) void this.load(url)
    for (const name of [...CALLS, ...ids.map(id => id + '-select')]) {
      const url = findFile(name)
      if (url) void this.load(url)
    }
    for (const id of ids) this.prepareFighter(id)
    for (const id of MUSIC_IDS) {
      const buffer = await this.loadMusic(id)
      if (buffer) this.loopBounds(buffer)
    }
    await Promise.all(this.buffers.values())
  }

  private createContext(): void {
    const Ctor = window.AudioContext
    if (!Ctor) return
    try { this.ctx = new Ctor() } catch { return }
    this.sfxGain = this.ctx.createGain()
    this.sfxGain.connect(this.ctx.destination)
    this.musicBus = this.ctx.createGain()
    this.duck = this.ctx.createGain()
    this.musicBus.connect(this.duck)
    this.duck.connect(this.ctx.destination)
    this.applyVolumes()
  }

  unlock(): void {
    if (!this.ctx) this.createContext()
    if (!this.ctx) return
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    if (this.unlocked) return
    this.unlocked = true
    const w = this.wanted
    if (w) this.playMusic(w.id, { loop: w.loop })
  }

  setVolumes(v: AudioVolumes): void {
    this.volumes = { ...v }
    this.applyVolumes()
  }

  private applyVolumes(): void {
    if (this.sfxGain) this.sfxGain.gain.value = this.volumes.master * this.volumes.sfx
    if (this.musicBus) this.musicBus.gain.value = this.volumes.master * this.volumes.music
  }

  private load(url: string): Promise<AudioBuffer | null> {
    const ctx = this.ctx
    let task = this.buffers.get(url)
    if (!task) {
      if (!ctx) return Promise.resolve(null)
      task = fetch(url).then(r => r.arrayBuffer()).then(data => ctx.decodeAudioData(data)).catch(() => null)
      this.buffers.set(url, task)
    }
    return task
  }

  private playClip(url: string | null, fallback?: SoundId): void {
    if (!this.unlocked) return
    const ctx = this.ctx
    const out = this.sfxGain
    if (!ctx || !out) return
    const now = ctx.currentTime
    const task = url ? this.load(url) : Promise.resolve(null)
    void task.then(buf => {
      if (ctx.currentTime - now > .45) return
      if (buf) {
        const src = ctx.createBufferSource()
        src.buffer = buf
        src.connect(out)
        src.start()
      } else if (fallback && this.volumes.synthFallback) this.blip(BLIPS[fallback])
    })
  }

  play(id: SoundId): void { this.playClip(SOUND_URLS[id] ?? null, id) }

  call(id: Call): void {
    const url = findFile(id)
    if (url && (id === 'finish-him' || id === 'fatality')) {
      this.stopVoice()
      this.playVoice(url, 4)
    } else this.playClip(url)
  }

  selectFighter(id: string): void {
    this.playClip(findFile(id + '-select') ?? SOUND_URLS['ui-confirm'] ?? null, 'ui-confirm')
  }

  prepareFighter(id: string): void {
    for (const action of Object.values(moves)) {
      if (action === 'special') continue
      const url = findFile(id + '-' + action)
      if (url) void this.load(url)
    }
    for (const url of specialTakes(id)) void this.load(url)
  }

  prepareMusic(id: MusicId): void { void this.loadMusic(id) }

  stopVoice(): void {
    this.voiceSerial++
    const t = this.ctx?.currentTime ?? 0
    const previous = this.voice
    this.voice = null
    if (previous) {
      previous.gain.gain.setTargetAtTime(0, t, .012)
      previous.source.stop(t + .06)
    }
    this.duck?.gain.setTargetAtTime(1, t, .15)
  }

  /** One voice at a time. A super can interrupt a jab, while contact sounds
   * remain independent so even fast combos have a distinct hit on every beat. */
  playAttack(id: string, sound: SoundId): void {
    if (!this.unlocked) return
    const ctx = this.ctx
    const out = this.sfxGain
    if (!ctx || !out || !this.volumes.sfx) return
    let url = fighterClip(id, sound)
    if (sound === 'special-charge' && this.voice?.rank !== 4) {
      const takes = specialTakes(id)
      const index = this.specialCursor.get(id) ?? 0
      if (takes.length) {
        url = takes[index] ?? url
        this.specialCursor.set(id, (index + 1) % takes.length)
      }
    }
    if (!url) return this.play(sound)
    const rank = sound === 'special-charge' ? 3 : sound === 'whiff-heavy' ? 2 : 1
    if (this.voice && (this.voice.rank > rank || (rank < 3 && this.voice.url === url))) {
      return this.play(sound === 'whiff-heavy' ? 'whiff-light' : sound)
    }
    this.playVoice(url, rank, sound, sound === 'special-charge' && url !== fighterClip(id, sound))
  }

  private playVoice(url: string, rank: number, fallback?: SoundId, isLine = false): void {
    if (!this.unlocked) return
    const ctx = this.ctx
    const out = this.sfxGain
    if (!ctx || !out || !this.volumes.sfx) return
    const token = ++this.voiceSerial
    const now = ctx.currentTime
    void this.load(url).then(buffer => {
      if (token !== this.voiceSerial || ctx.currentTime - now > .6) return
      if (!buffer) {
        if (fallback) this.play(fallback)
        return
      }
      this.stopVoice()
      const source = ctx.createBufferSource()
      const gain = ctx.createGain()
      source.buffer = buffer
      // Lift only the spoken takes by 4 dB. The normal hit and music levels stay unchanged.
      if (isLine) gain.gain.value = 1.58
      source.connect(gain)
      gain.connect(out)
      this.voice = { source, gain, rank, url }
      if (rank > 1) this.duck?.gain.setTargetAtTime(.42, ctx.currentTime, .05)
      source.onended = () => {
        if (this.voice?.source !== source) return
        this.voice = null
        this.duck?.gain.setTargetAtTime(1, ctx.currentTime, .18)
      }
      source.start()
    })
  }

  private blip(b: Blip): void {
    const ctx = this.ctx
    const out = this.sfxGain
    if (!ctx || !out) return
    const t = ctx.currentTime
    const g = ctx.createGain()
    g.gain.setValueAtTime(b.gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + b.duration)
    g.connect(out)
    if (b.type === 'noise') {
      const src = ctx.createBufferSource()
      src.buffer = this.noiseBuffer(ctx)
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(b.freq, t)
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, b.endFreq), t + b.duration)
      src.connect(filter)
      filter.connect(g)
      src.start(t)
      src.stop(t + b.duration)
    } else {
      const osc = ctx.createOscillator()
      osc.type = b.type
      osc.frequency.setValueAtTime(b.freq, t)
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, b.endFreq), t + b.duration)
      osc.connect(g)
      osc.start(t)
      osc.stop(t + b.duration)
    }
  }

  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noise) {
      const len = Math.floor(ctx.sampleRate * 0.5)
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    }
    return this.noise
  }

  // ------------------------------------------------------------------ music

  static hasMusic(id: MusicId): boolean {
    return MUSIC_URLS[id] !== undefined
  }

  private loadMusic(id: MusicId): Promise<AudioBuffer | null> {
    const url = MUSIC_URLS[id]
    return url ? this.load(url) : Promise.resolve(null)
  }

  /** Track length in seconds, or null if there is no playable file. */
  async musicDuration(id: MusicId): Promise<number | null> {
    const buf = await this.loadMusic(id)
    return buf ? buf.duration : null
  }

  /** Called when a non-looping track (e.g. the VS sting) finishes. */
  onMusicEnded(cb: (id: MusicId) => void): () => void {
    this.musicEndListeners.add(cb)
    return () => this.musicEndListeners.delete(cb)
  }

  /**
   * Loop boundaries with the encoder's leading/trailing silence trimmed
   * (MP3 adds padding that would otherwise leave a gap at the loop seam).
   */
  private loopBounds(buf: AudioBuffer): { start: number; end: number } {
    const cached = this.loopPoints.get(buf)
    if (cached) return cached
    const threshold = 0.001 // about -60 dB
    const scan = Math.min(buf.length, Math.floor(buf.sampleRate * 1))
    let first = 0
    let last = buf.length - 1
    const loud = (i: number): boolean => {
      for (let c = 0; c < buf.numberOfChannels; c++) {
        if (Math.abs(buf.getChannelData(c)[i] ?? 0) > threshold) return true
      }
      return false
    }
    while (first < scan && !loud(first)) first++
    while (last > buf.length - scan && !loud(last)) last--
    const bounds =
      first < last ? { start: first / buf.sampleRate, end: (last + 1) / buf.sampleRate } : { start: 0, end: buf.duration }
    this.loopPoints.set(buf, bounds)
    return bounds
  }

  /**
   * Background music. Only plays if a file exists in /audio. Loops seamlessly
   * by default; the 'vs' sting plays once. Switching tracks crossfades.
   */
  playMusic(id: MusicId, opts: { loop?: boolean; restart?: boolean } = {}): void {
    const loop = opts.loop ?? id !== 'vs'
    const restart = opts.restart ?? false
    this.wanted = { id, loop }
    if (!MUSIC_URLS[id]) {
      this.fadeOutMusic(0.6)
      return
    }
    if (this.current?.id === id && !restart) return
    if (!this.unlocked) return // starts on unlock
    void this.loadMusic(id).then((buf) => {
      if (!buf || this.wanted?.id !== id) return
      if (this.current?.id === id && !restart) return
      // restarting the same track: short fade instead of a long crossfade with itself
      this.startTrack(id, buf, loop, this.current?.id === id ? 0.25 : 0.6)
    })
  }

  private startTrack(id: MusicId, buf: AudioBuffer, loop: boolean, fadeOut: number): void {
    const ctx = this.ctx
    const bus = this.musicBus
    if (!ctx || !bus) return
    this.fadeOutMusic(fadeOut)
    const t = ctx.currentTime
    const source = ctx.createBufferSource()
    source.buffer = buf
    const gain = ctx.createGain()
    if (loop) {
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(1, t + 0.5)
    } else {
      gain.gain.setValueAtTime(1, t) // stings keep their attack
    }
    source.connect(gain)
    gain.connect(bus)
    let offset = 0
    if (loop) {
      const b = this.loopBounds(buf)
      source.loop = true
      source.loopStart = b.start
      source.loopEnd = b.end
      offset = b.start
    }
    const track: MusicTrack = { id, source, gain }
    source.onended = () => {
      if (this.current === track) {
        this.current = null
        if (this.wanted?.id === id) this.wanted = null
        this.musicEndListeners.forEach((cb) => cb(id))
      }
    }
    source.start(t, offset)
    this.current = track
  }

  private fadeOutMusic(seconds: number): void {
    const ctx = this.ctx
    const track = this.current
    this.current = null
    if (!ctx || !track) return
    const t = ctx.currentTime
    track.gain.gain.cancelScheduledValues(t)
    track.gain.gain.setValueAtTime(track.gain.gain.value, t)
    track.gain.gain.linearRampToValueAtTime(0, t + seconds)
    track.source.stop(t + seconds + 0.05)
  }

  stopMusic(): void {
    this.wanted = null
    this.fadeOutMusic(0.6)
  }

  static get availableSounds(): readonly string[] {
    return [...Object.keys(SOUND_URLS), ...Object.keys(MUSIC_URLS).map((m) => `music-${m}`)]
  }
}

export const audioManager = new AudioManager()
