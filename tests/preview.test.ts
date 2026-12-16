import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { loadPreview, preparePreviews } from '../src/game/assets/preview'
import { FIGHTERS } from '../src/game/fighters/registry'

afterEach(() => vi.unstubAllGlobals())

it('warms each selection strip once with no full atlas requests, even on rapid switches', async () => {
  const sources: string[] = []
  const decode = vi.fn(async () => {})
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('Image', class {
    naturalWidth = 0
    naturalHeight = 0
    decode = decode
    onload?: () => void
    set src(url: string) {
      sources.push(url)
      const data = readFileSync('src/game/assets/previews/' + url.split('/').pop())
      expect(data.toString('ascii', 12, 16)).toBe('VP8X')
      expect(data[20]! & 16).toBe(16) // transparent WebP
      this.naturalWidth = data.readUIntLE(24, 3) + 1
      this.naturalHeight = data.readUIntLE(27, 3) + 1
      this.onload?.()
    }
  })
  preparePreviews(FIGHTERS)
  preparePreviews([...FIGHTERS].reverse())
  for (const def of FIGHTERS) {
    const preview = await loadPreview(def)
    expect(await loadPreview(def)).toBe(preview)
    const anim = def.animations.idle
    const frames = preview.rows[anim.row - 1]!
    for (const frame of anim.frames) {
      const cell = frames[frame]!
      expect(cell.w).toBeGreaterThan(180)
      expect(cell.h).toBeGreaterThan(300)
      const width = 'naturalWidth' in preview.image ? preview.image.naturalWidth : preview.image.width
      expect(cell.x + cell.w).toBeLessThanOrEqual(width)
    }
  }
  expect(fetch).not.toHaveBeenCalled()
  expect(sources).toHaveLength(FIGHTERS.length)
  expect(decode).toHaveBeenCalledTimes(FIGHTERS.length)
})
