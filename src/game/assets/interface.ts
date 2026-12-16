import { loadImage } from './atlas'

export const uiBase = import.meta.env.BASE_URL + 'assets/ui/'
export const eventArt = (name: string) => uiBase + 'event/' + name + '.webp'
const art = new Map<string, HTMLImageElement>()
export const loadedArt = (name: string) => art.get(eventArt(name))
export async function warmArt(url: string) {
  art.set(url, await loadImage(url))
}
