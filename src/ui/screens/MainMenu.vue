<script setup lang="ts">
import { eventArt } from '@/game/assets/interface'
import { poster, trailer } from '@/game/assets/promo'
import { FIGHTERS } from '@/game/fighters/registry'
import { computed, ref } from 'vue'
import { audioManager } from '@/game/audio/audio-manager'
import { hasMenu } from '@/game/input/actions'
import type { GameMode } from '@/game/fight-session'
import { app, go, openOptions, statistics } from '../store'
import { useMenuInput } from '../use-menu-input'

interface Item {
  label: string
  run: () => void
}

function startMode(mode: GameMode): void {
  app.mode = mode
  go('select')
}

const leaders = ref(false)
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const playing = ref(false)
const eventArtFrame = import.meta.env.BASE_URL + 'assets/ui/location-frame.webp'
const clip = ref<HTMLVideoElement>()
const failed = ref(false)
function togglePreview() {
  const video = clip.value
  if (!video) return
  if (video.paused) void video.play().catch(() => { playing.value = false })
  else video.pause()
}
const ranking = computed(() => FIGHTERS.map(({ id, name }) => ({
  name, wins: statistics.value.fighters[id]?.wins ?? 0,
})).sort((a, b) => b.wins - a.wins))

const items: Item[] = [
  { label: 'Игрок против игрока', run: () => startMode('versus') },
  { label: 'Игрок против AI', run: () => startMode('ai') },
  { label: 'Онлайн', run: () => go('online') },
  { label: 'Управление', run: () => openOptions('controls') },
  { label: 'Таблица лидеров', run: () => { leaders.value = true } },
  { label: 'Настройки', run: () => openOptions('settings') },
]

const focus = ref(0)

function activate(i: number): void {
  focus.value = i
  audioManager.play('ui-confirm')
  items[i]?.run()
}

useMenuInput(({ any }) => {
  if (leaders.value) {
    if (hasMenu(any, 'back') || hasMenu(any, 'confirm')) leaders.value = false
    return
  }
  if (hasMenu(any, 'up')) {
    focus.value = (focus.value + items.length - 1) % items.length
    audioManager.play('ui-move')
  }
  if (hasMenu(any, 'down')) {
    focus.value = (focus.value + 1) % items.length
    audioManager.play('ui-move')
  }
  if (hasMenu(any, 'confirm')) activate(focus.value)
})
</script>

<template>
  <div class="screen dim menu" :class="{ home: !leaders }">
    <template v-if="!leaders">
      <img class="logo" :src="eventArt('brand')" alt="Event Fighter by Вэйаут" />
      <nav class="items">
        <button v-for="(item, i) in items" :key="item.label" class="btn comic"
          :class="{ focused: focus === i }" @mouseenter="focus = i" @click="activate(i)">
          {{ item.label }}
        </button>
      </nav>
      <div class="trailer">
        <div class="viewport">
          <video v-if="trailer && !failed" ref="clip" :src="trailer" :poster="poster" playsinline
            :autoplay="!reduceMotion" muted loop disablepictureinpicture aria-label="Лучшие моменты Event Fighter"
            @playing="playing = true" @pause="playing = false" @error="failed = true" />
          <img v-else :src="poster" alt="Event Fighter" />
        </div>
        <img class="border" :src="eventArtFrame" alt="" />
        <button v-if="trailer && !failed" class="playback" :aria-label="playing ? 'Пауза ролика' : 'Смотреть ролик'" @click="togglePreview">
          <svg viewBox="0 0 24 24" fill="currentColor"><path :d="playing ? 'M5 4h5v16H5zM14 4h5v16h-5z' : 'M5 3l15 9L5 21z'" /></svg>
        </button>
      </div>
    </template>
    <template v-else>
      <img class="leaders" :src="eventArt('leaders')" alt="Таблица лидеров" />
      <div class="ranking" :style="{ backgroundImage:'url(' + eventArt('board') + ')' }">
        <ol>
          <li v-for="row in ranking" :key="row.name"><span>{{ row.name }}</span><b>{{ row.wins }}</b></li>
        </ol>
      </div>
      <p class="stats">Победы бойцов на этом устройстве</p>
      <p class="history">Против AI · {{ statistics.vsAi.wins }} W / {{ statistics.vsAi.losses }} L
        &nbsp; Игрок 1 · {{ statistics.versus[0].wins }} W / {{ statistics.versus[0].losses }} L
        &nbsp; Игрок 2 · {{ statistics.versus[1].wins }} W / {{ statistics.versus[1].losses }} L</p>
      <button class="btn comic focused" @click="leaders = false">Назад</button>
    </template>
  </div>
</template>

<style scoped>
.menu::before { background:linear-gradient(90deg,#ffb40054,transparent 35% 65%,#ff006b65),linear-gradient(#13072ea8,#09041cd9) }
.home { align-items:flex-start; padding-left:4cqw }
.home::before { background:linear-gradient(90deg,#0e061dbc,#08032255 55%,#1303219e),linear-gradient(0deg,#0a0321b8,transparent 58%) }
.logo { position:relative; width:31cqw; margin:.8cqw 0 .75cqw -.5cqw }
.trailer { position:absolute; width:63cqw; height:42.25cqw; left:35.4cqw; top:50%; transform:translateY(-50%); pointer-events:none }
.viewport { position:absolute; inset:14.8% 8.95% 16.3% 8.8%; clip-path:polygon(2% 0,100% 0,98% 100%,0 100%); background:#090315 }
.viewport :is(video,img), .border { position:absolute; inset:0; width:100%; height:100% }
.viewport :is(video,img) { object-fit:cover }
.playback {
  position:absolute; bottom:22%; right:16%; display:grid; place-items:center;
  background:#08051dc9; color:white; width:3.3cqw; aspect-ratio:1; border-radius:50%;
  border:.14cqw solid #fff9; cursor:pointer; padding:.68cqw; pointer-events:auto;
}
.playback:is(:hover,:focus-visible) { color:var(--p1); border-color:currentColor }
.playback svg { width:100% }
.items { display:grid; gap:.63cqw }
.items .btn { width:30cqw; height:5cqw; font-size:1.04cqw }
.leaders { position:absolute; top:.4cqw; width:34cqw; z-index:1 }
.ranking { position:relative; margin-top:8.8cqw; width:66cqw; aspect-ratio:1686/933; background-size:contain }
ol { position:absolute; inset:42.5% 7.7% 10% 17.5%; list-style:none; margin:0; padding:0; display:grid;
  grid-template:repeat(5,1fr)/1fr 1fr; grid-auto-flow:column; column-gap:18% }
li { display:flex; align-items:center; justify-content:space-between; font-size:1.13cqw; text-transform:uppercase }
b,.stats { color:var(--p1) }
p { position:relative; font-size:.83cqw; margin:0 0 .95cqw }
.history { color:#eee; font-size:.72cqw }
</style>
