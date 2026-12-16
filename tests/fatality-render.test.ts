import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { loadAtlas } from '../src/game/assets/atlas'
import { prepareFighterArt, glowSprite } from '../src/game/render/fight-art'
import { Fighter } from '../src/game/combat/fighter'
import { drawStrike, strikePose } from '../src/game/render/strike-rig'
import { drawStars } from '../src/game/render/motion-effects'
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
    translate: noop, rotate: noop, scale: noop, transform: noop, save: noop, restore: noop, clip: noop,
    stroke: noop, strokeRect: noop, fill: noop, fillRect: noop, beginPath: noop, arc: noop,
    closePath: noop, moveTo: noop, lineTo: noop, quadraticCurveTo: noop, drawImage, fillText: text, strokeText: text,
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }), globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D
  const createElement = vi.fn(() => ({ getContext: () => ctx }))
  vi.stubGlobal('document', { createElement, fonts: { load: async () => [] } })
  const warmed = FIGHTERS.map(def => prepareFighterArt(def))
  await Promise.all(FIGHTERS.map(def => loadAtlas(def.assetDir)))
  const requestCount = requests.length
  for (const def of FIGHTERS) {
    const art = prepareFighterArt(def)
    expect(art).toBe(warmed[FIGHTERS.indexOf(def)])
    expect(requests).toHaveLength(requestCount)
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
    for (const move of [def.attacks.light, def.attacks.kick, def.attacks.airLight, def.attacks.airKick]) {
      hero.attack = move
      hero.stateFrame = 2
      expect(drawStrike(ctx, hero, atlas, 800, 900, .5)).toBe(true)
    }
    hero.attack = null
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

it('articulates each strike through windup, contact and recovery between simulation ticks', () => {
  for (const def of FIGHTERS) {
    const f = new Fighter(def, 0)
    for (const atk of [def.attacks.light, def.attacks.kick, def.attacks.airKick, def.attacks.airLight]) {
      f.attack = atk
      f.stateFrame = 1
      expect(strikePose(f, .1).upper).not.toBe(strikePose(f, .8).upper)
      f.stateFrame = atk.startupFrames
      const contact = strikePose(f, 0)
      expect(contact.extend).toBe(1)
      f.stateFrame += atk.activeFrames + Math.ceil(atk.recoveryFrames * .75)
      expect(strikePose(f, 0).extend).toBe(0)
      expect(strikePose(f, 0).lower).not.toBe(contact.lower)
    }
  }
})

it('moves stars around the head in depth and spins them on their own axes', () => {
  const translate = vi.fn()
  const rotate = vi.fn()
  const noop = () => {}
  const ctx = { translate, rotate, save: noop, restore: noop, beginPath: noop, ellipse: noop, scale: noop,
    lineTo: noop, closePath: noop, stroke: noop, fill: noop, fillRect: noop, globalAlpha: 1 } as unknown as CanvasRenderingContext2D
  for (const front of [false, true]) {
    translate.mockClear()
    rotate.mockClear()
    drawStars(ctx, 4, 1, front)
    expect(translate).toHaveBeenCalledTimes(4)
    const [x,y] = translate.mock.calls[0]!
    const angle = rotate.mock.calls[1]![0]
    drawStars(ctx, 5, 1, front)
    expect(translate.mock.calls[4]![0]).not.toBe(x)
    expect(translate.mock.calls[4]![1]).not.toBe(y)
    expect(rotate.mock.calls[4]![0]).not.toBe(angle)
  }
})
