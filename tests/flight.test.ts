import { expect, it } from 'vitest'
import { createSpriteSelection, selectSprite } from '../src/game/combat/animation'
import { CombatSystem } from '../src/game/combat/combat-system'
import { Fighter } from '../src/game/combat/fighter'
import { arcHeight, attackRect, tipDistance } from '../src/game/combat/flight'
import { EventQueue } from '../src/game/core/events'
import { FIGHTERS } from '../src/game/fighters/registry'
import helper from '../src/game/fighters/defs/helper'
import { ACTION_BIT, createInputFrame } from '../src/game/input/actions'
import { LOCATIONS, locationImage } from '../src/game/locations/locations'

it('offers seven distinct playable arenas with matching match backgrounds', () => {
  expect(LOCATIONS).toHaveLength(7)
  expect(new Set(LOCATIONS.map(l => l.image)).size).toBe(7)
  for (const l of LOCATIONS) {
    expect(l.image).toBeTruthy()
    expect(locationImage(l.id)).toBe(l.image)
  }
})

for (const def of FIGHTERS) {
  for (const kind of ['special', 'heavy'] as const) {
    const atk = kind === 'special' ? def.special : def.attacks.heavy
    if (kind === 'heavy' && !atk.animation.effect?.flight) continue
    it(def.id + ' ' + kind + ' travels to its target once in either direction', () => {
      const effect = atk.animation.effect!
      expect(effect.flight!.ticks).toBeLessThanOrEqual(atk.activeFrames)
      const reach = atk.hitbox.x + atk.hitbox.width / 2
      for (const facing of [1, -1] as const) {
        const a = new Fighter(def, 0)
        const b = new Fighter(helper, 1)
        a.resetForRound(facing === 1 ? 300 : 1620, facing)
        b.resetForRound(a.x + facing * reach, facing === 1 ? -1 : 1)
        a.setState('IDLE')
        b.setState('IDLE')
        a.energy = 100
        const events = new EventQueue()
        const combat = new CombatSystem([a, b], events)
        combat.controlEnabled = true
        const frames = [createInputFrame(), createInputFrame()] as const
        const sprite = createSpriteSelection()
        let hitTip = 0
        for (let t = 0; t < 115; t++) {
          frames[0].pressed = t === 0 ? ACTION_BIT[kind] : 0
          events.clear()
          combat.step(frames, t)
          if (t < atk.startupFrames) expect(b.hp).toBe(helper.stats.maxHp)
          if (a.attack !== atk) continue
          const tip = tipDistance(a, atk, effect)
          if (a.contactTick === null) {
            expect(b.hp).toBe(helper.stats.maxHp)
          } else {
            if (!hitTip) {
              expect(a.contactTick).toBeGreaterThan(0)
              expect(tip + helper.hurtboxes.standing[0]!.width / 2).toBeGreaterThanOrEqual(Math.abs(a.x - b.x))
              hitTip = tip
            }
            expect(tip).toBe(hitTip)
          }
          selectSprite(a, sprite)
          if (sprite.effectFade === 0) expect(sprite.effect).toBeNull()
        }
        expect(hitTip).toBeGreaterThan(0)
        expect(b.hp).toBe(helper.stats.maxHp - atk.damage)
        expect(a.state).toBe('IDLE')
      }
    })
  }
}

it('coffee follows an arc and no longer hits behind the flying cup', () => {
  const a = new Fighter(helper, 0)
  a.resetForRound(300, 1)
  const atk = helper.attacks.heavy
  const effect = atk.animation.effect!
  a.stateFrame = atk.startupFrames + effect.flight!.ticks / 2 - 1
  expect(arcHeight(a, atk, effect)).toBe(effect.flight!.arc)
  const half = attackRect(a, atk, a.hitRect).right
  a.stateFrame = atk.startupFrames + atk.activeFrames - 1
  expect(arcHeight(a, atk, effect)).toBe(0)
  const box = attackRect(a, atk, a.hitRect)
  expect(box.left).toBeGreaterThan(half)
  expect(box.right).toBe(a.x + atk.hitbox.x + atk.hitbox.width / 2)
})
