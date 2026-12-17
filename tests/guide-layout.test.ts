import { expect, it } from 'vitest'
import { defaultKeyboardBindings, defaultGamepadBindings, PAD } from '../src/game/input/bindings'
import { actions, keyboard, padLabel, padPoints, touchPoints } from '../src/ui/components/guide-layout'

for (const slot of [0,1] as const) {
  it('draws every default combat key and alternative for player ' + (slot + 1), () => {
    const bindings = defaultKeyboardBindings(slot)
    const keys = keyboard(slot === 1)
    expect(new Set(keys.map(k => k.code)).size).toBe(keys.length)
    for (const [action] of actions) {
      for (const code of bindings[action]) expect(keys.some(k => k.code === code), code).toBe(true)
    }
    for (const k of keys) {
      expect(k.x - k.width/2).toBeGreaterThan(380)
      expect(k.x + k.width/2).toBeLessThan(1220)
      expect(k.y - k.height/2).toBeGreaterThan(334)
      expect(k.y + k.height/2).toBeLessThan(334 + 5 * 58)
    }
  })
}

it('locates the default controller and touch actions, including the actual special and block buttons', () => {
  const pad = defaultGamepadBindings()
  for (const [action] of actions) {
    expect(padPoints[pad[action][0]!]).toBeDefined()
    expect(touchPoints[action]).toBeDefined()
  }
  expect(padLabel(PAD.RB,false)).toBe('R1')
  expect(padLabel(PAD.LB,true)).toBe('LB')
  expect(padLabel(pad.special[0]!,false)).toBe('R1')
  expect(padLabel(pad.block[0]!,false)).toBe('L1')
})
