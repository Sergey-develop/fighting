import { loadAtlas, loadImage, type SpriteAtlas } from './atlas'
import type { FighterDefinition } from '../fighters/types'

const strips = import.meta.glob<string>('./previews/*.webp', { eager: true, query: '?url', import: 'default' })
const previews = new Map<string, Promise<SpriteAtlas>>()

/** Small idle strips have a shared foot anchor. The full atlas is only needed after confirmation. */
export function loadPreview(def: FighterDefinition): Promise<SpriteAtlas> {
  const cached = previews.get(def.assetDir)
  if (cached) return cached
  const url = strips['./previews/' + def.assetDir + '.webp']
  if (!url) return loadAtlas(def.assetDir)
  const task = loadImage(url).then(image => {
    const n = def.animations.idle.frames.length
    const w = image.naturalWidth / n
    const h = image.naturalHeight
    const row = Array.from({ length: n }, (_, i) => ({ x: i * w, y: 0, w, h, ax: w / 2, ay: h }))
    return { image, rows: [row], portraitUrls: [] }
  })
  previews.set(def.assetDir, task)
  task.catch(() => previews.delete(def.assetDir))
  return task
}

export function preparePreviews(fighters: readonly FighterDefinition[]) {
  for (const def of fighters) {
    if (strips['./previews/' + def.assetDir + '.webp']) void loadPreview(def).catch(() => {})
  }
}
