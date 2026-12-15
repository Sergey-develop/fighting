import { expect, it } from 'vitest'
import { CombatSystem } from '../src/game/combat/combat-system'
import { Fighter } from '../src/game/combat/fighter'
import { EventQueue } from '../src/game/core/events'
import { FIGHTERS, getFighter } from '../src/game/fighters/registry'
import { ACTION_BIT, createInputFrame } from '../src/game/input/actions'
import { FighterFx } from '../src/game/render/fighter-fx'
import { VfxSystem } from '../src/game/vfx/vfx'

for (const def of FIGHTERS) {
  it(def.id + ' super starts, freezes on contact and releases its effects', () => {
    const caster = new Fighter(def, 1)
    const target = new Fighter(getFighter('host'), 0)
    const atk = def.special
    caster.resetForRound(1500, -1)
    target.resetForRound(1500 - atk.hitbox.x - atk.hitbox.width / 2, 1)
    caster.setState('IDLE')
    caster.energy = 100
    target.setState('IDLE')
    const events = new EventQueue()
    const sim = new CombatSystem([target, caster], events)
    sim.controlEnabled = true
    const input = [createInputFrame(), createInputFrame()] as const
    const fx = new FighterFx()
    const vfx = new VfxSystem()
    let hit = -1
    let x = 0
    for (let t = 0; t < 115; t++) {
      events.clear()
      input[1].pressed = t === 0 ? ACTION_BIT.special : 0
      sim.step(input, t)
      vfx.update()
      fx.update(caster, vfx)
      for (let i = 0; i < events.length; i++) {
        const e = events.at(i)
        if (e.type !== 'hit') continue
        expect(hit).toBe(-1)
        hit = t
        x = e.x
        fx.onHit(caster, e, vfx)
        expect(fx.impact?.style).toBe(atk.animation.effect?.style)
        expect(fx.impact?.facing).toBe(-1)
      }
      if (caster.state === 'SPECIAL') expect(fx.specialAge).toBe(t + 1)
      if (hit < 0 || t >= hit + 36) expect(fx.impact).toBeNull()
      else {
        expect(fx.impact?.age).toBe(t - hit)
        expect(fx.impact?.x).toBe(x)
      }
    }
    expect(hit).toBeGreaterThan(atk.startupFrames)
    expect(fx.specialAge).toBe(0)
    expect(fx.boltAlpha).toBe(0)
    fx.reset()
    expect(fx.time).toBe(0)
    expect(fx.impact).toBeNull()
  })
}
