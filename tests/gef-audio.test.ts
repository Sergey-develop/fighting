import { afterEach, expect, it, vi } from 'vitest'
import { existsSync } from 'node:fs'
import { AudioManager, fighterClip } from '../src/game/audio/audio-manager'
import { CALLS, MUSIC_IDS, arenaMusic, roundCall } from '../src/game/audio/sounds'
import { FIGHTERS } from '../src/game/fighters/registry'
import { LOCATIONS } from '../src/game/locations/locations'

for (const f of FIGHTERS) {
  it('maps all attacks and the selection for ' + f.id, () => {
    expect(existsSync('audio/gef/' + f.id + '-select.mp3')).toBe(true)
    expect(existsSync('audio/gef/' + f.id + '-meme.mp3')).toBe(true)
    const attacks = [...Object.values(f.attacks), f.special]
    for (const atk of attacks) {
      expect(fighterClip(f.id, atk.sound)).toContain(f.id + '-' + atk.kind + '.mp3')
      expect(atk.hitSound).toBe('hit-' + atk.kind)
      expect(existsSync('audio/gef/' + atk.hitSound + '.mp3')).toBe(true)
      expect(fighterClip(f.id, atk.hitSound)).toBeNull()
    }
  })
}

it('ships the countdown, announcements and music for every arena', () => {
  for (const id of CALLS) expect(existsSync('audio/gef/' + id + '.mp3')).toBe(true)
  expect([1, 2, 3, 4].map(roundCall)).toEqual(['round-1', 'round-2', 'round-3', 'round-4'])
  expect(new Set(LOCATIONS.map(l => arenaMusic(l.id)))).toEqual(new Set(['arcade', 'fight']))
  for (const id of MUSIC_IDS) expect(AudioManager.hasMusic(id)).toBe(true)
})

afterEach(() => vi.unstubAllGlobals())

it('decodes the whole sound bank before the first gesture and reuses it across every arena', async () => {
  const decodeAudioData = vi.fn(async () => ({
    duration: 1, sampleRate: 1, length: 1, numberOfChannels: 1, getChannelData: () => [1],
  }))
  const resume = vi.fn()
  vi.stubGlobal('window', { AudioContext: class {
    state = 'suspended'
    resume = resume
    decodeAudioData = decodeAudioData
    createGain() { return { gain: { value: 1 }, connect() {} } }
  } })
  const fetch = vi.fn(async (url: string) => ({ arrayBuffer: async () => url }))
  vi.stubGlobal('fetch', fetch)
  const manager = new AudioManager()
  await manager.preload(FIGHTERS.map(f => f.id))
  const urls = fetch.mock.calls.map(([url]) => url)
  for (const id of ['helper', 'client', 'catering', 'boss']) {
    expect(urls.some(url => url.endsWith(id + '-line.mp3'))).toBe(true)
  }
  expect(new Set(urls).size).toBe(urls.length)
  expect(decodeAudioData).toHaveBeenCalledTimes(urls.length)
  expect(resume).not.toHaveBeenCalled()
  manager.unlock()
  for (const f of FIGHTERS) {
    expect(urls.some(url => url.includes(f.id + '-special.mp3'))).toBe(true)
    manager.prepareFighter(f.id)
  }
  for (const id of [...MUSIC_IDS, ...MUSIC_IDS]) expect(await manager.musicDuration(id)).toBe(1)
  expect(fetch).toHaveBeenCalledTimes(urls.length)
  expect(decodeAudioData).toHaveBeenCalledTimes(urls.length)
})

function setupAudio() {
  const started: string[] = []
  const stopped: string[] = []
  class Context {
    currentTime = 0
    createGain() {
      return { gain: { value: 1, setTargetAtTime() {} }, connect() {} }
    }
    createBufferSource() {
      return {
        buffer: '', connect() {},
        start() { started.push(this.buffer) },
        stop() { stopped.push(this.buffer) },
      }
    }
    async decodeAudioData(data: string) { return data }
  }
  vi.stubGlobal('window', { AudioContext: Context })
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ arrayBuffer: async () => url })))
  const manager = new AudioManager()
  manager.setVolumes({ master: .7, music: .5, sfx: .8, synthFallback: false })
  manager.unlock()
  const flush = () => new Promise(resolve => setTimeout(resolve, 0))
  return { manager, started, stopped, flush }
}

it('preloads both joke takes and rotates each fighter independently of ordinary moves', async () => {
  const { manager, started, flush } = setupAudio()
  manager.prepareFighter('host')
  manager.prepareFighter('producer')
  const requests = vi.mocked(fetch).mock.calls.map(([url]) => String(url).split('/').pop())
  for (const id of ['host', 'producer']) {
    expect(requests).toEqual(expect.arrayContaining([id + '-meme.mp3', id + '-meme-2.mp3', id + '-special.mp3']))
  }
  for (const id of ['host', 'producer', 'host', 'producer', 'host', 'host']) {
    manager.playAttack(id, 'special-charge')
    await flush()
    manager.stopVoice()
    manager.playAttack(id, 'whiff-kick')
    await flush()
  }
  expect(started.filter((_, i) => i % 2 === 0).map(url => url.split('/').pop())).toEqual([
    'host-meme.mp3', 'producer-meme.mp3', 'host-meme-2.mp3', 'producer-meme-2.mp3', 'host-special.mp3', 'host-meme.mp3',
  ])
  expect(started.filter((_, i) => i % 2 === 1).every(url => url.endsWith('-kick.mp3'))).toBe(true)
  expect(vi.mocked(fetch).mock.calls).toHaveLength(requests.length)
})

it('does not layer repeated lines or let a weak attack interrupt a special', async () => {
  const { manager, started, stopped, flush } = setupAudio()
  manager.prepareFighter('creator')
  manager.playAttack('creator', 'whiff-heavy')
  await flush()
  manager.playAttack('creator', 'whiff-heavy')
  manager.playAttack('creator', 'special-charge')
  await flush()
  manager.playAttack('creator', 'whiff-heavy')
  manager.play('hit-special')
  await flush()
  expect(started.map(url => url.split('/').pop())).toEqual(['creator-heavy.mp3', 'creator-meme.mp3', 'hit-special.mp3'])
  expect(stopped).toHaveLength(1)
  manager.stopVoice()
  expect(stopped).toHaveLength(2)
  manager.playAttack('creator', 'special-charge')
  manager.stopVoice()
  await flush()
  expect(started).toHaveLength(3)
})

it('starts the extra character lines on the first special and preloads them', async () => {
  const { manager, started, flush } = setupAudio()
  const ids = ['helper', 'client', 'catering', 'boss']
  for (const id of ids) manager.prepareFighter(id)
  await flush()
  const before = vi.mocked(fetch).mock.calls.length
  for (const id of ids) {
    manager.playAttack(id, 'special-charge')
    await flush()
    expect(started.at(-1)).toContain(id + '-line.mp3')
    manager.stopVoice()
  }
  expect(fetch).toHaveBeenCalledTimes(before)
})
