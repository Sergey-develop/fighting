import { afterEach, expect, it, vi } from 'vitest'
import { existsSync } from 'node:fs'
import { AudioManager, fighterClip } from '../src/game/audio/audio-manager'
import { CALLS, MUSIC_IDS, arenaMusic, roundCall } from '../src/game/audio/sounds'
import { FIGHTERS } from '../src/game/fighters/registry'
import { LOCATIONS } from '../src/game/locations/locations'

for (const f of FIGHTERS) {
  it('maps all attacks and the selection for ' + f.id, () => {
    expect(existsSync('audio/gef/' + f.id + '-select.mp3')).toBe(true)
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

it('does not layer repeated lines or let a weak attack interrupt a special', async () => {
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
  vi.stubGlobal('fetch', async (url: string) => ({ arrayBuffer: async () => url }))
  const manager = new AudioManager()
  manager.setVolumes({ master: .7, music: .5, sfx: .8, synthFallback: false })
  manager.unlock()
  manager.prepareFighter('creator')
  const flush = () => new Promise(resolve => setTimeout(resolve, 0))
  manager.playAttack('creator', 'whiff-heavy')
  await flush()
  manager.playAttack('creator', 'whiff-heavy')
  manager.playAttack('creator', 'special-charge')
  await flush()
  manager.playAttack('creator', 'whiff-heavy')
  manager.play('hit-special')
  await flush()
  expect(started.map(url => url.split('/').pop())).toEqual(['creator-heavy.mp3', 'creator-special.mp3', 'hit-special.mp3'])
  expect(stopped).toHaveLength(1)
  manager.stopVoice()
  expect(stopped).toHaveLength(2)
  manager.playAttack('creator', 'special-charge')
  manager.stopVoice()
  await flush()
  expect(started).toHaveLength(3)
})
