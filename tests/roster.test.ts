import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { parseManifest } from '../src/game/assets/atlas'
import { FIGHTERS, validateFighter } from '../src/game/fighters/registry'
import { ROSTER, rosterIndexOf } from '../src/game/fighters/roster'
import { AiController } from '../src/game/ai/ai-controller'
import { CombatSystem } from '../src/game/combat/combat-system'
import { Fighter } from '../src/game/combat/fighter'
import { EventQueue } from '../src/game/core/events'
import { createInputFrame } from '../src/game/input/actions'
import { Match } from '../src/game/rounds/match'

it('reserves the boss for the bonus round, including random AI picks', () => {
  expect(ROSTER.map(entry => entry.id)).toEqual([
    'developer', 'catering', 'producer', 'director', 'host',
    'helper', 'tech', 'client', 'creator',
  ])
  expect(ROSTER.every(entry => entry.kind === 'fighter')).toBe(true)
  expect(FIGHTERS).toHaveLength(ROSTER.length + 1)
  expect(rosterIndexOf('boss')).toBe(-1)
})

for (const def of FIGHTERS) {
  it(def.id + ' has every pose, attack, portrait and select image', () => {
    if (def.id !== 'boss') expect(rosterIndexOf(def.id)).toBeGreaterThanOrEqual(0)
    const dir = 'public/assets/fighters/' + def.assetDir + '/'
    const manifest = parseManifest(JSON.parse(readFileSync(dir + 'atlas.json', 'utf8')))
    expect(existsSync(dir + manifest.image)).toBe(true)
    const atlas = { rows: manifest.rows, image: {} as HTMLImageElement, portraitUrls: manifest.portraits }
    expect(validateFighter(def, atlas)).toEqual([])
    for (const index of Object.values(def.portraits)) {
      expect(manifest.portraits[index]).toBe('portrait-' + index + '.webp')
      expect(existsSync(dir + manifest.portraits[index])).toBe(true)
    }
    expect(existsSync(dir + 'face-' + def.portraits.select + '.webp')).toBe(true)
  })
}

for (const [i, first] of FIGHTERS.entries()) {
  for (const [j, second] of FIGHTERS.entries()) {
    if (j < i) continue
    it(first.id + ' vs ' + second.id + ' plays to a decision', () => {
      let seed = 1 + i * FIGHTERS.length + j
      const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
      const a = new Fighter(first, 0)
      const b = new Fighter(second, 1)
      const events = new EventQueue()
      const combat = new CombatSystem([a, b], events)
      const match = new Match([a, b], combat, { roundsToWin: 1, roundTimeSeconds: 60 })
      const ai = [new AiController(a, b, undefined, random), new AiController(b, a, undefined, random)] as const
      const inputs = [createInputFrame(), createInputFrame()] as const
      match.startMatch()
      for (let t = 0; t < 9000 && !match.isOver; t++) {
        ai[0].observe()
        ai[1].observe()
        ai[0].readTick(inputs[0])
        ai[1].readTick(inputs[1])
        events.clear()
        combat.step(inputs, t)
        match.step()
      }
      expect(match.isOver).toBe(true)
      expect(match.matchWinner).not.toBeNull()
      expect(a.hp + b.hp).toBeLessThan(first.stats.maxHp + second.stats.maxHp)
    })
  }
}
