import type { Rect } from '../core/types'
import type { AttackDefinition, AnimationEffect } from '../fighters/types'
import type { Fighter } from './fighter'

/** One simulation clock for collision, the scene renderer and the hitbox overlay.
 * Counting the launch tick as the first step ensures the final tick reaches range. */
export function flightProgress(f: Fighter, atk: AttackDefinition, effect: AnimationEffect): number {
  const age = f.contactTick ?? (f.stateFrame - atk.startupFrames)
  return Math.max(0, Math.min(1, (age + 1) / (effect.flight?.ticks ?? 1)))
}

export function tipDistance(f: Fighter, atk: AttackDefinition, effect: AnimationEffect): number {
  const origin = effect.splitX * f.def.spriteScale
  const range = atk.hitbox.x + atk.hitbox.width / 2
  return origin + (range - origin) * flightProgress(f, atk, effect)
}

export function arcHeight(f: Fighter, atk: AttackDefinition, effect: AnimationEffect): number {
  const u = flightProgress(f, atk, effect)
  return 4 * (effect.flight?.arc ?? 0) * u * (1 - u)
}

export function attackRect(f: Fighter, atk: AttackDefinition, out: Rect): Rect {
  const effect = atk.animation.effect
  f.boxToRect(atk.hitbox, out)
  if (!effect?.flight) return out
  const tip = tipDistance(f, atk, effect)
  const width = effect.flight.width
  const base = atk.hitbox.x - atk.hitbox.width / 2
  // Sweep from the preceding tick as well, so narrow objects cannot skip a target.
  const range = atk.hitbox.x + atk.hitbox.width / 2
  const step = (range - effect.splitX * f.def.spriteScale) / effect.flight.ticks
  const tail = width ? Math.max(base, tip - width - step) : base
  out.left = f.x + (f.facing === 1 ? tail : -tip)
  out.right = f.x + (f.facing === 1 ? tip : -tail)
  if (width) {
    const center = f.y + effect.originY * f.def.spriteScale + arcHeight(f, atk, effect)
    const radius = Math.min(atk.hitbox.height / 2, width / 2 + 20)
    out.bottom = center - radius
    out.top = center + radius
  }
  return out
}
