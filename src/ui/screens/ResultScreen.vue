<script setup lang="ts">
import { eventArt } from '@/game/assets/interface'
import { computed, ref } from 'vue'
import { fighterAssetUrl } from '@/game/assets/atlas'
import { audioManager } from '@/game/audio/audio-manager'
import { PLAYER_SLOTS, type PlayerSlot } from '@/game/core/types'
import { getFighter } from '@/game/fighters/registry'
import { hasMenu } from '@/game/input/actions'
import FighterPreview from '../components/FighterPreview.vue'
import PixelNumber from '../components/PixelNumber.vue'
import { net } from '@/game/net/connection'
import { app, go, leaveOnline, online, onlineBackToSelect, requestRematch, statistics } from '../store'
import { useMenuInput } from '../use-menu-input'
import RankingBoard from '../components/RankingBoard.vue'
import { players } from '../ranking'

const result = app.lastResult
const isOnline = app.mode === 'online'
const bonus = result && result.bossScore !== null ? {
  name: players.value[isOnline ? (result.winner === net.localSlot ? 0 : 1) : result.winner].name,
  points: result.bossScore,
} : undefined
const ranking = ref(!!bonus)
const labels: [string, string] = app.mode === 'ai' ? ['PLAYER 1', 'AI'] : ['PLAYER 1', 'PLAYER 2']
if (isOnline) labels[net.localSlot] += ' (ВЫ)'

function rematch(): void {
  if (isOnline) requestRematch()
  else go('versus')
}

const items = isOnline
  ? [
      { label: 'Реванш', run: rematch },
      { label: 'Выбор персонажа', run: onlineBackToSelect },
      { label: 'Выйти', run: leaveOnline },
    ]
  : [
      { label: 'Реванш', run: rematch },
      { label: 'Выбор персонажа', run: () => go('select') },
      { label: 'Главное меню', run: () => go('menu') },
    ]

/** online: who already asked for the rematch */
const rematchNote = computed(() => {
  if (!isOnline) return ''
  if (online.status !== 'connected') return online.error || 'Соперник отключился'
  if (online.localRematch) return 'Ждём ответа соперника...'
  if (online.remoteRematch) return 'Соперник хочет реванш!'
  return ''
})
const focus = ref(0)

function activate(i: number): void {
  audioManager.play('ui-confirm')
  items[i]?.run()
}

useMenuInput(({ any }) => {
  if (ranking.value) {
    if (hasMenu(any, 'confirm') || hasMenu(any, 'back')) ranking.value = false
    return
  }
  if (hasMenu(any, 'left') || hasMenu(any, 'up')) focus.value = (focus.value + items.length - 1) % items.length
  if (hasMenu(any, 'right') || hasMenu(any, 'down')) focus.value = (focus.value + 1) % items.length
  if (hasMenu(any, 'confirm')) activate(focus.value)
})

function portrait(slot: PlayerSlot): string {
  const id = result?.fighters[slot] ?? app.selection[slot]
  const def = getFighter(id)
  const won = result?.winner === slot
  return fighterAssetUrl(def.assetDir, `portrait-${won ? def.portraits.normal : def.portraits.hurt}.webp`)
}
</script>

<template>
  <RankingBoard v-if="ranking" :result="bonus" @close="ranking = false" />
  <div v-else class="screen dim result">
    <div v-if="result" class="cards">
      <div
        v-for="slot in PLAYER_SLOTS"
        :key="slot"
        class="card"
        :class="[slot === 0 ? 'p1' : 'p2', { winner: result.winner === slot }]"
      >
        <img class="frame" :src="eventArt('result' + (slot + 1))" alt="" />
        <div v-if="result.winner === slot" class="champion">
          <FighterPreview :fighter-id="result.fighters[slot]" pose="win" :flip="slot === 1" />
        </div>
        <img v-else class="face" :src="portrait(slot)" alt="" draggable="false" />
        <img class="verdict" :src="eventArt(result.winner === slot ? 'win' + (slot + 1) : 'lose')"
          :alt="result.winner === slot ? 'WIN!' : 'LOSE'" />
        <div class="who">{{ labels[slot] }} · {{ getFighter(result.fighters[slot]).name }}</div>
        <div class="score"><PixelNumber :value="bonus && slot === result.winner ? bonus.points : result.wins[slot]" /></div>
        <div class="sub">{{ bonus && slot === result.winner ? 'Очки на Боссе' : 'Побед в дуэли' }}</div>
      </div>
    </div>
    <div class="stats hint" v-if="isOnline">{{ rematchNote || `пинг ${online.ping} мс` }}</div>
    <div class="stats hint" v-else-if="result?.mode === 'ai'">
      Против AI: {{ statistics.vsAi.wins }} побед / {{ statistics.vsAi.losses }} поражений
    </div>
    <div class="stats hint" v-else>
      P1: {{ statistics.versus[0].wins }} W / {{ statistics.versus[0].losses }} L &nbsp;·&nbsp; P2:
      {{ statistics.versus[1].wins }} W / {{ statistics.versus[1].losses }} L
    </div>
    <div class="buttons">
      <button
        v-for="(item, i) in items"
        :key="item.label"
        class="btn comic"
        :class="{ focused: focus === i, pink: i === 0, ghost: i > 0 }"
        @mouseenter="focus = i"
        @click="activate(i)"
      >
        {{ item.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.cards { position:relative; display:flex; width:100%; justify-content:space-around }
.card { position:relative; width:44cqw; height:44cqw; text-align:center; color:var(--p1) }
.p2 { color:var(--p2) }
.frame { width:100%; height:100% }
.champion { position:absolute; inset:0 19% 46% }
.face { position:absolute; left:23%; top:5%; width:54%; height:45%; object-fit:contain; filter:drop-shadow(.2cqw .25cqw #08051c) }
.card:not(.winner) .face { filter:grayscale(.7) }
.verdict { position:absolute; top:41%; width:66%; left:17%; height:25%; object-fit:contain }
.who,.score,.sub { position:absolute; width:100%; top:68%; font-size:1.16cqw; text-transform:uppercase }
.score { top:73%; font-size:5.2cqw }
.sub { top:87%; color:white; font-size:.8cqw }
.stats { position:relative; margin:.6cqw auto 1cqw; font-size:.9cqw; color:white }
.buttons { display:flex; position:relative; gap:1.5cqw }
@media (prefers-reduced-motion:no-preference) {
  .verdict { animation:slam .35s cubic-bezier(.15,.9,.2,1.3) }
  @keyframes slam { from { transform:scale(1.7); opacity:0 } }
}
</style>
