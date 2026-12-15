import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { loadAtlas } from '../src/game/assets/atlas'
import { prepareFighterArt, glowSprite } from '../src/game/render/fight-art'
import { Fighter } from '../src/game/combat/fighter'
import { FIGHTERS } from '../src/game/fighters/registry'
import { drawFinalBurst, drawFinalTitle, drawTiles } from '../src/game/render/fatality'
import { BREAK_TICK, END_TICK } from '../src/game/rounds/fatality'

afterEach(() => vi.unstubAllGlobals())

it('reuses countdown art for all ten finishers without loading images or painting text during KO', async () => {
  const requests: string[] = []
  class ImageStub {
    onload?: () => void
    set src(url: string) { requests.push(url); this.onload?.() }
    async decode() {}
  }
  vi.stubGlobal('Image', ImageStub)
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true, json: () => JSON.parse(readFileSync('public/' + url.slice(url.indexOf('assets/')), 'utf8')),
  }))
  const noop = () => {}
  const text = vi.fn()
  const drawImage = vi.fn()
  const ctx = {
    translate: noop, rotate: noop, scale: noop, transform: noop, save: noop, restore: noop,
    stroke: noop, strokeRect: noop, fill: noop, fillRect: noop, beginPath: noop, arc: noop,
    closePath: noop, moveTo: noop, lineTo: noop, drawImage, fillText: text, strokeText: text,
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }), globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D
  const createElement = vi.fn(() => ({ getContext: () => ctx }))
  vi.stubGlobal('document', { createElement, fonts: { load: async () => [] } })
  for (const def of FIGHTERS) {
    const art = prepareFighterArt(def)
    const atlas = await loadAtlas(def.assetDir)
    const icon = art.icons.get(def.special.animation.effect!.style)
    expect(art.intro && art.finish && art.nameArt && icon).toBeDefined()
    expect(requests.some(url => url.endsWith('/' + def.assetDir + '/portrait-' + def.portraits.ko + '.webp'))).toBe(true)
    const hero = new Fighter(def, 0)
    const target = new Fighter(def, 1)
    const ko = def.animations.ko
    const frame = atlas.rows[ko.row - 1]![ko.frames.at(-1)!]!
    const before = requests.length
    text.mockClear()
    createElement.mockClear()
    for (const move of [...Object.values(def.attacks), def.special]) {
      const effect = move.animation.effect
      glowSprite(move.vfxColor ?? effect?.color ?? '#ffd21f')
      if (effect) expect(art.icons.has(effect.style)).toBe(true)
    }
    drawImage.mockClear()
    expect(prepareFighterArt(def)).toBe(art)
    for (let t = 0; t < END_TICK; t += .5) {
      drawFinalTitle(ctx, t, hero, false, art)
      drawFinalBurst(ctx, t, hero, target, false, art)
      if (t >= BREAK_TICK) drawTiles(ctx, atlas.image, frame, t, '#fff')
    }
    const images = new Set(drawImage.mock.calls.map(args => args[0]))
    for (const image of [art.intro, art.finish, icon, atlas.image]) expect(images.has(image)).toBe(true)
    expect(requests).toHaveLength(before)
    expect(createElement).not.toHaveBeenCalled()
    expect(text).not.toHaveBeenCalled()
  }
})
