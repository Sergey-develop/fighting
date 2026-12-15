import { fighterAssetUrl, loadAtlas, type AtlasFrame } from '../assets/atlas'
import type { Fighter } from '../combat/fighter'
import { COMBAT_CONFIG } from '../core/config'
import { clamp } from '../core/types'
import type { FighterDefinition } from '../fighters/types'
import { BREAK_TICK, END_TICK } from '../rounds/fatality'
import { accent } from './skill-flight'

type Paint = CanvasRenderingContext2D
const TAU = Math.PI * 2
const { width, height, floorY } = COMBAT_CONFIG.arena
const unit = (value: number) => clamp(value, 0, 1)
const ease = (value: number) => 1 - (1 - unit(value)) ** 3

export interface FinaleArt {
  face: HTMLImageElement
  portraits: HTMLImageElement[]
  icon?: HTMLCanvasElement
  intro?: HTMLCanvasElement
  finish?: HTMLCanvasElement
}

// Keep only the current pair between the VS countdown and the arena.
const prepared = new Map<string, FinaleArt>()
const grids = new WeakMap<AtlasFrame, ReturnType<typeof tileGrid>>()

function preloadImage(def: FighterDefinition, file: string) {
  const image = new Image()
  image.decoding = 'async'
  image.src = fighterAssetUrl(def.assetDir, file)
  void image.decode?.().catch(() => {})
  return image
}

function sprite(w: number, h: number, paint: (ctx: Paint) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.translate(w / 2, h / 2)
  paint(ctx)
  return canvas
}

/** Start on VS. The renderer reuses the same work even if the intro is skipped. */
export function prepareFatality(def: FighterDefinition): FinaleArt {
  const cached = prepared.get(def.id)
  if (cached) {
    prepared.delete(def.id)
    prepared.set(def.id, cached)
    return cached
  }
  const art: FinaleArt = {
    face: preloadImage(def, 'face-' + def.portraits.select + '.webp'),
    portraits: [...new Set([def.portraits.hurt, def.portraits.ko])].map(i => preloadImage(def, 'portrait-' + i + '.webp')),
  }
  if (prepared.size >= 2) prepared.delete(prepared.keys().next().value!)
  prepared.set(def.id, art)
  const effect = def.special.animation.effect
  if (effect) art.icon = sprite(80, 80, c => {
    c.scale(1.25, 1.25)
    accent(c, effect.style, effect.color)
  })
  const label = 'FINISH HIM! FATALITY ' + def.name.toUpperCase()
  const fonts = document.fonts?.load('138px "Press Start 2P"', label)
  void Promise.resolve(fonts).catch(() => {}).then(() => {
    art.intro = sprite(1620, 240, c => paintBanner(c, false, def))
    art.finish = sprite(1620, 320, c => paintBanner(c, true, def))
  })
  // loadAtlas shares its promise with the VS fighter previews and fight session.
  void loadAtlas(def.assetDir).then(atlas => {
    const ko = def.animations.ko
    for (const index of ko.frames) {
      const pose = atlas.rows[ko.row - 1]?.[index]
      if (pose && !grids.has(pose)) grids.set(pose, tileGrid(pose))
    }
  }, () => { prepared.delete(def.id) })
  return art
}

function tileGrid(frame: AtlasFrame) {
  const tiles = []
  const side = Math.max(26, Math.ceil(Math.max(frame.w, frame.h) / 10))
  for (let y = 0; y < frame.h; y += side) {
    for (let x = 0; x < frame.w; x += side) {
      const w = Math.min(side, frame.w - x)
      const h = Math.min(side, frame.h - y)
      const seed = Math.sin(x * 13 + y * 31)
      const angle = Math.atan2(y - frame.h / 2, x - frame.w / 2) + seed * .55
      const r = 300 + seed * 160
      tiles.push({ x, y, w, h, seed, dx: r * Math.cos(angle), dy: r * Math.sin(angle) })
    }
  }
  return tiles
}

export function drawTiles(c: Paint, image: HTMLImageElement, frame: AtlasFrame, age: number, color: string) {
  const t = age - BREAK_TICK
  if (t >= 28) return
  let grid = grids.get(frame)
  if (!grid) grids.set(frame, grid = tileGrid(frame))
  for (const { x, y, w, h, seed, dx, dy } of grid) {
    const u = unit((t - (seed + 1) * 2) / 24)
    if (u >= 1) continue
    const r = ease(u)
    const size = 1 - u * u
    c.save()
    c.translate(x + w * .5 - frame.ax + r * dx, y + h * .5 - frame.ay + r * dy - 620 * u + 700 * u * u)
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

/** A contracting halo marks the KO target, then the winner's signature items scatter. */
export function drawFinalBurst(c: Paint, age: number, hero: Fighter, target: Fighter, reduced: boolean, art: FinaleArt) {
  if (age >= BREAK_TICK + 32 || reduced) return
  const effect = hero.def.special.animation.effect
  if (!effect) return
  const t = age - BREAK_TICK
  const col = effect.color
  const u = unit(t / 32)
  const r = t < 0 ? 48 + 300 * (-t / BREAK_TICK) : 48 + 495 * ease(u)
  c.save()
  c.translate(target.x, floorY - target.y - 165)
  c.globalAlpha = unit(age / 8) * (1 - u)
  for (let k = 0; k < 3; k++) {
    c.beginPath()
    const a = age * .2 + k * TAU / 3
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
      if (art.icon) c.drawImage(art.icon, -40, -40)
      else accent(c, effect.style, col)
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

export function drawFinalTitle(c: Paint, t: number, hero: Fighter, reduced: boolean, art: FinaleArt) {
  if (t >= END_TICK) return
  const finish = t >= BREAK_TICK
  const beat = finish ? t - BREAK_TICK : t
  const fade = unit(((finish ? END_TICK : BREAK_TICK) - t) / 6)
  c.save()
  c.globalAlpha = fade * unit((beat + 1) / 3)
  c.translate(width / 2, height * .32)
  c.transform(1, -.042, -.18, 1, 0, 0)
  const zoom = reduced ? 1 : finish ? 1 + .68 * (1 - ease(beat / 6)) : .72 + .28 * ease(beat / 5)
  c.scale(zoom, zoom)
  const image = finish ? art.finish : art.intro
  if (image) c.drawImage(image, -image.width / 2, -image.height / 2)
  else paintBanner(c, finish, hero.def)
  c.restore()
}

function paintBanner(c: Paint, finish: boolean, def: FighterDefinition) {
  const color = def.special.vfxColor ?? '#ffd21f'
  const title = finish ? 'FATALITY' : 'FINISH HIM!'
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
    const name = def.name.toUpperCase()
    c.strokeStyle = '#090626'
    c.lineWidth = 16
    c.strokeText(name, 0, 125)
    c.fillStyle = color
    c.fillText(name, 0, 125)
  }
}
