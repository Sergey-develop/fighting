import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import type { SpriteAtlas } from '../src/game/assets/atlas'
import { createSpriteSelection, selectSprite } from '../src/game/combat/animation'
import { Fighter } from '../src/game/combat/fighter'
import { getFighter } from '../src/game/fighters/registry'
import { drawCreatorVictory } from '../src/game/render/creator-victory'

const creator = getFighter('creator')
const win = creator.animations.win
const atlas: SpriteAtlas = {
  rows: JSON.parse(readFileSync('public/assets/fighters/creator/atlas.json', 'utf8')).rows,
  image: {} as HTMLImageElement,
  portraitUrls: [],
}

function render(tick: number, reduced = false) {
  const noop = () => {}
  const ctx = {
    globalAlpha: 1, save: noop, restore: noop, scale: noop, translate: noop,
    beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, stroke: noop,
    rotate: vi.fn(), clip: vi.fn(), fill: vi.fn(), drawImage: vi.fn(),
  }
  drawCreatorVictory(ctx as unknown as CanvasRenderingContext2D, atlas, win, tick, reduced)
  return ctx
}

it('masks the painted bolts and animates a single burst that clears in the held WIN pose', () => {
  const fighter = new Fighter(creator, 0)
  fighter.setState('WIN')
  const sprite = createSpriteSelection()
  const early = render(41)
  const late = render(49)
  expect(early.clip).toHaveBeenCalledOnce()
  expect(early.fill).toHaveBeenCalled()
  expect(late.rotate.mock.calls).not.toEqual(early.rotate.mock.calls)
  for (const tick of [54, 100, 5000]) {
    fighter.stateFrame = tick
    expect(selectSprite(fighter, sprite).frame).toBe(3)
    const settled = render(tick)
    expect(settled.fill).not.toHaveBeenCalled()
    expect(settled.drawImage).toHaveBeenCalledTimes(2)
  }
  expect(render(60).rotate.mock.calls).not.toEqual(render(92).rotate.mock.calls)
})

it('uses a clean pose without a flash when reduced motion is enabled', () => {
  const ctx = render(42, true)
  const pose = atlas.rows[win.row - 1]![3]!
  expect(ctx.drawImage.mock.calls[0]?.slice(1, 5)).toEqual([pose.x, pose.y, pose.w, pose.h])
  expect(ctx.fill).not.toHaveBeenCalled()
})
