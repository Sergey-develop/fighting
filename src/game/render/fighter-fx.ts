import { createSpriteSelection, selectSprite, type SpriteSelection } from '../combat/animation'
import { isAttackState, type Fighter } from '../combat/fighter'
import { tipDistance } from '../combat/flight'
import type { VfxSystem } from '../vfx/vfx'
import type { GameEvent } from '../core/events'
import type { EffectStyle } from '../fighters/types'

export interface SkillHit {
  age: number
  x: number
  y: number
  facing: number
  style: EffectStyle
  color: string
  special: boolean
}

/** One afterimage of the fighter's pose. */
export interface Ghost {
  life: number
  x: number
  y: number
  facing: 1 | -1
  sx: number
  sy: number
  rot: number
  sel: SpriteSelection
}

const TRAIL_SIZE = 6
const GHOST_LIFE = 10

/** World-space lightning paths shared by the trunk, branches and pulses. */
export const BOLT_COUNT = 3
export const BOLT_POINTS = 16
const BOLT_AMPLITUDE = [25, 55, 74] as const
const PORTAL_COLORS = ['#5ad8ff', '#b46bff', '#3dffa8', '#ffffff'] as const
const GLYPH_COLORS = ['#ff4fd8', '#3dffa8', '#9fe8ff'] as const

/**
 * Procedural "juice" layered on top of the sprite frames — the art is not
 * changed, only how it is placed: squash & stretch, leaning, hit shake,
 * afterimages, dust and a charge aura. Updated once per simulation tick.
 */
export class FighterFx {
  /** scale multipliers around the feet */
  sx = 1
  sy = 1
  /** rotation in the fighter's facing space (+ = lean forward), radians */
  rot = 0
  /** screen offsets (px) — bob and hit shake */
  ox = 0
  oy = 0
  /** 0..1 strength of the glow behind the fighter */
  aura = 0
  auraColor = '#ffffff'

  /** world-space polyline points (x, y) of the lightning bolts */
  readonly bolts = new Float32Array(BOLT_COUNT * BOLT_POINTS * 2)
  /** 0..1 visibility of the bolts (0 = none) */
  boltAlpha = 0
  boltColor = '#5ad8ff'
  private readonly sel = createSpriteSelection()

  readonly ghosts: Ghost[] = Array.from({ length: TRAIL_SIZE }, () => ({
    life: 0,
    x: 0,
    y: 0,
    facing: 1 as 1 | -1,
    sx: 1,
    sy: 1,
    rot: 0,
    sel: createSpriteSelection(),
  }))
  private ghostHead = 0
  private wasAirborne = false
  private tick = 0
  /** Visual time also advances during hitstop. Pausing the match freezes it. */
  get time(): number { return this.tick }
  specialAge = 0
  dizzyAge = 0
  swingAge = 0
  // Keep the contact point even after the attacker has recovered or moved.
  impact: SkillHit | null = null

  onHit(f: Fighter, event: GameEvent, vfx: VfxSystem): void {
    const effect = f.attack?.animation.effect
    const special = event.impact === 'special'
    const color = special ? event.color : effect?.color ?? '#ffd21f'
    vfx.hit(event.x, event.y, event.impact, color, f.facing, event.shake)
    if (!effect?.flight) return
    this.impact = {
      age: 0, x: event.x, y: event.y, facing: f.facing, style: effect.style, color, special,
    }
    if (event.y < 310) vfx.shock(event.x, color, special ? 310 : 165)
    if (special) vfx.dust(event.x, 10, f.facing, 1.5)
  }

  reset(): void {
    this.tick = 0
    this.impact = null
    this.specialAge = 0
    this.dizzyAge = this.swingAge = 0
    this.sx = this.sy = 1
    this.rot = this.ox = this.oy = 0
    this.aura = 0
    this.boltAlpha = 0
    for (const g of this.ghosts) g.life = 0
    this.wasAirborne = false
  }

  private makeBolts(x0: number, y0: number, dir: number, len: number): void {
    const b = this.bolts
    for (let k = 0; k < BOLT_COUNT; k++) {
      const amp = BOLT_AMPLITUDE[k] ?? 20
      for (let i = 0; i < BOLT_POINTS; i++) {
        const u = i / (BOLT_POINTS - 1)
        // Travelling waves keep each arc continuous across ticks and pinned at both ends.
        const phase = this.tick * .44 - i * .73 + k * 2.1
        const noise = Math.sin(i * 3.29 + phase * .93 + k * 5) * .67 + Math.sin(phase * 2.36) * .46
        const pull = Math.sin(Math.PI * u) * Math.min(1, len / 215)
        const o = (k * BOLT_POINTS + i) * 2
        b[o] = x0 + dir * len * u
        b[o + 1] = y0 + pull * amp * (Math.cos(phase) + noise)
      }
    }
  }

  /** Spawns / updates the procedural layer of the fighter's baked-in effects. */
  private animateEffects(f: Fighter, vfx: VfxSystem, t: number): void {
    const sel = selectSprite(f, this.sel)
    const scale = f.def.spriteScale
    this.boltAlpha = 0

    // charge-up swirl of the money spray (before the spray itself appears)
    const charging = f.attack?.animation.effect
    if (charging?.flight && f.attackPhase === 'startup' && f.stateFrame === 1) {
      vfx.pulse(f.x + f.facing * 65, f.y + charging.originY * scale, charging.color, 72)
    }
    if (charging?.style === 'money' && f.attackPhase === 'startup' && t % 3 === 0) {
      vfx.money(f.x + f.facing * 60, f.y + charging.originY * scale, f.facing, 3, Math.PI * 2)
    }

    const e = sel.effect
    if (e && sel.effectFade > 0) {
      const hx = f.x + f.facing * e.splitX * scale
      const hy = f.y + e.originY * scale
      const reach = f.attack ? tipDistance(f, f.attack, e) - e.splitX * scale : 0
      if (e.flight && !e.flight.width && t % 2 === 0) {
        vfx.ember(hx + f.facing * reach, hy - 50, e.color)
      }
      switch (e.style) {
        case 'lightning': {
          this.boltAlpha = sel.effectFade
          this.boltColor = e.color
          this.makeBolts(hx, hy, f.facing, reach)
          if (t % 2 === 0) vfx.ember(hx + f.facing * Math.random() * reach, hy - 60, Math.random() < 0.5 ? e.color : '#ffe23a')
          break
        }
        case 'money': {
          const n = sel.effectFade >= 1 ? 2 : t % 3 === 0 ? 1 : 0
          for (let i = 0; i < n; i++) vfx.money(hx + f.facing * Math.random() * reach, hy, f.facing, 11, 0.9)
          break
        }
        case 'portal': {
          if (t % 2 === 0) {
            vfx.ember(f.x, f.y + 40 + Math.random() * 200, PORTAL_COLORS[t % PORTAL_COLORS.length] ?? e.color)
          }
          if (sel.effectT % 22 === 0) vfx.pulse(f.x, hy, e.color, 120)
          break
        }
        case 'codePillar':
          break
      }
    }

    // code pillar overlay: shockwave when it erupts, glyphs while it stands
    const oe = sel.overlayEffect
    if (oe && sel.overlayRow >= 0 && sel.effectFade > 0) {
      const px = f.x + f.facing * sel.overlayOffsetX
      if (sel.effectT === 0) {
        vfx.shock(px, oe.color, 190)
        vfx.dust(px, 8, 0, 1.4)
      }
      if (t % 2 === 0) {
        vfx.glyph(px + (Math.random() - 0.5) * 130, 20 + Math.random() * 120, GLYPH_COLORS[t % GLYPH_COLORS.length] ?? oe.color)
      }
    }
  }

  update(f: Fighter, vfx: VfxSystem): void {
    this.tick++
    this.specialAge = f.state === 'SPECIAL' ? this.specialAge + 1 : 0
    // Include hitstop in the visual clock without extending the actual stun.
    this.dizzyAge = f.state === 'HIT' ? this.dizzyAge + 1 : 0
    const start = f.attack?.startupFrames
    this.swingAge = start && f.stateFrame >= start - 2 ? this.swingAge + 1 : 0
    if (this.impact && ++this.impact.age >= (this.impact.special ? 36 : 24)) this.impact = null
    const t = this.tick
    for (const g of this.ghosts) if (g.life > 0) g.life--
    this.animateEffects(f, vfx, t)

    // ---------------------------------------------------- take-off / landing
    if (f.airborne && !this.wasAirborne) {
      this.sx = 0.86
      this.sy = 1.16
      vfx.dust(f.x, 6, 0)
    } else if (!f.airborne && this.wasAirborne) {
      this.sx = 1.16
      this.sy = 0.82
      vfx.dust(f.x, 10, 0, 1.3)
    }
    this.wasAirborne = f.airborne

    // ------------------------------------------------- pose targets per state
    let tsx = 1
    let tsy = 1
    let trot = 0
    let toy = 0
    let auraTarget = 0
    const atk = f.attack
    switch (f.state) {
      case 'IDLE':
      case 'INTRO':
      case 'BLOCK': {
        const b = Math.sin(t * 0.085 + f.slot * 1.7)
        tsy = 1 + 0.016 * b
        tsx = 1 - 0.008 * b
        break
      }
      case 'WIN': {
        const b = Math.sin(t * 0.14)
        tsy = 1 + 0.025 * b
        tsx = 1 - 0.012 * b
        break
      }
      case 'WALK': {
        const phase = f.stateFrame * 0.4
        const step = Math.abs(Math.sin(phase))
        toy = -step * 7
        tsy = 1 + 0.025 * step
        tsx = 1 - 0.012 * step
        trot = f.walkDir === f.facing ? 0.04 : -0.03
        break
      }
      case 'JUMP_SQUAT':
        tsx = 1.1
        tsy = 0.86
        break
      case 'JUMP':
        tsx = 0.95
        tsy = 1.06
        trot = f.vx * f.facing > 1 ? 0.06 : 0
        break
      case 'FALL':
        trot = f.vx * f.facing > 1 ? 0.03 : 0
        break
      case 'LAND':
        tsx = 1.05
        tsy = 0.93
        break
      case 'LIGHT_ATTACK':
      case 'KICK':
      case 'HEAVY_ATTACK':
      case 'SPECIAL': {
        const phase = f.attackPhase
        const strong = f.state === 'HEAVY_ATTACK' || f.state === 'SPECIAL'
        if (phase === 'startup') {
          // anticipation: wind up backwards
          trot = strong ? -0.07 : -0.04
          tsx = 0.97
          tsy = 1.03
        } else if (phase === 'active') {
          trot = strong ? 0.08 : 0.05
          tsx = strong ? 1.07 : 1.04
          tsy = strong ? 0.96 : 0.98
        }
        if (atk && strong && phase !== 'recovery' && phase !== 'done') {
          auraTarget = phase === 'startup' ? 0.6 + 0.4 * Math.sin(t * 0.6) : 1
          this.auraColor = atk.vfxColor ?? atk.animation.effect?.color ?? '#ffd21f'
          if (f.state === 'SPECIAL' && t % 2 === 0) vfx.ember(f.x, f.y + 40, this.auraColor)
          if (f.state === 'HEAVY_ATTACK') auraTarget *= 0.5
        }
        break
      }
      case 'HIT':
        trot = -.13 + (this.dizzyAge ? Math.sin(this.dizzyAge * .23) * .054 : 0)
        tsx = 0.96
        tsy = 1.03
        // sliding back along the floor kicks up dust
        if (!f.airborne && Math.abs(f.vx) > 3 && t % 3 === 0) vfx.dust(f.x - Math.sign(f.vx) * 30, 2, -Math.sign(f.vx))
        break
      case 'BLOCK_STUN':
        trot = -0.05
        tsx = 0.98
        break
      case 'KO':
        if (f.def.animations.ko.topple) {
          const progress = Math.min(1, f.stateFrame / 21)
          trot = -Math.PI * .5 * progress * progress
          toy = -f.def.hurtboxes.down[0]!.height * 1.65 * Math.sin(-trot)
        } else {
          trot = f.airborne ? -0.25 : 0
        }
        if (!f.airborne && Math.abs(f.vx) > 2 && t % 3 === 0) vfx.dust(f.x, 2, -Math.sign(f.vx))
        break
    }

    // springy smoothing toward the targets (impulses above overshoot naturally)
    const k = 0.28
    this.sx += (tsx - this.sx) * k
    this.sy += (tsy - this.sy) * k
    this.rot += (trot - this.rot) * k
    this.oy += (toy - this.oy) * 0.5
    this.aura += (auraTarget - this.aura) * 0.25

    // hit shake while frozen in hitstop
    const shaken = f.hitstop > 0 && (f.state === 'HIT' || f.state === 'BLOCK_STUN' || f.state === 'KO')
    this.ox = shaken ? (t % 2 === 0 ? 5 : -5) : 0
    if (f.state === 'KO' && f.def.animations.ko.topple) {
      this.ox += f.facing * 225 * Math.sin(-this.rot)
    }

    // ------------------------------------------------------------- afterimages
    const fast =
      (isAttackState(f.state) && (f.state === 'HEAVY_ATTACK' || f.state === 'SPECIAL') && f.attackPhase === 'active') ||
      (f.airborne && (Math.abs(f.vx) > 6 || Math.abs(f.vy) > 12)) ||
      (f.state === 'HIT' && Math.abs(f.vx) > 7) ||
      (f.state === 'KO' && f.airborne)
    const riggedHeavy = f.attack?.kind === 'heavy' && (f.def.id === 'producer' || f.def.id === 'host')
    if (fast && !riggedHeavy && !f.attack?.animation.effect?.flight && t % 2 === 0) {
      const g = this.ghosts[this.ghostHead]
      if (g) {
        g.life = GHOST_LIFE
        g.x = f.x
        g.y = f.y
        g.facing = f.facing
        g.sx = this.sx
        g.sy = this.sy
        g.rot = this.rot
        selectSprite(f, g.sel)
        // afterimages show only the body, without overlays or effects
        g.sel.overlayRow = -1
        g.sel.effect = null
      }
      this.ghostHead = (this.ghostHead + 1) % TRAIL_SIZE
    }
  }
}

export const GHOST_MAX_LIFE = GHOST_LIFE
