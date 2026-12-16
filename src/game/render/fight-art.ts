import { fighterAssetUrl } from '../assets/atlas'
import type { EffectStyle, FighterDefinition } from '../fighters/types'
import { paintBanner, prepareTiles } from './fatality'
import { accent } from './skill-flight'
import { paintSkillName } from './super-art'

type Paint = CanvasRenderingContext2D

export interface FighterArt {
  face: HTMLImageElement
  portraits: HTMLImageElement[]
  icons: Map<EffectStyle, HTMLCanvasElement>
  nameArt?: HTMLCanvasElement
  intro?: HTMLCanvasElement
  finish?: HTMLCanvasElement
}

// The entire roster stays warm across selection, rematches and gallery replays.
const ready = new WeakMap<FighterArt, Promise<unknown>>()
const prepared = new Map<string, FighterArt>()
function preloadImage(def: FighterDefinition, file: string) {
  const image = new Image()
  image.decoding = 'async'
  image.src = fighterAssetUrl(def.assetDir, file)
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

export async function warmFighter(def: FighterDefinition) {
  const art = prepareFighterArt(def)
  await Promise.all([ready.get(art), ...[art.face, ...art.portraits].map(image => image.decode())])
}

export function prepareFighterArt(def: FighterDefinition): FighterArt {
  const cached = prepared.get(def.id)
  if (cached) return cached
  const art: FighterArt = {
    icons: new Map(),
    face: preloadImage(def, 'face-' + def.portraits.select + '.webp'),
    portraits: [...new Set([def.portraits.normal, def.portraits.hurt, def.portraits.ko])].map(i => preloadImage(def, 'portrait-' + i + '.webp')),
  }
  prepared.set(def.id, art)
  for (const move of [...Object.values(def.attacks), def.special]) {
    const effect = move.animation.effect
    glowSprite(move.vfxColor ?? effect?.color ?? '#ffd21f')
    if (!effect) continue
    glowSprite(effect.color)
    if (art.icons.has(effect.style)) continue
    const icon = sprite(80, 80, c => {
      c.scale(1.25, 1.25)
      accent(c, effect.style, effect.color)
    })
    if (icon) art.icons.set(effect.style, icon)
  }
  const label = ('FINISH HIM! FATALITY ' + def.name + ' ' + def.special.name).toUpperCase()
  const fonts = document.fonts?.load('138px "Press Start 2P"', label)
  const banners = Promise.resolve(fonts).catch(() => {}).then(() => {
    art.nameArt = sprite(900, 112, c => paintSkillName(c, def))
    art.intro = sprite(1620, 240, c => paintBanner(c, false, def))
    art.finish = sprite(1620, 320, c => paintBanner(c, true, def))
  })
  ready.set(art, Promise.all([banners, prepareTiles(def)]))
  return art
}

/** Cached soft glow sprites, one per colour (no gradients built per frame). */
const glows = new Map<string, HTMLCanvasElement>()

export function glowSprite(color: string): HTMLCanvasElement {
  let c = glows.get(color)
  if (!c) {
    c = document.createElement('canvas')
    c.width = c.height = 256
    const g = c.getContext('2d')
    if (g) {
      const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128)
      grad.addColorStop(0, color)
      grad.addColorStop(0.35, color)
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      g.globalAlpha = 0.9
      g.fillStyle = grad
      g.fillRect(0, 0, 256, 256)
    }
    glows.set(color, c)
  }
  return c
}
