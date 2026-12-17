import { loadAtlas, warmBackground } from './atlas'
import { loadPreview } from './preview'
import { prepareTrailer } from './promo'
import { audioManager } from '../audio/audio-manager'
import { FIGHTERS } from '../fighters/registry'
import { LOCATIONS } from '../locations/locations'
import { warmFighter } from '../render/fight-art'
import { eventArt, uiBase as base, warmArt } from './interface'

const sprites = [
  'btn', 'location-frame', 'name-plate-p1', 'name-plate-p2', 'select-panel-p1', 'select-panel-p2',
  'slot-frame', 'slot-frame-active',
  ...Array.from({ length: 10 }, (_, n) => 'digits/' + n),
].map(name => base + name + '.webp')
const eventSprites = `active brand charge1 charge2 choose-arena chosen1 chosen2 count darktext lighttext divider fatal1 fatal2
  fatality1 fatality2 fight fist1 fist2 lose normal pad1 pad2 pause pick player1 player2 result1 result2
  slug1 slug2 victory win1 win2 board leaders guide-start guide-pad guide-flash guide-fatality`.split(/\s+/).map(eventArt)

// Limit concurrent image decodes, especially on phones. Progress measures completed work.
async function pool<T>(items: readonly T[], limit: number, run: (item: T) => Promise<void>) {
  const queue = items.values()
  await Promise.all(Array.from({ length: limit }, async () => {
    for (const item of queue) await run(item)
  }))
}

export async function preload(report: (percent: number) => void) {
  const images = [...sprites, ...eventSprites]
  const scenes = LOCATIONS.flatMap(l => l.image ? [l.image] : [])
  const total = images.length + scenes.length * 4 + FIGHTERS.length * 10 + 40
  let done = 0
  const advance = (n: number) => report(Math.floor(100 * (done += n) / total))
  const fonts = document.fonts.load('24px "Press Start 2P"', 'AaЯяЁё0123!←↑↓→·—×')
  await Promise.all([
    fonts,
    document.fonts.load('24px "Russo One"', 'АБВABC'),
    prepareTrailer().then(() => advance(20)),
    audioManager.preload(FIGHTERS.map(def => def.id)).then(() => advance(19)),
    import('mqtt').then(() => advance(1)),
    pool(images, 5, async url => {
      await warmArt(url)
      advance(1)
    }),
    pool(scenes, 2, async url => {
      await warmBackground(url)
      advance(4)
    }),
    pool(FIGHTERS, 2, async def => {
      await Promise.all([loadAtlas(def.assetDir), loadPreview(def), fonts])
      advance(7)
      await warmFighter(def)
      advance(3)
    }),
  ])
}
