import type { AnimationEffect, AttackAnimation, AttackDefinition, FighterAnimations, FighterDefinition, LoopAnimation } from './types'

export function pose(row: number, frames: number[], ticksPerFrame = 9, loop = false): LoopAnimation {
  return { row, frames, ticksPerFrame, loop }
}

export function strike(row: number, startup: number[], active: number[], recovery: number[], effect?: AnimationEffect): AttackAnimation {
  return { row, startup, active, recovery, effect }
}

interface Move {
  name: string
  damage: number
  startup: number
  reach: number
  animation: AttackAnimation
}

interface CastMember {
  id: string
  name: string
  archetype: string
  hp: number
  speed: number
  jump: number
  weight: number
  portraits: FighterDefinition['portraits']
  animations: Partial<FighterAnimations> & Pick<FighterAnimations, 'intro' | 'win' | 'ko'>
  jab?: AttackAnimation
  kick?: AttackAnimation
  kickName?: string
  heavy: Move
  special: Move & { color: string }
  combos: [string, string, string]
  large?: boolean
}

/** The seven regular sheets share the same first five rows. Special moves,
 * finish poses and the large fighter's shorter sheet are mapped per character. */
export function castMember(c: CastMember): FighterDefinition {
  const { id, hp, speed, large } = c
  const tempo = speed >= 6 ? -1 : speed <= 4.7 ? 2 : 0
  const width = large ? 280 : 148
  const height = large ? 506 : 390
  const jab = c.jab ?? strike(3, [1], [2], [2, 0])
  const kick = c.kick ?? strike(4, [1, 2], [3], [3, 0])
  const makeAttack = (kind: 'light' | 'kick' | 'heavy', air = false): AttackDefinition => {
    const heavy = kind === 'heavy'
    const light = kind === 'light'
    const reach = heavy ? c.heavy.reach : light ? (large ? 325 : 185) : (large ? 355 : 244)
    const start = heavy ? c.heavy.startup : (light ? 6 : 9) + tempo
    const damage = heavy ? c.heavy.damage : (light ? 41 : 66) + tempo * 3
    const near = large ? 100 : 55
    return {
      id: id + (air ? '-air-' : '-') + kind,
      name: heavy ? c.heavy.name : light ? 'Джеб' : (c.kickName ?? 'Удар ногой'),
      kind,
      damage: air ? Math.round(damage * .8) : damage,
      startupFrames: air ? Math.ceil(start * .72) : start,
      activeFrames: (light ? 3 : heavy ? Math.max(7, c.heavy.animation.effect?.flight?.ticks ?? 0) : 4) + (air ? 2 : 0),
      recoveryFrames: air ? (heavy ? 14 : 9) : (light ? 10 : heavy ? 23 : 15) + tempo,
      hitbox: {
        x: (near + reach) / 2, width: reach - near,
        y: air ? 45 : large ? 170 : light ? 155 : 110, height: light ? 100 : heavy ? 196 : 142,
      },
      knockback: {
        horizontalForce: heavy ? 8 : light ? 3 : 5,
        verticalForce: heavy ? 9 : 0,
        duration: heavy ? 29 : light ? 15 : 20,
      },
      blockInteraction: heavy ? 'guardBreak' : 'blockable',
      blockstun: heavy ? 18 : light ? 11 : 14,
      hitstop: heavy ? 10 : light ? 5 : 7,
      cancelInto: air ? [] : light ? ['light', 'kick', 'heavy', 'special'] : heavy ? ['special'] : ['heavy', 'special'],
      lunge: air ? 0 : heavy ? (reach > 400 ? 0 : 2) : 1.5,
      screenShake: heavy ? 8 : light ? 0 : 3,
      impact: heavy ? 'heavy' : 'light',
      sound: heavy ? 'whiff-heavy' : light ? 'whiff-light' : 'whiff-kick',
      hitSound: heavy ? 'hit-heavy' : light ? 'hit-light' : 'hit-kick',
      animation: heavy ? c.heavy.animation : light ? jab : kick,
    }
  }
  const sp = c.special
  return {
    id, name: c.name, assetDir: id, portraits: c.portraits, spriteScale: 1,
    profile: {
      archetype: c.archetype,
      speed: speed >= 6 ? 'Высокая' : speed < 5 ? 'Низкая' : 'Средняя',
      health: hp >= 1650 ? 'Выше высоких' : hp >= 1500 ? 'Высокие' : hp >= 1380 ? 'Средние' : 'Низкие',
    },
    stats: {
      maxHp: hp, walkSpeed: speed, backWalkSpeed: speed * .8,
      jumpVelocity: c.jump, jumpForwardSpeed: speed + 1.3, weight: c.weight,
    },
    hurtboxes: {
      standing: [{ x: 0, y: 0, width, height }],
      airborne: [{ x: 0, y: 30, width, height: height - 52 }],
      down: [{ x: 0, y: 0, width: height * .8, height: 95 }],
    },
    animations: {
      idle: pose(1, [0, 1], 22, true),
      walk: pose(2, [0, 1, 2, 3], 8 + tempo, true),
      jumpSquat: pose(5, [0]), jump: pose(5, [1]), fall: pose(5, [2]), land: pose(5, [3]),
      hit: pose(1, [3, 3, 4], 5), block: pose(3, [1]),
      stun: pose(10, [1, 2, 3], 9, true),
      ...c.animations,
    },
    attacks: {
      light: makeAttack('light'), kick: makeAttack('kick'), heavy: makeAttack('heavy'),
      airLight: makeAttack('light', true), airKick: makeAttack('kick', true), airHeavy: makeAttack('heavy', true),
    },
    special: {
      id: id + '-special', name: sp.name, kind: 'special', damage: sp.damage, energyCost: 50,
      startupFrames: sp.startup, activeFrames: 18, recoveryFrames: 26 + tempo,
      hitbox: { x: (sp.reach + 90) / 2, y: 80, width: sp.reach - 90, height: 250 },
      knockback: { horizontalForce: 12, verticalForce: 11, duration: 38 },
      blockInteraction: 'guardBreak', blockstun: 20, hitstop: 14, energyGain: 0, screenShake: 14,
      impact: 'special', vfxColor: sp.color, sound: 'special-charge', hitSound: 'hit-special',
      animation: sp.animation,
    },
    combos: [
      { id: id + '-quick', name: c.combos[0], sequence: ['light', 'light', 'kick'], maxGapFrames: 24, damageMultiplier: 1.5, energyBonus: 10 },
      { id: id + '-launch', name: c.combos[1], sequence: ['light', 'kick', 'heavy'], maxGapFrames: 29, damageMultiplier: 1.3, energyBonus: 12 },
      { id: id + '-finish', name: c.combos[2], sequence: ['kick', 'heavy', 'special'], maxGapFrames: 40, damageMultiplier: 1.2 },
    ],
  }
}
