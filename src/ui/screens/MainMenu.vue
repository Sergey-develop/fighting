<script setup lang="ts">
import { eventArt } from '@/game/assets/interface'
import FighterPreview from '../components/FighterPreview.vue'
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
  <div class="screen dim menu">
    <template v-if="!leaders">
      <div v-for="(id, slot) in app.selection" :key="slot" class="wing" :class="{ right: slot }">
        <FighterPreview :fighter-id="id" pose="idle" :flip="!!slot" />
      </div>
      <img class="logo" :src="eventArt('brand')" alt="Event Fighter by Вэйаут" />
      <nav class="items">
        <button v-for="(item, i) in items" :key="item.label" class="btn comic"
          :class="{ focused: focus === i }" @mouseenter="focus = i" @click="activate(i)">
          {{ item.label }}
        </button>
      </nav>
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
.wing { position:absolute; width:35cqw; bottom:4.7cqw; height:41cqw; left:0 }
.wing.right { left:auto; right:0 }
.wing::before {
  content:''; position:absolute; inset:-5% 0 -7%; background:radial-gradient(ellipse at 50% 92%,#ffb30096,transparent 65%);
  mask-image:radial-gradient(#000 35%,transparent 36%); mask-size:.65cqw .65cqw;
}
.right::before { background:radial-gradient(ellipse at 50% 92%,#ff007baf,transparent 65%) }
.wing::after { content:''; position:absolute; inset:92% 18% -3%; background:radial-gradient(ellipse,#060314,transparent 68%) }
.preview { position:relative; z-index:1 }
.logo { position:relative; width:31cqw; margin:.8cqw 0 .75cqw }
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
