import type { AtlasFrame } from '../assets/atlas'
import type { Fighter } from '../combat/fighter'
import { arcHeight, flightProgress, tipDistance } from '../combat/flight'
import type { AnimationEffect, AttackDefinition, EffectStyle } from '../fighters/types'

const TAU = Math.PI * 2

/** Hand-drawn accents travel independently of the painted spray. Local +x points forward. */
export function accent(ctx: CanvasRenderingContext2D, style: EffectStyle, color: string): void {
  ctx.fillStyle = '#211329'
  ctx.strokeStyle = '#211329'
  ctx.lineWidth = 3
  switch (style) {
    case 'letters':
    case 'invoices':
      ctx.fillRect(-18, -12, 36, 24)
      ctx.fillStyle = style === 'invoices' ? '#ffe178' : '#fff3d4'
      ctx.fillRect(-16, -10, 32, 20)
      ctx.beginPath()
      ctx.moveTo(-16, -10)
      ctx.lineTo(0, 3)
      ctx.lineTo(16, -10)
      ctx.stroke()
      ctx.fillStyle = '#ff453b'
      ctx.fillRect(-4, -2, 8, 8)
      break
    case 'laugh':
      ctx.beginPath()
      ctx.arc(0, 0, 17, 0, TAU)
      ctx.fillStyle = '#ffda27'
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#341528'
      ctx.fillRect(-9, -8, 5, 6)
      ctx.fillRect(4, -8, 5, 6)
      ctx.beginPath()
      ctx.arc(0, 1, 10, 0, Math.PI)
      ctx.fill()
      ctx.fillStyle = '#ff5b56'
      ctx.fillRect(-4, 6, 8, 4)
      break
    case 'radios':
      ctx.fillRect(-9, -14, 18, 30)
      ctx.fillRect(3, -27, 4, 15)
      ctx.fillStyle = '#ffce42'
      ctx.fillRect(-6, -10, 12, 7)
      ctx.fillStyle = '#9b7a46'
      for (let y = 0; y < 12; y += 4) ctx.fillRect(-5, y, 10, 2)
      break
    case 'ideas':
      ctx.beginPath()
      ctx.arc(0, -6, 14, 0, TAU)
      ctx.fillStyle = '#ffef63'
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#fff'
      ctx.fillRect(-8, -14, 6, 6)
      ctx.fillStyle = '#32183e'
      ctx.fillRect(-8, 7, 16, 11)
      ctx.fillStyle = '#d6beff'
      ctx.fillRect(-6, 10, 12, 3)
      break
    case 'money':
      ctx.fillStyle = '#ffb500'
      ctx.strokeStyle = '#713815'
      ctx.beginPath()
      ctx.arc(0, 0, 16, 0, TAU)
      ctx.fill()
      ctx.stroke()
      ctx.strokeStyle = '#fffaa3'
      ctx.beginPath()
      ctx.arc(0, 0, 11, 0, TAU)
      ctx.stroke()
      ctx.fillStyle = '#fffaa3'
      ctx.fillRect(-2, -6, 4, 12)
      break
    case 'burger':
    case 'feast':
      ctx.beginPath()
      ctx.arc(0, 0, 16, Math.PI, TAU)
      ctx.fillStyle = '#ffad42'
      ctx.fill()
      ctx.stroke()
      ctx.fillRect(-15, 5, 30, 7)
      ctx.strokeRect(-15, 5, 30, 7)
      ctx.fillStyle = '#76c538'
      ctx.fillRect(-17, -2, 34, 5)
      ctx.fillStyle = '#773427'
      ctx.fillRect(-16, 3, 32, 5)
      break
    default:
      ctx.fillStyle = color
      ctx.fillRect(-4, -12, 8, 24)
      ctx.fillStyle = '#fff'
      ctx.fillRect(-11, -3, 22, 6)
  }
}

function stream(ctx: CanvasRenderingContext2D, e: AnimationEffect, span: number, time: number, icon?: HTMLCanvasElement): void {
  const sound = e.style === 'sound'
  const electric = e.style === 'lightning'
  if (span < 18 || e.style === 'money') return
  const count = sound ? 5 : electric ? 3 : 9
  for (let i = 0; i < count; i++) {
    const u = (time / (electric ? 8 : 15) + i / count) % 1
    const radius = (20 + 124 * u) * Math.min(1, span / 260)
    ctx.save()
    ctx.globalAlpha *= Math.min(1, u * 6, (1 - u) * 5)
    ctx.translate(span * u, 0)
    if (sound || electric) {
      ctx.globalCompositeOperation = 'lighter'
      ctx.beginPath()
      ctx.ellipse(0, 0, radius * .32, radius, 0, -1.92, 1.92)
      ctx.strokeStyle = e.color
      ctx.lineWidth = 9
      ctx.stroke()
      ctx.lineWidth = 3
      ctx.strokeStyle = '#fff'
      ctx.stroke()
    } else {
      const offset = Math.sin(i * 2.4 + u * 3.1) * radius
      ctx.translate(0, offset)
      ctx.fillStyle = e.color
      ctx.fillRect(-Math.min(52, span * u), -2, Math.min(52, span * u), 4)
      ctx.rotate(Math.sin(i * 3.8 + time * .24) * .75)
      const scale = .43 + u * .85
      ctx.scale(scale, scale)
      if (icon) ctx.drawImage(icon, -32, -32, 64, 64)
      else accent(ctx, e.style, e.color)
    }
    ctx.restore()
  }
}

/** Draw the launched portion of an atlas frame. The body is clipped separately
 * by the renderer so the throw, flight and impact never move the fighter. */
export function drawFlight(
  ctx: CanvasRenderingContext2D, image: HTMLImageElement, frame: AtlasFrame,
  f: Fighter, atk: AttackDefinition, e: AnimationEffect, cut: number,
  time: number, fade: number, glow: HTMLCanvasElement, icon?: HTMLCanvasElement,
): void {
  const width = frame.w - cut
  if (width <= 0 || fade <= 0) return
  const scale = f.def.spriteScale
  const u = flightProgress(f, atk, e)
  if (u <= 0) return
  const tip = tipDistance(f, atk, e) / scale
  const x = cut - frame.ax
  const span = Math.max(1, tip - x)
  const y = e.originY - frame.ay
  const projectile = e.flight?.width
  // Several release poses plant the lead foot past the hand's x coordinate.
  // Put that corner back on the ground before transforming the spray.
  const toe = Math.min(width, e.style === 'money' ? 46 : e.style === 'radios' || e.style === 'confetti' ? 32 : 0)
  const shoeY = frame.ay - 55
  if (toe) {
    ctx.drawImage(image, frame.x + cut, frame.y + shoeY, toe, frame.h - shoeY,
      x, -55, toe, frame.h - shoeY)
  }
  ctx.save()
  ctx.translate(x, -e.originY)
  ctx.globalAlpha *= fade
  if (projectile) {
    const obj = Math.min(width, projectile + (e.style === 'pen' ? 85 : 12))
    const cy = -arcHeight(f, atk, e) / scale
    const cx = span - projectile / 2
    const rotation = e.style === 'burger' ? u * TAU : e.style === 'coffee' ? u * 3.6 - 2
      : e.style === 'speaker' ? (u - .5) * 1.7 : (u - .5) * .42
    // Echoes follow earlier positions on the flight path.
    for (let j = 3; j > 0; j--) {
      const v = u - j * .09
      if (v <= 0) continue
      ctx.save()
      ctx.globalAlpha *= (4 - j) * .085
      ctx.translate(span * v / u - projectile / 2, -4 * (e.flight?.arc ?? 0) * v * (1 - v) / scale)
      ctx.rotate(rotation - j * (e.style === 'burger' ? .56 : .14))
      ctx.drawImage(image, frame.x + frame.w - obj, frame.y, obj, frame.h, projectile / 2 - obj, y, obj, frame.h)
      ctx.restore()
    }
    // A curved ribbon follows the object along the same parabola as collision.
    for (let line = -1; line <= 1; line++) {
      ctx.beginPath()
      for (let j = 0; j <= 8; j++) {
        const v = Math.max(0, u - j * .045)
        const height = 4 * (e.flight?.arc ?? 0) * v * (1 - v)
        ctx.lineTo(span * v / u, -height / scale + line * (15 - j))
      }
      ctx.strokeStyle = line ? e.color : '#fff6b8'
      ctx.lineWidth = line ? 3 : 6
      ctx.stroke()
    }
    ctx.translate(cx, cy)
    ctx.rotate(rotation)
    ctx.drawImage(glow, -88, -88, 176, 176)
    ctx.drawImage(image, frame.x + frame.w - obj, frame.y, obj, frame.h, projectile / 2 - obj, y, obj, frame.h)
  } else {
    ctx.save()
    // Keep the painted edges on either side of the emitter vertically aligned.
    ctx.scale(span / width, 1)
    if (toe) {
      ctx.beginPath()
      ctx.rect(0, y, width, frame.h)
      ctx.rect(0, y + shoeY, toe, frame.h - shoeY)
      ctx.clip('evenodd')
    }
    if (fade < 1) {
      // Feather the fade at the hand where the aura crosses the cut.
      const step = Math.min(12, Math.floor(width / 9))
      const start = step * 8
      const alpha = ctx.globalAlpha / fade
      for (let i = 0; i < 8 && step; i++) {
        ctx.globalAlpha = alpha * (1 - (1 - fade) * i / 8)
        ctx.drawImage(image, frame.x + cut + step * i, frame.y, step, frame.h, step * i, y, step, frame.h)
      }
      ctx.globalAlpha = alpha * fade
      ctx.drawImage(image, frame.x + cut + start, frame.y, width - start, frame.h, start, y, width - start, frame.h)
    } else {
      ctx.drawImage(image, frame.x + cut, frame.y, width, frame.h, 0, y, width, frame.h)
    }
    ctx.restore()
    stream(ctx, e, span, time, icon)
    ctx.globalCompositeOperation = 'lighter'
    const sweep = (time % 12) / 12
    const intensity = ctx.globalAlpha
    ctx.globalAlpha *= .5 * Math.sin(sweep * Math.PI)
    ctx.drawImage(glow, sweep * span - 75, -104, 150, 208)
    ctx.globalAlpha = intensity
    ctx.drawImage(glow, span - 110, -110, 220, 220)
  }
  ctx.restore()
}
