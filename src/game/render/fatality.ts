import type { AtlasFrame } from '../assets/atlas'
import type { Fighter } from '../combat/fighter'
import { COMBAT_CONFIG } from '../core/config'
import { clamp } from '../core/types'
import { BREAK_TICK, END_TICK, type Fatality } from '../rounds/fatality'
import { accent } from './skill-flight'

type Paint = CanvasRenderingContext2D
const TAU = Math.PI * 2
const { width, height, floorY } = COMBAT_CONFIG.arena
const unit = (value: number) => clamp(value, 0, 1)
const ease = (value: number) => 1 - (1 - unit(value)) ** 3

/** Split the current atlas pose into tumbling arcade tiles in the fighter's local space. */
export function drawTiles(c: Paint, image: HTMLImageElement, frame: AtlasFrame, age: number, color: string) {
  const t = age - BREAK_TICK
  if (t >= 28) return
  const side = Math.max(26, Math.ceil(Math.max(frame.w, frame.h) / 16))
  for (let y = 0; y < frame.h; y += side) {
    for (let x = 0; x < frame.w; x += side) {
      const w = Math.min(side, frame.w - x)
      const h = Math.min(side, frame.h - y)
      const seed = Math.sin(x * 13 + y * 31)
      const u = unit((t - (seed + 1) * 2) / 24)
      const angle = Math.atan2(y - frame.h / 2, x - frame.w / 2) + seed * .55
      const r = ease(u) * (300 + seed * 160)
      const size = 1 - u * u
      c.save()
      c.translate(x + w * .5 - frame.ax + r * Math.cos(angle),
        y + h * .5 - frame.ay + r * Math.sin(angle) - 620 * u + 700 * u * u)
      c.rotate(seed * u * 7)
      c.scale(size, size)
      c.globalAlpha *= unit((1 - u) * 2)
      c.drawImage(image, frame.x + x, frame.y + y, w, h, -w / 2, -h / 2, w, h)
      if (u > .08) {
        c.globalAlpha *= Math.min(.95, u * 2)
        c.fillStyle = seed > .54 ? '#fff' : color
        c.fillRect(-w / 3, -h / 3, w * .66, h * .66)
      }
      c.restore()
    }
  }
}

/** A contracting halo marks the KO target, then the winner's signature items scatter. */
export function drawFinalBurst(c: Paint, scene: Fatality, hero: Fighter, target: Fighter, reduced: boolean) {
  if (scene.age >= END_TICK || reduced) return
  const effect = hero.def.special.animation.effect
  if (!effect) return
  const t = scene.age - BREAK_TICK
  const col = effect.color
  const u = unit(t / 32)
  const r = t < 0 ? 48 + 300 * (-t / BREAK_TICK) : 48 + 495 * ease(u)
  c.save()
  c.translate(target.x, floorY - target.y - 165)
  c.globalAlpha = unit(scene.age / 8) * (1 - u)
  for (let k = 0; k < 3; k++) {
    c.beginPath()
    const a = scene.age * .2 + k * TAU / 3
    c.arc(0, 0, r, a, a + 1.65)
    c.lineWidth = 19
    c.strokeStyle = col
    c.stroke()
    c.strokeStyle = '#fff'
    c.lineWidth = 5
    c.stroke()
  }
  for (let i = 0; i < 32; i++) {
    const a = i * 2.4 + (t < 0 ? t * .044 : .32 * u)
    const radius = r * (.58 + (i * 43 % 70) / 100)
    c.save()
    c.rotate(a)
    c.translate(radius, 0)
    c.fillStyle = i % 2 ? col : '#fff'
    c.beginPath()
    c.moveTo(-14, 0)
    c.lineTo(35 + i % 5 * 28, -5)
    c.lineTo(24, 5)
    c.fill()
    if (i % 2 === 0) {
      c.rotate(a + u * 7)
      c.scale(1.25, 1.25)
      accent(c, effect.style, col)
    }
    c.restore()
  }
  if (t >= 0 && t < 10) {
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = (1 - t / 10) ** 2
    c.rotate(-.16)
    c.fillStyle = col
    c.fillRect(-width, -28, width * 2, 56)
    c.fillStyle = 'white'
    c.fillRect(-width, -9, width * 2, 18)
  }
  c.restore()
}

export function drawFinalTitle(c: Paint, scene: Fatality, hero: Fighter, reduced: boolean) {
  const t = scene.age
  if (t >= END_TICK) return
  const finish = t >= BREAK_TICK
  const beat = finish ? t - BREAK_TICK : t
  const color = hero.def.special.vfxColor ?? '#ffd21f'
  const fade = unit(((finish ? END_TICK : BREAK_TICK) - t) / 6)
  const title = finish ? 'FATALITY' : 'FINISH HIM!'
  c.save()
  c.globalAlpha = fade * unit((beat + 1) / 3)
  c.translate(width / 2, height * .32)
  c.transform(1, -.042, -.18, 1, 0, 0)
  const zoom = reduced ? 1 : finish ? 1 + .68 * (1 - ease(beat / 6)) : .72 + .28 * ease(beat / 5)
  c.scale(zoom, zoom)
  c.fillStyle = '#10051ff2'
  c.beginPath()
  c.moveTo(-745, -86)
  c.lineTo(690, -105)
  c.lineTo(640, -55)
  c.lineTo(798, -62)
  c.lineTo(525, 80)
  c.lineTo(-682, 104)
  c.lineTo(-607, 48)
  c.lineTo(-785, 52)
  c.closePath()
  c.strokeStyle = finish ? '#ff275e' : color
  c.lineWidth = 8
  c.stroke()
  c.fill()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.font = (finish ? '138' : '101') + 'px "Press Start 2P", sans-serif'
  const paint = c.createLinearGradient(0, -72, 0, 70)
  paint.addColorStop(0, '#fff')
  paint.addColorStop(.4, finish ? '#ffe176' : '#fff')
  paint.addColorStop(.43, finish ? '#ff8050' : color)
  paint.addColorStop(1, finish ? '#ff124b' : color)
  c.strokeStyle = '#08031c'
  c.lineWidth = 24
  c.strokeText(title, 0, 12)
  c.fillStyle = '#a30651'
  c.fillText(title, 5, 15)
  c.fillStyle = paint
  c.fillText(title, 0, 4)
  if (finish) {
    c.font = '31px "Press Start 2P", sans-serif'
    const name = hero.def.name.toUpperCase()
    c.strokeStyle = '#090626'
    c.lineWidth = 16
    c.strokeText(name, 0, 125)
    c.fillStyle = color
    c.fillText(name, 0, 125)
  }
  c.restore()
}
