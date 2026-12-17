import '@fontsource/press-start-2p/400.css'
import '@fontsource/russo-one/cyrillic-400.css'
import '@fontsource/russo-one/latin-400.css'
import './ui/theme.css'
import { createApp } from 'vue'
import App from './App.vue'
import { audioManager } from './game/audio/audio-manager'
import { inputManager } from './game/input/input-manager'

import { preload } from './game/assets/preload'
// browsers only allow audio after a user gesture
const unlock = (): void => audioManager.unlock()
window.addEventListener('pointerdown', unlock)
window.addEventListener('keydown', unlock)

// hover sound for every clickable element (played once per element entered)
const HOVERABLE = 'button, [role="button"]'
let hovered: Element | null = null
document.addEventListener('pointerover', (e) => {
  const target = e.target instanceof Element ? e.target.closest(HOVERABLE) : null
  if (target === hovered) return
  hovered = target
  if (!target || (target instanceof HTMLButtonElement && target.disabled)) return
  audioManager.play('ui-move')
})

async function start() {
  const boot = document.querySelector<HTMLElement>('#boot')!
  const output = boot.querySelector('output')!
  const retry = boot.querySelector('button')!
  retry.onclick = () => location.reload()
  try {
    await preload(percent => {
      boot.style.setProperty('--rest', (100 - percent) + '%')
      output.value = percent + '%'
    })
    await new Promise(requestAnimationFrame)
    inputManager.attach()
    createApp(App).mount('#app')
    boot.remove()
  } catch (e) {
    console.error(e)
    boot.querySelector('span')!.textContent = 'Ошибка загрузки'
    retry.hidden = false
  }
}
void start()
