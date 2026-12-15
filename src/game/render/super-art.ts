import type { Fighter } from '../combat/fighter'
import type { FighterDefinition } from '../fighters/types'
import type { SkillHit } from './fighter-fx'
import { COMBAT_CONFIG } from '../core/config'
import { accent } from './skill-flight'

type Paint = CanvasRenderingContext2D
const TAU = Math.PI * 2
const { floorY, width } = COMBAT_CONFIG.arena
const ink = '#100a29'
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const out = (x: number) => 1 - (1 - clamp(x)) ** 3

// Secondary colours make even the three electric attacks easy to tell apart.
const tones: Record<string, string> = {
  boss: '#ff5924', developer: '#995aff', tech: '#00e9ff', creator: '#ff63da',
  host: '#ff418b', catering: '#ffad38', producer: '#19ec96', helper: '#ed643b',
  director: '#ff304b', client: '#e03274',
}

function shard(c: Paint, x: number, y: number, len: number, h: number, color: string) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + len, y - h)
  c.lineTo(x + len * .8, y + h)
  c.closePath()
  c.fillStyle = color
  c.fill()
}

function ring(c: Paint, x: number, y: number, rx: number, ry: number, color: string, w: number, start = 0, span = TAU) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, start, start + span)
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}

/** Diagonal comic panel. All the timing is in game ticks, including hitstop. */
export function drawCutIn(c: Paint, f: Fighter, age: number, face: HTMLImageElement, nameArt?: HTMLCanvasElement) {
  if (!age || age >= 52) return
  const enter = out(age / 8)
  const exit = clamp((age - 43) / 9) ** 2
  const color = f.def.special.vfxColor ?? '#ffe43a'
  const tone = tones[f.def.id] ?? color
  const dir = f.slot === 0 ? 1 : -1
  c.save()
  c.translate(f.slot === 0 ? 0 : width, 326)
  c.scale(dir, 1)
  c.translate(-1450 * (1 - enter + exit), 0)
  c.transform(1, -.036, -.24, 1, 0, 0)
  // ink shadow, trim and slash at the trailing edge
  c.fillStyle = ink
  c.fillRect(-120, -89, 1540, 192)
  c.fillStyle = color
  c.fillRect(-120, -83, 1532, 175)
  c.fillRect(1426, -83, 20, 175)
  c.fillRect(1458, -83, 7, 175)
  c.beginPath()
  c.rect(-120, -76, 1510, 159)
  c.clip()
  c.fillStyle = ink
  c.fillRect(-120, -80, 1520, 165)
  c.fillStyle = tone
  c.fillRect(-120, -80, 580, 165)
  for (let i = 0; i < 36; i++) {
    const x = (age * (14 + i % 4 * 3) + i * 251) % 1780 - 320
    c.globalAlpha = i % 3 === 0 ? .8 : .36
    shard(c, x, (i * 43) % 159 - 76, -130 - i % 7 * 33, i % 5 + 1, i % 2 ? color : '#fff')
  }
  c.globalAlpha = 1
  if (face.naturalWidth) {
    c.save()
    c.transform(1, 0, .24, 1, 0, 0)
    const size = 645 + age * 1.7
    const px = 196 + age * 1.3 - size * .5
    c.drawImage(face, px, -size * .49, size, size)
    c.restore()
  }
  c.fillStyle = '#fff'
  c.fillRect(446, -80, 9, 170)
  c.fillStyle = color
  c.fillRect(465, -80, 18, 170)
  c.translate(934 + 95 * (1 - enter), 8)
  c.scale(dir, 1)
  if (nameArt) c.drawImage(nameArt, -nameArt.width / 2, -nameArt.height / 2)
  else paintSkillName(c, f.def)
  c.restore()
}

export function paintSkillName(c: Paint, def: FighterDefinition) {
  c.font = '56px "Press Start 2P", sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  const label = def.special.name.toUpperCase()
  c.strokeStyle = ink
  c.lineWidth = 19
  c.strokeText(label, 0, 0, 850)
  c.fillStyle = tones[def.id] ?? def.special.vfxColor ?? '#ffe43a'
  c.fillText(label, 5, 7, 850)
  c.fillStyle = '#fff'
  c.fillText(label, 0, 0, 850)
}

/** An inward spiral gathers at the hand, then opens into a rippling muzzle ring. */
export function drawCharge(c: Paint, f: Fighter, time: number, glow: HTMLCanvasElement) {
  const atk = f.attack
  const e = atk?.animation.effect
  if (!atk || !e?.flight) return
  const special = atk.kind === 'special'
  const t = f.stateFrame - atk.startupFrames
  const progress = clamp(f.stateFrame / atk.startupFrames)
  const release = clamp((t + (f.contactTick === null ? 0 : atk.hitstop - f.hitstop)) / 11)
  if (release >= 1) return
  const tone = tones[f.def.id] ?? e.color
  const k = special ? 1 : .53
  const x = e.splitX * f.def.spriteScale
  c.save()
  c.translate(f.x, floorY - f.y)
  c.scale(f.facing, 1)
  if (special) {
    // Radial lines sit behind both fighters and stay clear of the HUD.
    c.save()
    c.translate(0, -180)
    for (let i = 0; i < 54; i++) {
      const phase = ((time * 13 + i * 31) % 97) / 97
      c.rotate(2.4)
      c.globalAlpha = (1 - release) * progress * phase * .58
      shard(c, 250 + (1 - phase) * 590, 0, 180 + i % 6 * 58, 2 + i % 7, i % 3 ? tone : '#fff')
    }
    c.restore()
    const radius = 115 + progress * 130 + release * 180
    c.globalAlpha = progress * (1 - release)
    ring(c, 0, 0, radius, radius * .15, tone, 10)
    ring(c, 0, 0, radius * .91, radius * .135, '#fff', 3)
    for (let i = 0; i < 14; i++) {
      const a = i * TAU / 14 + time * .11
      const w = 5 + i % 3 * 3
      c.fillStyle = i % 2 ? e.color : '#fff'
      c.fillRect(Math.cos(a) * radius, Math.sin(a) * radius * .15, w, -(18 + i % 5 * 18) * progress)
    }
  }
  c.translate(60 + (x - 60) * progress ** 2, -e.originY * f.def.spriteScale)
  c.scale(k, k)
  c.globalAlpha = progress * (1 - release)
  const power = c.globalAlpha
  c.globalCompositeOperation = 'lighter'
  const d = 35 + progress * 90
  c.drawImage(glow, -d, -d, d * 2, d * 2)
  if (t < 0) {
    for (let i = 0; i < 3; i++) {
      c.rotate(2.094)
      const r = 220 - 148 * progress
      ring(c, 0, 0, r, r, tone, 13, time * .26, 1.38)
      ring(c, 0, 0, r, r, '#fff', 4, time * .26, 1.35)
    }
    for (let i = 0; i < 22; i++) {
      const v = (i / 22 + progress * 1.5) % 1
      c.rotate(2.4 + progress * .02)
      c.globalAlpha = power * (1 - v)
      shard(c, 22 + 260 * v, 0, 50 + v * 120, i % 4 + 2, i % 3 ? '#fff' : e.color)
    }
  } else {
    const r = 52 + 180 * out(release)
    ring(c, 0, 0, r * .34, r, tone, 22 * (1 - release))
    ring(c, 0, 0, r * .34, r, '#fff', 6)
    shard(c, 0, 0, -450 * (1 - release), 9, '#fff')
  }
  c.restore()
}

function fork(c: Paint, t: number, slope: number, color: string) {
  c.beginPath()
  for (let i = 0; i <= 20; i++) {
    const x = slope * i + Math.sin(i * 35 + Math.floor(t / 3) * 8) * (i ? 45 : 0)
    c.lineTo(x, -i * 51)
  }
  c.strokeStyle = color
  c.lineWidth = 22
  c.stroke()
  c.strokeStyle = '#fff'
  c.lineWidth = 7
  c.stroke()
}

/** Debris uses a fixed spread, initial velocity and gravity. No render-time RNG. */
export function drawImpact(c: Paint, f: Fighter, hit: SkillHit, glow: HTMLCanvasElement, icon?: HTMLCanvasElement) {
  const { age, color, style, special } = hit
  const u = age / (special ? 36 : 24)
  const spread = out(u)
  const tone = tones[f.def.id] ?? color
  const s = special ? 1 : .59
  c.save()
  c.translate(hit.x, floorY - hit.y)
  c.scale(hit.facing * s, s)
  c.save()
  c.globalAlpha = clamp(1 - u * 2.45)
  c.globalCompositeOperation = 'lighter'
  if (style === 'lightning') {
    if (f.def.id === 'boss') {
      fork(c, age, 0, color)
      fork(c, age + 2, 14, tone)
      fork(c, age + 4, -14, tone)
    } else if (f.def.id === 'tech') {
      for (let i = -1; i < 2; i++) {
        c.save()
        c.rotate(i * (.21 + age * .023))
        c.globalAlpha *= .54
        c.rotate(Math.PI / 2)
        shard(c, -1020, 0, 1070, 96, i ? tone : color)
        c.restore()
      }
    } else {
      fork(c, age, -8, color)
      for (let i = 0; i < 26; i++) {
        c.fillStyle = i % 2 ? color : tone
        c.fillRect(((i * 157) % 470) - 235, 135 - (i * 33) % 550 - 9 * age, i % 3 ? 15 : 65, 9)
      }
    }
  }
  c.drawImage(glow, -240, -240, 480, 480)
  for (let i = 0; i < 18; i++) {
    c.rotate(2.4)
    shard(c, 25 + spread * 135, 0, 60 + (i * 73) % 265, i % 3 * 4 + 4, i % 2 ? tone : '#fff')
  }
  c.restore()
  c.globalAlpha = (1 - u) ** 2
  const waves = style === 'sound' || style === 'speaker' || style === 'radios'
  for (let i = 0; i < (waves ? 5 : 2); i++) {
    const r = 42 + (320 + 32 * i) * out(u * 1.6 - i * .12)
    ring(c, i * 12, 0, r * (waves ? .58 : 1), r, i % 2 ? tone : color, 12 - i)
    ring(c, i * 12, 0, r * (waves ? .58 : 1), r, '#fff', 3)
  }
  // Objects tumble away from the contact, not from the moving target.
  for (let i = 0; i < (special ? 18 : 10); i++) {
    const angle = i * 2.4
    const r = (135 + i * 67 % 340) * spread
    const x = Math.cos(angle) * r + 115 * u
    const y = Math.sin(angle) * r * .78 - 545 * u + 695 * u * u
    if (y * s > hit.y + 35) continue
    c.save()
    c.globalAlpha = clamp((1 - u) * 2.5) * clamp(u * 22)
    c.translate(x, y)
    c.rotate(angle + u * (i % 2 ? 5 : -5))
    const size = (.65 + (i % 4) * .28) * (1 - u ** 3)
    c.scale(size, size)
    if (style === 'lightning' || style === 'confetti' || style === 'pen' || style === 'coffee') {
      c.fillStyle = i % 3 === 0 ? '#fff' : i % 2 ? color : tone
      if (style === 'coffee') {
        c.beginPath()
        c.ellipse(0, 0, 9, 18, 0, 0, TAU)
        c.fill()
      } else {
        c.fillRect(-5, -17, 10, 34)
        if (style === 'lightning') c.fillRect(-14, -4, 28, 8)
      }
    } else if (style === 'sound' || style === 'speaker') {
      ring(c, 0, 0, 13, 13, color, 7, 0, 4)
    } else {
      if (style === 'money') c.scale(.18 + .82 * Math.abs(Math.cos(i + age * .25)), 1)
      if (icon) c.drawImage(icon, -32, -32, 64, 64)
      else accent(c, style, color)
    }
    c.restore()
  }
  c.restore()
}
