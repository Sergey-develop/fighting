import type { Fighter } from '../combat/fighter'
import type { FighterFx } from './fighter-fx'
import { BOLT_COUNT, BOLT_POINTS } from './fighter-fx'
import { COMBAT_CONFIG } from '../core/config'

type Paint = CanvasRenderingContext2D
const TAU = Math.PI * 2
const floor = COMBAT_CONFIG.arena.floorY
const clamp = (x: number) => Math.min(1, Math.max(0, x))

/** One tilted orbit, split into two passes so the crown passes behind the head. */
export function drawStars(c: Paint, time: number, strength: number, front: boolean) {
  const turn = time * .195
  const spread = 106 + 27 * strength
  c.save()
  c.rotate(.115 * Math.sin(time * .093))
  for (let i = 0; i < 4; i++) {
    const angle = turn + TAU * i / 4
    const z = Math.sin(angle)
    if ((z >= 0) !== front) continue
    const x = spread * Math.cos(angle)
    const y = 45 * z + 9 * Math.sin(time * .23 + i * 4)
    const pulse = .9 + .16 * Math.sin(time * .42 + i * 2.4)
    c.save()
    c.globalAlpha *= strength * (.82 + .18 * z)
    c.beginPath()
    c.ellipse(0, y - 45 * z, spread, 45, 0, angle - 1.15, angle)
    c.lineWidth = front ? 6 : 3
    c.strokeStyle = '#ffae16'
    c.stroke()
    c.lineWidth = 2
    c.strokeStyle = '#fff9ae'
    c.stroke()
    c.translate(x, y)
    c.rotate(angle * 1.65 + i)
    const scale = 1.29 * pulse * (1 + z * .28) * (.44 + .56 * strength)
    c.scale(scale, scale)
    c.beginPath()
    for (let j = 0; j < 10; j++) {
      const r = j % 2 ? 10 : 22
      const a = j * Math.PI / 5 - Math.PI / 2
      c.lineTo(r * Math.cos(a), r * Math.sin(a))
    }
    c.closePath()
    c.lineJoin = 'round'
    c.strokeStyle = '#501937'
    c.lineWidth = 7
    c.stroke()
    c.fillStyle = i === 0 ? '#ff7b32' : '#ffb318'
    c.fill()
    c.scale(.72, .72)
    c.fillStyle = i === 0 ? '#ffcf49' : '#fff69a'
    c.fill()
    c.fillStyle = 'white'
    c.fillRect(-6, -7, 7, 7)
    c.restore()
    const p = (time / 15 + i * .37) % 1
    c.save()
    c.globalAlpha *= strength * Math.sin(Math.PI * p)
    c.translate(Math.cos(angle - p) * (spread + 27 * p), y - 47 * p)
    c.fillStyle = '#fff7ab'
    c.fillRect(-2, -10, 4, 20)
    c.fillRect(-8, -2, 16, 4)
    c.restore()
  }
  c.restore()
}

/** A tapered crescent sweeps through the jab or kick, then sheds small speed lines. */
export function drawSwing(c: Paint, f: Fighter, age: number) {
  const atk = f.attack
  if (!atk || age <= 0 || atk.animation.effect || atk.animation.overlay || atk.kind === 'special') return
  const kick = atk.kind === 'kick'
  const light = atk.kind === 'light'
  const p = age / (light ? 9 : 13)
  if (p >= 1) return
  const reach = atk.hitbox.x + atk.hitbox.width / 2
  const height = atk.hitbox.y + atk.hitbox.height / 2
  const lead = Math.min(1, p * 2.1)
  const tail = clamp((p - .35) / .65)
  const bend = kick ? 112 : light ? 23 : -83
  const band = light ? 10 : 22
  c.save()
  c.scale(f.facing, 1)
  c.translate(0, -height)
  c.globalAlpha *= .88 * Math.sin(Math.PI * p)
  for (let j = 0; j < 3; j++) {
    c.beginPath()
    const offset = (j - 1) * (light ? 12 : 21)
    for (let i = 0; i <= 16; i++) {
      const u = 1 - Math.abs(1 - i / 8)
      const t = tail + (lead - tail) * u
      const x = reach * (.32 + .75 * t) - (j === 1 ? 0 : 19)
      const y = offset + bend * ((1 - t) ** 2 - .18 * t)
      c.lineTo(x, y + (i > 8 ? -1 : 1) * Math.sin(u * Math.PI) * band * (j === 1 ? .57 : .13))
    }
    c.closePath()
    c.fillStyle = j === 1 ? '#fffcec' : f.def.special.vfxColor ?? '#ffcd31'
    c.fill()
  }
  c.restore()
}

// A pulsing core with a coloured outer stroke. All paths are in the current transform.
function discharge(c: Paint, color: string, w: number) {
  const a = c.globalAlpha
  c.strokeStyle = color
  c.globalAlpha = a * .28
  c.lineWidth = w * 2.7
  c.stroke()
  c.globalAlpha = a
  c.lineWidth = w
  c.stroke()
  c.strokeStyle = '#fffef3'
  c.lineWidth = w * .34
  c.stroke()
}

/** Branches fork off the actual bolt points and die out before the next pulse. */
export function drawBolts(c: Paint, fx: FighterFx, time: number, glow: HTMLCanvasElement) {
  const b = fx.bolts
  const last = (BOLT_POINTS - 1) * 2
  const span = b[last]! - b[0]!
  if (Math.abs(span) < 1) return
  c.save()
  c.lineJoin = 'bevel'
  c.lineCap = 'round'
  const power = fx.boltAlpha
  for (let k = 0; k < BOLT_COUNT; k++) {
    const base = k * BOLT_POINTS * 2
    c.beginPath()
    for (let i = 0; i < BOLT_POINTS; i++) {
      const n = base + i * 2
      c.lineTo(b[n]!, floor - b[n + 1]!)
    }
    c.globalAlpha = power * (k ? .74 : 1)
    discharge(c, fx.boltColor, k ? 6 : 14 + 3 * Math.sin(time * .8))
    c.beginPath()
    for (let i = 3; i < BOLT_POINTS - 2; i += 5) {
      const n = base + i * 2
      const x = b[n]!
      const y = floor - b[n + 1]!
      const lift = (i % 2 ? 1 : -1) * (32 + 28 * Math.sin(time * .55 + i + k * 3))
      c.moveTo(x, y)
      c.lineTo(x + span * .045, y + lift)
      c.lineTo(x + span * .028, y + lift * .87)
      c.lineTo(x + span * .113, y + lift * 1.7)
    }
    discharge(c, fx.boltColor, 3.6)
  }
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = power * .58
  for (let j = 0; j < 4; j++) {
    const p = (time * .098 + j / 4) % 1
    const x = b[0]! + span * p
    const y = floor - b[1]!
    const d = 28 + 43 * p
    c.drawImage(glow, x - d, y - d, 2 * d, 2 * d)
  }
  c.restore()
}

/** Smaller discharges crawl from the contact point around the moving victim. */
export function drawShock(c: Paint, age: number, color: string, height: number) {
  if (age >= 25) return
  c.save()
  c.lineJoin = 'bevel'
  c.globalAlpha *= clamp((25 - age) / 10) * .9
  for (let i = 0; i < 3; i++) {
    const a = age * .28 + i * TAU / 3
    c.beginPath()
    for (let j = 0; j < 11; j++) {
      const phase = a + j * .14
      const r = 1 + .21 * Math.sin(j * 13.72 + age * .87 + i * 31)
      c.lineTo(115 * r * Math.cos(phase), height * (.48 * r * Math.sin(phase) - .49))
    }
    discharge(c, color, 5)
  }
  c.restore()
}
