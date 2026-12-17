import { getBackground, type SpriteAtlas } from '../assets/atlas'
import { drawCharge, drawCutIn, drawImpact } from './super-art'
import { BREAK_TICK, END_TICK, type Fatality } from '../rounds/fatality'
import { drawFinalBurst, drawFinalTitle, drawTiles } from './fatality'
import { glowSprite, prepareFighterArt, type FighterArt } from './fight-art'
import { attackRect } from '../combat/flight'
import { drawFlight } from './skill-flight'
import { COMBAT_CONFIG } from '../core/config'
import { createRect, type Rect } from '../core/types'
import { createSpriteSelection, selectSprite, type SpriteSelection } from '../combat/animation'
import type { AnimationEffect, FighterDefinition } from '../fighters/types'
import { isAttackState, type Fighter } from '../combat/fighter'
import type { VfxSystem } from '../vfx/vfx'
import { GHOST_MAX_LIFE, type FighterFx } from './fighter-fx'
import { drawStars, drawBolts, drawSwing, drawShock } from './motion-effects'
import { drawStrike, prepareRig } from './strike-rig'
import { drawCreatorVictory } from './creator-victory'

const ARENA = COMBAT_CONFIG.arena
const backgrounds = new WeakMap<HTMLImageElement, HTMLCanvasElement>()

/** overshooting ease for things that pop out (beams, pillars) */
function easeOutBack(x: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

export interface RenderOptions {
  showHitboxes: boolean
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D
  private background: HTMLCanvasElement | null = null
  private sceneImage: HTMLImageElement | null = null
  private readonly sel: [SpriteSelection, SpriteSelection] = [createSpriteSelection(), createSpriteSelection()]
  private readonly rect: Rect = createRect()
  private readonly art: [FighterArt, FighterArt]
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  options: RenderOptions = { showHitboxes: false }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly atlases: readonly [SpriteAtlas, SpriteAtlas],
    /** arena background; null = plain gradient in the mock-ups' palette */
    stageImage: string | null,
    defs: readonly [FighterDefinition, FighterDefinition],
  ) {
    this.art = [prepareFighterArt(defs[0]), prepareFighterArt(defs[1])]
    prepareRig(defs[0], atlases[0])
    prepareRig(defs[1], atlases[1])
    // Keep physics in arena units. Don't rasterise a full HD surface for a small viewport.
    const viewport = Math.min(window.innerWidth, window.innerHeight * 16 / 9)
    const units = Math.min(120, Math.max(40, Math.ceil(viewport * window.devicePixelRatio / 16)))
    if (canvas.width !== units * 16) canvas.width = units * 16
    if (canvas.height !== units * 9) canvas.height = units * 9
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('2D canvas not supported')
    this.ctx = ctx
    ctx.imageSmoothingQuality = 'low'
    this.resetCamera()
    if (stageImage) this.sceneImage = getBackground(stageImage) ?? null
    if (stageImage && !this.sceneImage) {
      const img = new Image()
      img.onload = () => {
        this.sceneImage = img
        this.background = null
      }
      img.src = stageImage
    }
  }

  private resetCamera() {
    const scale = this.canvas.width / ARENA.width
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0)
  }

  // ------------------------------------------------------------ background

  private buildBackground(): HTMLCanvasElement {
    const cached = this.sceneImage && backgrounds.get(this.sceneImage)
    if (cached) return cached
    const c = document.createElement('canvas')
    c.width = ARENA.width
    c.height = ARENA.height
    const g = c.getContext('2d')
    if (!g) return c
    const img = this.sceneImage
    if (img) {
      // cover-fit, anchored to the bottom so the floor stays visible
      const s = Math.max(c.width / img.width, c.height / img.height)
      const w = img.width * s
      const h = img.height * s
      g.drawImage(img, (c.width - w) / 2, c.height - h, w, h)
      backgrounds.set(img, c)
      return c
    }
    const sky = g.createLinearGradient(0, 0, 0, ARENA.floorY)
    sky.addColorStop(0, '#2b2a6b')
    sky.addColorStop(0.45, '#8a4a9c')
    sky.addColorStop(0.75, '#f07a7a')
    sky.addColorStop(1, '#ffb36b')
    g.fillStyle = sky
    g.fillRect(0, 0, c.width, ARENA.floorY)
    const floor = g.createLinearGradient(0, ARENA.floorY, 0, c.height)
    floor.addColorStop(0, '#5b4c9a')
    floor.addColorStop(1, '#2a2350')
    g.fillStyle = floor
    g.fillRect(0, ARENA.floorY, c.width, c.height - ARENA.floorY)
    g.fillStyle = 'rgba(255,255,255,0.18)'
    g.fillRect(0, ARENA.floorY, c.width, 3)
    return c
  }

  // ----------------------------------------------------------------- draw

  /**
   * @param fx    per-fighter procedural animation (squash, lean, trails, aura)
   * @param dim   0..1 darkening of the stage while a special is charging
   */
  render(
    fighters: readonly [Fighter, Fighter],
    vfx: VfxSystem,
    alpha: number,
    fx: readonly [FighterFx, FighterFx],
    dim: number,
    finale: Fatality | null = null,
  ): void {
    const ctx = this.ctx
    if (!this.background) this.background = this.buildBackground()

    ctx.save()
    const [a, b] = fighters
    const hero = finale?.winner === 1 ? b : a
    const target = hero === a ? b : a
    const broken = finale && finale.age >= BREAK_TICK
    // Interpolate the overlay at display refresh, even during 0.35x KO slow motion.
    const age = finale ? finale.age + Math.min(.99999, alpha) : 0
    if (finale) {
      const shade = Math.min(1, (age + 1) / 8, (END_TICK - age) / 12)
      dim = Math.max(dim, shade * 1.55)
    }
    if (!this.reducedMotion) {
      // Centre the punch-in on the duel. Ease it out before either player reaches the edge.
      const impact = fx[0].impact ?? fx[1].impact
      const punch = impact ? (impact.special ? .079 : .028) * Math.max(0, 1 - impact.age / 21) ** 2 : 0
      const room = Math.max(0, Math.min(1, (ARENA.width - Math.abs(a.x - b.x) - 320) / 650))
      const zoom = 1 + (.048 * dim + punch) * room + vfx.shake * .002
      const x = Math.min(ARENA.width - 320, Math.max(320, (a.x + b.x) / 2))
      const y = ARENA.floorY - 240
      const shake = vfx.shake
      ctx.translate(x + Math.sin(fx[0].time * 2.4) * shake, y + Math.cos(fx[0].time * 3.2) * shake * .45)
      ctx.scale(zoom, zoom)
      ctx.translate(-x, -y)
    }
    ctx.drawImage(this.background, 0, 0)
    if (dim > 0.01) {
      // "super flash": the stage darkens while a special charges
      ctx.globalAlpha = dim * 0.5
      ctx.fillStyle = '#07040f'
      ctx.fillRect(-40, -40, ARENA.width + 80, ARENA.height + 80)
      ctx.globalAlpha = 1
    }

    // Keep airborne fighters and the HUD in front of the cut-in.
    const lead = fx[1].specialAge && (!fx[0].specialAge || fx[1].specialAge < fx[0].specialAge) ? b : a
    const face = this.art[lead.slot].face
    const panel = !finale && face && !this.reducedMotion && fx[lead.slot].specialAge > 0
    const overhead = a.y > 48 || b.y > 48
    if (panel && overhead) {
      ctx.save()
      this.resetCamera()
      drawCutIn(ctx, lead, fx[lead.slot].specialAge, face, this.art[lead.slot].nameArt)
      ctx.restore()
    }
    for (const f of fighters) if (!broken || f !== target) this.drawShadow(f, alpha)
    for (const f of fighters) {
      const e = f.attack?.animation.effect
      if (e?.flight) drawCharge(ctx, f, fx[f.slot].time, glowSprite(e.color))
    }
    for (const f of fighters) if (!broken || f !== target) this.drawGhosts(f, fx[f.slot])
    // attacker on top
    const aFirst = isAttackState(b.state) && !isAttackState(a.state)
    if (broken) {
      if (!this.reducedMotion && finale.age < BREAK_TICK + 28) {
        const atlas = this.atlases[target.slot]
        const sel = selectSprite(target, this.sel[target.slot])
        const pose = atlas.rows[sel.row - 1]?.[sel.frame]
        if (pose) {
          const motion = fx[target.slot]
          const scale = target.def.spriteScale
          ctx.save()
          ctx.translate(this.screenX(target, alpha) + motion.ox, this.screenY(target, alpha) + motion.oy)
          ctx.rotate(motion.rot * target.facing)
          ctx.scale(target.facing * scale * motion.sx, scale * motion.sy)
          drawTiles(ctx, atlas.image, pose, age, hero.def.special.vfxColor ?? '#ffcd31')
          ctx.restore()
        }
      }
      this.drawFighter(hero, alpha, fx[hero.slot])
    } else if (aFirst) {
      this.drawFighter(a, alpha, fx[0])
      this.drawFighter(b, alpha, fx[1])
    } else {
      this.drawFighter(b, alpha, fx[1])
      this.drawFighter(a, alpha, fx[0])
    }
    if (!this.reducedMotion) {
      for (const motion of fx) {
        if (motion.boltAlpha > .01) drawBolts(ctx, motion, motion.time + alpha, glowSprite(motion.boltColor))
        const hit = motion.impact
        if (hit?.style !== 'lightning') continue
        const victim = motion === fx[0] ? b : a
        if (victim.state !== 'HIT' && victim.state !== 'KO') continue
        ctx.save()
        ctx.translate(this.screenX(victim, alpha), this.screenY(victim, alpha))
        drawShock(ctx, hit.age + alpha, hit.color, victim.def.id === 'boss' ? 506 : 390)
        ctx.restore()
      }
    }
    this.drawParticles(vfx)
    for (const f of fighters) {
      const hit = fx[f.slot].impact
      if (hit) drawImpact(ctx, f, hit, glowSprite(hit.color), this.art[f.slot].icons.get(hit.style))
    }
    if (finale) drawFinalBurst(ctx, age, hero, target, this.reducedMotion, this.art[hero.slot])
    if (this.options.showHitboxes) for (const f of fighters) this.drawBoxes(f)
    ctx.restore()

    if (!this.reducedMotion && vfx.flashAlpha > 0) {
      ctx.globalAlpha = vfx.flashAlpha
      ctx.fillStyle = vfx.flashColor
      ctx.fillRect(0, 0, ARENA.width, ARENA.height)
      ctx.globalAlpha = 1
    }
    if (panel && !overhead) drawCutIn(ctx, lead, fx[lead.slot].specialAge, face, this.art[lead.slot].nameArt)
    if (finale && (finale.preview || broken)) drawFinalTitle(ctx, age, hero, this.reducedMotion, this.art[hero.slot])
  }

  private screenX(f: Fighter, alpha: number): number {
    return f.prevX + (f.x - f.prevX) * alpha
  }

  private screenY(f: Fighter, alpha: number): number {
    return ARENA.floorY - (f.prevY + (f.y - f.prevY) * alpha)
  }

  private drawShadow(f: Fighter, alpha: number): void {
    const ctx = this.ctx
    const x = this.screenX(f, alpha)
    const h = f.prevY + (f.y - f.prevY) * alpha
    const s = Math.max(0.35, 1 - h / 600)
    ctx.fillStyle = 'rgba(10,6,30,0.35)'
    ctx.beginPath()
    ctx.ellipse(x, ARENA.floorY + 4, 95 * s, 16 * s, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  private drawFighter(f: Fighter, alpha: number, fx: FighterFx): void {
    const atlas = this.atlases[f.slot]
    // Continue the caster's recoil through contact, even while the combat clock
    // holds the release pose. Physics, collision and online timing stay unchanged.
    let recoil = 0
    if (!this.reducedMotion && f.attack?.kind === 'special' && f.hitstop > 0) {
      const progress = Math.max(0, f.hitstop - alpha) / f.attack.hitstop
      recoil = -f.facing * 14 * Math.sin(Math.PI * progress)
    }
    const x = this.screenX(f, alpha) + fx.ox + recoil
    const y = this.screenY(f, alpha) + fx.oy
    const scale = f.def.spriteScale
    if (f.def.id === 'creator' && f.state === 'WIN') {
      this.ctx.save()
      this.ctx.translate(x, y)
      this.ctx.scale(f.facing * scale, scale)
      drawCreatorVictory(this.ctx, atlas, f.def.animations.win, f.stateFrame + alpha, this.reducedMotion)
      this.ctx.restore()
      return
    }
    const sel = selectSprite(f, this.sel[f.slot])
    const dizzy = fx.dizzyAge > 0 && f.state === 'HIT'
    if (dizzy) {
      // Row 10 already has painted stars. Use the clean reaction under the live orbit.
      const hit = f.def.animations.hit
      sel.row = hit.row
      sel.frame = hit.frames[Math.min(hit.frames.length - 1, Math.floor(f.stateFrame / hit.ticksPerFrame))] ?? 0
    }
    const pose = atlas.rows[sel.row - 1]?.[sel.frame]
    const crown = dizzy && pose ? pose.ay * scale * fx.sy : 0
    const strength = Math.min(1, (fx.dizzyAge + alpha) / 5, (f.stunFrames + f.hitstop) / 6)
    const cx = x + Math.sin(fx.rot * f.facing) * crown
    const cy = y - Math.cos(fx.rot) * crown - 18
    if (crown) {
      this.ctx.save()
      this.ctx.translate(cx, cy)
      drawStars(this.ctx, this.reducedMotion ? 12 : fx.dizzyAge + alpha, strength, false)
      this.ctx.restore()
    }
    if (fx.aura > 0.02) this.drawAura(x, y, fx)
    if (sel.overlayRow >= 0) {
      this.drawFrame(atlas, f, sel.overlayRow, sel.overlayFrame, x + f.facing * sel.overlayOffsetX, ARENA.floorY - sel.overlayOffsetY, scale, false, f.facing, 1, 1, 0, sel, true)
    }
    const launch = sel.effect?.flight
    // Keep launch coordinates stable while the arm is extended.
    const articulated = drawStrike(this.ctx, f, atlas, x, y, alpha)
    if (!articulated) {
      this.drawFrame(atlas, f, sel.row, sel.frame, x, y, scale, f.flashFrames > 0 && f.flashFrames % 4 < 2,
        f.facing, launch ? 1 : fx.sx, launch ? 1 : fx.sy, launch ? 0 : fx.rot, sel, false, fx.time + alpha)
    }
    if (crown) {
      this.ctx.save()
      this.ctx.translate(cx, cy)
      drawStars(this.ctx, this.reducedMotion ? 12 : fx.dizzyAge + alpha, strength, true)
      this.ctx.restore()
    }
    if (!this.reducedMotion && fx.swingAge && !articulated) {
      this.ctx.save()
      this.ctx.translate(x, y)
      drawSwing(this.ctx, f, fx.swingAge + alpha)
      this.ctx.restore()
    }
  }

  /** Fading afterimages of recent poses. */
  private drawGhosts(f: Fighter, fx: FighterFx): void {
    const atlas = this.atlases[f.slot]
    const ctx = this.ctx
    for (const g of fx.ghosts) {
      if (g.life <= 0) continue
      ctx.globalAlpha = 0.32 * (g.life / GHOST_MAX_LIFE)
      this.drawFrame(atlas, f, g.sel.row, g.sel.frame, g.x, ARENA.floorY - g.y, f.def.spriteScale, false, g.facing, g.sx, g.sy, g.rot)
    }
    ctx.globalAlpha = 1
  }

  private drawAura(x: number, y: number, fx: FighterFx): void {
    const ctx = this.ctx
    const pulse = 1 + 0.06 * Math.sin(fx.time / 3)
    const w = 430 * pulse
    const h = 560 * pulse
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = Math.min(1, fx.aura) * 0.55
    ctx.drawImage(glowSprite(fx.auraColor), x - w / 2, y - 200 - h / 2, w, h)
    ctx.restore()
  }

  private drawFrame(
    atlas: SpriteAtlas,
    f: Fighter,
    row: number,
    frame: number,
    x: number,
    y: number,
    scale: number,
    flash: boolean,
    facing: 1 | -1,
    sx: number,
    sy: number,
    rot: number,
    fxSel: SpriteSelection | null = null,
    overlayLayer = false,
    time = 0,
  ): void {
    const fr = atlas.rows[row - 1]?.[frame]
    if (!fr) return
    const ctx = this.ctx
    let ax = fr.ax
    let ay = fr.ay
    const overrides = f.def.anchorOverrides
    if (overrides) {
      const ov = overrides[`${row}:${frame}`]
      if (ov) {
        ax += ov.dx
        ay += ov.dy
      }
    }
    ctx.save()
    // pivot at the feet: squash/stretch and lean keep the fighter planted
    ctx.translate(x, y)
    if (rot !== 0) ctx.rotate(rot * facing)
    ctx.scale(facing * scale * sx, scale * sy)
    const effect = fxSel ? (overlayLayer ? fxSel.overlayEffect : fxSel.effect) : null
    if (effect?.flight && fxSel && f.attack) {
      const cut = Math.min(fr.w, Math.round(ax + effect.splitX))
      // Recoil pivots at the feet. Its horizontal push falls off on recovery.
      // The collision tip and the projectile path stay in the original coordinates.
      const kickback = Math.exp(-fxSel.effectT / 9) * (f.attack.kind === 'special' ? 1 : .55)
      const vibration = this.reducedMotion ? 0 : Math.sin(time * .82) * kickback
      ctx.save()
      ctx.transform(1, 0, vibration * .024, 1 + vibration * .012, 0, 0)
      ctx.drawImage(atlas.image, fr.x, fr.y, cut, fr.h, -ax, -ay, cut, fr.h)
      ctx.restore()
      drawFlight(ctx, atlas.image, fr, f, f.attack, effect, cut, time, fxSel.effectFade, glowSprite(effect.color), this.art[f.slot].icons.get(effect.style), this.reducedMotion)
    } else if (effect && fxSel) {
      this.drawEffectFrame(atlas, fr, ax, ay, effect, fxSel.effectT, fxSel.effectFade)
    } else {
      ctx.drawImage(atlas.image, fr.x, fr.y, fr.w, fr.h, -ax, -ay, fr.w, fr.h)
    }
    if (flash) {
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = 0.55
      ctx.drawImage(atlas.image, fr.x, fr.y, fr.w, fr.h, -ax, -ay, fr.w, fr.h)
    }
    ctx.restore()
  }

  /**
   * Draws a frame whose painted effect is animated separately from the body:
   * beams/sprays grow out of the hand and wobble, pillars rise from the floor,
   * portals shimmer, always with an additive glow pass on top.
   * Called inside drawFrame's transform (frame pixels, feet at the origin).
   */
  private drawEffectFrame(
    atlas: SpriteAtlas,
    fr: { x: number; y: number; w: number; h: number },
    ax: number,
    ay: number,
    effect: AnimationEffect,
    t: number,
    fade: number,
  ): void {
    const ctx = this.ctx
    const img = atlas.image
    const baseAlpha = ctx.globalAlpha
    const glow = (0.26 + 0.18 * Math.sin(t * 0.8)) * fade

    if (effect.splitX > 0) {
      const cut = Math.min(fr.w, Math.max(0, Math.round(ax + effect.splitX)))
      if (cut > 0) ctx.drawImage(img, fr.x, fr.y, cut, fr.h, -ax, -ay, cut, fr.h)
      const ew = fr.w - cut
      if (ew > 2 && fade > 0) {
        const grow = easeOutBack(Math.min(1, t / 6))
        const wx = 1 + 0.04 * Math.sin(t * 1.37)
        const wy = 1 + 0.07 * Math.sin(t * 0.93)
        ctx.save()
        // pivot on the hand: the effect stretches out of it and breathes
        ctx.translate(cut - ax, -effect.originY)
        ctx.scale(Math.max(0.05, grow * wx), wy)
        ctx.globalAlpha = baseAlpha * fade
        ctx.drawImage(img, fr.x + cut, fr.y, ew, fr.h, 0, -ay + effect.originY, ew, fr.h)
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = baseAlpha * glow
        ctx.drawImage(img, fr.x + cut, fr.y, ew, fr.h, 0, -ay + effect.originY, ew, fr.h)
        ctx.restore()
      }
      return
    }

    ctx.save()
    if (effect.style === 'codePillar') {
      // erupts from the floor with an overshoot, then sways
      const rise = easeOutBack(Math.min(1, t / 5))
      ctx.scale(1 + 0.05 * Math.sin(t * 1.1), Math.max(0.05, rise))
      ctx.globalAlpha = baseAlpha * fade
    } else {
      // portal: the whole frame shimmers
      ctx.scale(1 + 0.035 * Math.sin(t * 0.45), 1)
    }
    ctx.drawImage(img, fr.x, fr.y, fr.w, fr.h, -ax, -ay, fr.w, fr.h)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = baseAlpha * (effect.style === 'portal' ? 0.18 + 0.14 * Math.sin(t * 0.6) : glow)
    ctx.drawImage(img, fr.x, fr.y, fr.w, fr.h, -ax, -ay, fr.w, fr.h)
    ctx.restore()
  }

  private drawParticles(vfx: VfxSystem): void {
    const ctx = this.ctx
    for (const p of vfx.particles) {
      if (!p.active) continue
      const t = p.life / p.maxLife
      const sx = p.x
      const sy = ARENA.floorY - p.y
      if (p.kind === 'pixel') {
        ctx.globalAlpha = Math.min(1, t * 1.5)
        ctx.fillStyle = p.color
        ctx.fillRect(Math.round(sx - p.size / 2), Math.round(sy - p.size / 2), p.size, p.size)
      } else if (p.kind === 'dust') {
        // chunky pixel puffs that grow and fade
        const size = Math.round(p.size * (1 + (1 - t) * 0.9))
        ctx.globalAlpha = t * 0.55
        ctx.fillStyle = p.color
        ctx.fillRect(Math.round(sx - size / 2), Math.round(sy - size / 2), size, size)
      } else if (p.kind === 'bill') {
        // spinning banknote: green body, dark outline, light band
        ctx.globalAlpha = Math.min(1, t * 2.5)
        ctx.save()
        ctx.translate(sx, sy)
        ctx.rotate(p.rotation)
        const w = p.size
        const h = Math.round(p.size * 0.5)
        ctx.fillStyle = '#0e3b16'
        ctx.fillRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4)
        ctx.fillStyle = p.color
        ctx.fillRect(-w / 2, -h / 2, w, h)
        ctx.fillStyle = '#a6e8a0'
        ctx.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, 2)
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(-2, -h / 2, 4, h)
        ctx.restore()
      } else if (p.kind === 'coin') {
        // flipping coin: its width follows the spin
        ctx.globalAlpha = Math.min(1, t * 2.5)
        const rx = Math.max(1.5, Math.abs(Math.cos(p.rotation)) * p.size * 0.5)
        const ry = p.size * 0.5
        ctx.beginPath()
        ctx.ellipse(sx, sy, rx + 2, ry + 2, 0, 0, Math.PI * 2)
        ctx.fillStyle = '#5a3a00'
        ctx.fill()
        ctx.beginPath()
        ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2)
        ctx.fillStyle = p.color
        ctx.fill()
        ctx.fillStyle = '#fff3a6'
        ctx.fillRect(Math.round(sx - rx * 0.4), Math.round(sy - ry * 0.55), Math.max(1, Math.round(rx * 0.35)), Math.round(ry * 0.5))
      } else if (p.kind === 'glyph') {
        // pixel "0" / "1" rising from the code pillar
        ctx.globalAlpha = Math.min(1, t * 2) * (p.life % 6 < 4 ? 1 : 0.6)
        ctx.strokeStyle = p.color
        ctx.lineWidth = 3
        const gh = p.size
        if (p.rotation === 0) {
          ctx.strokeRect(Math.round(sx - gh * 0.3), Math.round(sy - gh / 2), Math.round(gh * 0.6), gh)
        } else {
          ctx.fillStyle = p.color
          ctx.fillRect(Math.round(sx - 1.5), Math.round(sy - gh / 2), 3, gh)
        }
      } else if (p.kind === 'shock') {
        // flat expanding ring on the floor
        const r = p.size * (0.4 + (1 - t) * 0.9)
        ctx.globalAlpha = t
        ctx.strokeStyle = p.color
        ctx.lineWidth = 6 * t + 1
        ctx.beginPath()
        ctx.ellipse(sx, ARENA.floorY, r, r * 0.22, 0, 0, Math.PI * 2)
        ctx.stroke()
      } else if (p.kind === 'ember') {
        ctx.globalAlpha = (p.life % 4 < 2 ? 1 : 0.6) * Math.min(1, t * 2)
        ctx.fillStyle = p.color
        ctx.fillRect(Math.round(sx - p.size / 2), Math.round(sy - p.size / 2), p.size, p.size)
      } else if (p.kind === 'burst') {
        // comic starburst with a dark outline, like the UI art
        const r = p.size * (0.55 + (1 - t) * 0.6)
        ctx.globalAlpha = Math.min(1, t * 1.8)
        ctx.beginPath()
        const spikes = 10
        for (let i = 0; i <= spikes * 2; i++) {
          const ang = p.rotation + (i * Math.PI) / spikes
          const rr = i % 2 === 0 ? r : r * 0.45
          const px = sx + Math.cos(ang) * rr
          const py = sy + Math.sin(ang) * rr
          if (i === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.closePath()
        ctx.fillStyle = p.color
        ctx.fill()
        ctx.lineWidth = 5
        ctx.strokeStyle = '#120a24'
        ctx.stroke()
      } else {
        ctx.globalAlpha = t
        ctx.lineWidth = 6
        ctx.strokeStyle = p.color
        ctx.beginPath()
        ctx.arc(sx, sy, p.size * (1.2 - t * 0.6), 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }

  private drawBoxes(f: Fighter): void {
    const ctx = this.ctx
    const n = f.computeHurtboxes()
    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(80,200,255,0.9)'
    for (let i = 0; i < n; i++) {
      const r = f.hurtRects[i]
      if (r) ctx.strokeRect(r.left, ARENA.floorY - r.top, r.right - r.left, r.top - r.bottom)
    }
    const atk = f.attack
    if (atk && f.attackPhase === 'active') {
      const r = attackRect(f, atk, this.rect)
      ctx.strokeStyle = 'rgba(255,60,60,0.95)'
      ctx.strokeRect(r.left, ARENA.floorY - r.top, r.right - r.left, r.top - r.bottom)
    }
    ctx.fillStyle = '#fff'
    ctx.fillRect(f.x - 3, ARENA.floorY - f.y - 3, 6, 6)
  }
}
