<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import type { HudBridge, HudSnapshot } from '@/game/bridge/hud-bridge'
import { TICK_RATE } from '@/game/core/config'
import type { GameMode } from '@/game/fight-session'
import { keyCodeLabel } from '@/game/input/bindings'
import { inputManager } from '@/game/input/input-manager'
import { FINISH_TICKS } from '@/game/rounds/match'
import { padLabel } from './guide-layout'

const props = defineProps<{ bridge: HudBridge; winner: 0 | 1; mode: GameMode; spectator: boolean }>()
defineEmits<{ finish: [] }>()
const bindings = inputManager.controls.players[props.mode === 'versus' ? props.winner : 0]
const key = bindings.keyboard.special[0]
const pad = bindings.gamepad.special[0]
const hints = [
  (props.mode !== 'versus' || bindings.device.kind === 'keyboard') && key && keyCodeLabel(key),
  (props.mode !== 'versus' || bindings.device.kind === 'gamepad') && pad !== undefined && padLabel(pad, inputManager.promptStyle === 'xbox'),
].filter(Boolean)
const seconds = ref(0)
const bar = ref<HTMLElement | null>(null)
const score = props.bridge.snapshot.fighters.map(f => f.wins).join(':')
function update(s: HudSnapshot) {
  const ticks = Math.max(0, FINISH_TICKS - s.phaseFrame)
  seconds.value = Math.ceil(ticks / TICK_RATE)
  if (bar.value) bar.value.style.transform = 'scaleX(' + ticks / FINISH_TICKS + ')'
}
update(props.bridge.snapshot)
onBeforeUnmount(props.bridge.subscribe(update))
</script>

<template>
  <div class="prompt" :class="{ pink: winner === 1 }">
    <div class="result" role="status">
      {{ mode === 'versus' ? 'ИГРОК ' + (winner + 1) : spectator ? 'СОПЕРНИК' : 'ПОБЕДА' }} · {{ score }}
    </div>
    <button type="button" :disabled="spectator" @click="$emit('finish')">
      <span class="inner">
        <svg viewBox="0 0 50 50" fill="white" stroke="#12091e" stroke-width="2.5">
            <path d="M12 32C0 7 22 3 31 7Q48 11 39 32L33 34V42H18V34Z"/>
            <path fill="#130c23" d="M14 19l8 3Q19 32 14 25ZM36 19l-8 3Q31 32 36 25ZM25 27l-2 4h4Z"/>
            <path d="M23 37v6m5-6v6"/>
          </svg>
        <span class="copy">
          <strong>ФАТАЛИТИ</strong>
          <span v-if="spectator">Ход соперника</span>
          <span v-else>Без затрат энергии</span>
        </span>
        <span class="time">{{ seconds }}с</span>
        <span class="track"><i ref="bar" /></span>
      </span>
    </button>
    <div v-if="!spectator && hints.length" class="keys">
      <kbd v-for="hint in hints" :key="String(hint)">{{ hint }}</kbd>
    </div>
  </div>
</template>

<style scoped>
.prompt {
  --accent: var(--p1);
  --cut: polygon(6% 0,100% 0,94% 100%,0 100%);
  position: absolute;
  top: 12.2cqw;
  display: grid;
  justify-items: center;
  filter: drop-shadow(0 .28cqw 0 #090416) drop-shadow(0 0 .45cqw #090416);
}
.pink { --accent: #ff51b2 }
.result, .keys {
  font-size: 1cqw;
  color: white;
  padding: .55cqw 1.7cqw;
  background: #100820;
  clip-path: var(--cut);
}
button {
  background: var(--accent);
  font: inherit;
  color: white;
  padding: .28cqw .38cqw;
  border: none;
  cursor: pointer;
  clip-path: var(--cut);
  touch-action: manipulation;
}
button:disabled { cursor: default }
button:enabled:is(:hover,:focus-visible) { background: white; filter: brightness(1.2) }
button:active { transform: translateY(.15cqw) }
.inner {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.1cqw;
  padding: .75cqw 2.4cqw 1.2cqw;
  clip-path: var(--cut);
  background: radial-gradient(#ff328733 17%, transparent 20%) 0 0 / .45cqw .45cqw,
    linear-gradient(110deg,#551239,#100827 34% 72%,#381032);
}
svg { width: 4.1cqw; filter: drop-shadow(.18cqw .18cqw 0 var(--p2)) }
.copy { display: grid; gap: .55cqw; font-size: .82cqw }
strong {
  color: var(--accent);
  font-size: 1.95cqw;
  font-weight: normal;
  transform: skew(-9deg);
  text-shadow: .14cqw .14cqw #800d50;
}
.time { font-size: 1.35cqw }
.track { position: absolute; bottom: .55cqw; left: 11%; width: 78%; height: .32cqw; background: #613457 }
i { display: block; height: 100%; background: var(--accent); transform-origin: left }
.keys { display: flex; gap: .7cqw }
kbd { font: inherit; color: var(--ink); background: white; padding: .33cqw .5cqw; border-radius: .2cqw; box-shadow: 0 .17cqw #b6a9e6 }
@media (pointer:coarse) {
  .prompt { top: 14.5cqw; transform: scale(1.18); transform-origin: top }
  .keys { display: none }
}
@media (prefers-reduced-motion:no-preference) {
  svg { animation: pulse .6s ease-in-out infinite alternate }
  @keyframes pulse { to { transform: scale(1.1) rotate(-6deg) } }
}
</style>
