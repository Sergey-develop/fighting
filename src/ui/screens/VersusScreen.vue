<script setup lang="ts">
import { eventArt } from '@/game/assets/interface'
import { onBeforeUnmount, onMounted } from 'vue'
import { audioManager } from '@/game/audio/audio-manager'
import { arenaMusic } from '@/game/audio/sounds'
import { PLAYER_SLOTS } from '@/game/core/types'
import { getFighter } from '@/game/fighters/registry'
import { hasMenu } from '@/game/input/actions'
import { prepareFighterArt } from '@/game/render/fight-art'
import FighterPreview from '../components/FighterPreview.vue'
import { net } from '@/game/net/connection'
import { app, go } from '../store'
import { useMenuInput } from '../use-menu-input'

// Countdown runs on the arena clock, so skipping the intro never skips a cue.
const INTRO_MS = 1700

const isOnline = app.mode === 'online'
const labels: [string, string] = app.mode === 'ai' ? ['PLAYER 1', 'AI'] : ['PLAYER 1', 'PLAYER 2']
if (isOnline) labels[net.localSlot] += ' · ВЫ'
const defs = [getFighter(app.selection[0]), getFighter(app.selection[1])] as const

let timer = 0
let done = false

function proceed(): void {
  if (done) return
  done = true
  window.clearTimeout(timer)
  app.fightSerial++
  go('fight') // the fight session crossfades from the VS track into the fight music
}

onMounted(() => {
  for (const def of defs) {
    audioManager.prepareFighter(def.id)
    prepareFighterArt(def)
  }
  audioManager.playMusic('vs', { loop: false })
  audioManager.prepareMusic(arenaMusic(app.location))
  timer = window.setTimeout(proceed, INTRO_MS)
})

onBeforeUnmount(() => window.clearTimeout(timer))

// online both sides must reach the fight together, so the intro can't be skipped
useMenuInput(({ any }) => {
  if (!isOnline && hasMenu(any, 'confirm')) proceed()
})
</script>

<template>
  <div class="screen versus" @click="!isOnline && proceed()">
    <div v-for="slot in PLAYER_SLOTS" :key="slot" class="side" :class="slot === 0 ? 'p1' : 'p2'">
      <div class="tag">{{ labels[slot] }}</div>
      <div class="sprite">
        <FighterPreview :fighter-id="defs[slot].id" pose="idle" :flip="slot === 1" />
      </div>
      <div class="name">{{ defs[slot].name }}</div>
      <div class="archetype">{{ defs[slot].profile.archetype }}</div>
    </div>
    <img class="slash" :src="eventArt('divider')" alt="" />
    <div class="vs title">VS</div>
    <p v-if="!isOnline" class="hint skip">Enter / A — пропустить</p>
  </div>
</template>

<style scoped>
.versus {
  flex-direction: row;
  cursor: pointer;
}
.side {
  position: relative;
  width: 50%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1cqw;
}
.side.p1 {
  background: linear-gradient(115deg, rgba(255, 210, 31, 0.6), rgba(18, 10, 36, 0.75) 70%);
  animation: in-left 0.45s cubic-bezier(0.2, 1, 0.3, 1) both;
}
.side.p2 {
  background: linear-gradient(245deg, rgba(255, 46, 154, 0.6), rgba(18, 10, 36, 0.75) 70%);
  animation: in-right 0.45s cubic-bezier(0.2, 1, 0.3, 1) both;
}
.tag {
  font-size: 1.6cqw;
  padding: 0.7cqw 3cqw;
  background: var(--ink);
  clip-path: polygon(1cqw 0, calc(100% - 1cqw) 0, 100% 50%, calc(100% - 1cqw) 100%, 1cqw 100%, 0 50%);
}
.p1 .tag,
.p1 .name {
  color: var(--p1);
}
.p2 .tag,
.p2 .name {
  color: var(--p2);
}
.sprite {
  width: 26cqw;
  height: 30cqw;
}
.name {
  font-size: 2.6cqw;
  text-shadow: 0.3cqw 0.3cqw 0 var(--ink);
}
.archetype {
  font-size: 0.9cqw;
  color: #fff;
  text-shadow: 0.15cqw 0.15cqw 0 var(--ink);
}
.slash {
  position: absolute;
  left: 50%;
  top: -10%;
  height:120%;
  transform:translateX(-50%) rotate(8deg);
}
.vs {
  position: absolute;
  top: 50%;
  left: 50%;
  font-size: 9cqw;
  transform: translate(-50%, -50%) rotate(-6deg);
  animation: slam 0.5s 0.3s cubic-bezier(0.2, 1.8, 0.4, 1) both;
}
.skip {
  position: absolute;
  bottom: 1.5cqw;
  left: 50%;
  transform: translateX(-50%);
}
@keyframes in-left {
  from {
    transform: translateX(-30%);
    opacity: 0;
  }
}
@keyframes in-right {
  from {
    transform: translateX(30%);
    opacity: 0;
  }
}
@keyframes slam {
  from {
    transform: translate(-50%, -50%) rotate(-6deg) scale(3);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .side.p1,
  .side.p2,
  .vs {
    animation-duration: 0.01s;
  }
}
</style>
