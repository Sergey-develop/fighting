import { uiBase } from './interface'

export const poster = uiBase + 'event/promo.jpg'
export let trailer = ''
let cover: HTMLImageElement

/** Cache the whole loop before the menu opens. A failed video must never block playing. */
export async function prepareTrailer() {
  cover = new Image()
  cover.src = poster
  const loaded = cover.decode().catch(() => undefined)
  try {
    const response = await fetch(uiBase + 'event/promo.mp4')
    if (response.ok) trailer = URL.createObjectURL(await response.blob())
  } catch { /* use the still frame offline */ }
  await loaded
}
