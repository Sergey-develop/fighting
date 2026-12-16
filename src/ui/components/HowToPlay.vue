<script setup lang="ts">
import { computed, ref } from 'vue'
import { eventArt } from '@/game/assets/interface'
import { inputManager } from '@/game/input/input-manager'
import { hasMenu, type InputAction } from '@/game/input/actions'
import { keyCodeLabel, gamepadCodeLabel } from '@/game/input/bindings'
import type { GameMode } from '@/game/fight-session'

const props = defineProps<{ mode: GameMode }>()
const emit = defineEmits<{ back: []; proceed: [] }>()
const multi = props.mode === 'versus'
const touch = window.matchMedia('(pointer:coarse)').matches && !multi
const tabs = [
  { id: 'key', label: 'Клавиатура' },
  { id: 'pad', label: 'Геймпад' },
  ...(touch ? [{ id: 'touch', label: 'Сенсор' }] : []),
]
const index = ref(inputManager.promptStyle !== 'keyboard' ? 1 : touch ? 2 : 0)
const device = computed(() => tabs[index.value]?.id)
const columns = multi ? [0, 1] as const : [0] as const
const groups = [
  [['left', 'Влево'], ['right', 'Вправо'], ['jump', 'Прыжок'], ['block', 'Блок']],
  [['light', 'Удар рукой'], ['heavy', 'Сильный удар'], ['kick', 'Удар ногой'], ['special', 'Спецприём']],
] as const
const touchKeys = { left: '◀', right: '▶', jump: '▲', block: 'Блок', light: 'Удар', heavy: 'Сильный', kick: 'Нога', special: 'Супер' }
type Action = keyof typeof touchKeys & InputAction
const ps: Record<string, string> = { X: '□', Y: '△', B: '○', A: '×', RB: 'R1', LB: 'L1' }
function buttons(slot: 0 | 1, action: Action) {
  const player = inputManager.controls.players[slot]
  if (device.value === 'touch') return touchKeys[action]
  if (device.value === 'key') return player.keyboard[action].map(keyCodeLabel).join(' · ') || '—'
  const code = player.gamepad[action][0]
  if (code === undefined) return '—'
  const label = gamepadCodeLabel(code).replace(/^D(?=[←→↑↓])/, '')
  return ps[label] ? ps[label] + ' / ' + label : label
}
function navigate(any: number) {
  if (hasMenu(any, 'back')) return emit('back')
  if (hasMenu(any, 'confirm')) return emit('proceed')
  const delta = Number(hasMenu(any, 'right')) - Number(hasMenu(any, 'left'))
  index.value = (index.value + delta + tabs.length) % tabs.length
}
defineExpose({ navigate })
</script>

<template>
  <div class="screen dim guide">
    <button class="game-back" @click="emit('back')">← Назад</button>
    <h1>Как играть</h1>
    <nav aria-label="Способ управления">
      <button v-for="(tab,i) of tabs" :key="tab.id" :aria-pressed="index===i" @click="index=i">{{ tab.label }}</button>
    </nav>
    <div class="layout" :class="{ multi }">
      <section v-for="(group,i) in groups" :key="i" :class="i ? 'attacks' : 'movement'">
        <header v-if="multi"><span></span><b>Игрок 1</b><b>Игрок 2</b></header>
        <div v-for="[action,label] in group" :key="action" class="row">
          <span>{{ label }}</span>
          <kbd v-for="slot in columns" :key="slot" :class="{long:buttons(slot,action).length>8}">{{ buttons(slot, action) }}</kbd>
        </div>
      </section>
      <div class="focus-art">
        <img :src="eventArt('pad1')" alt="" />
        <img class="title" :src="eventArt('fatality1')" alt="Fatality" />
        <p>Победи в дуэли<br />спецприёмом</p>
      </div>
    </div>
    <p class="tip"><img :src="eventArt('fist1')" alt="" />Спецприём доступен, когда заполнена половина шкалы</p>
    <button class="btn comic focused" @click="emit('proceed')">{{ mode === 'online' ? 'К лобби' : 'Выбрать бойца' }}</button>
  </div>
</template>

<style scoped>
.guide { justify-content:center; gap:1.55cqw; isolation:isolate }
.guide::before { z-index:-1; background:linear-gradient(180deg,#100827b8,#150b329c 60%,#0d051ee0) }
h1 { margin:0; text-transform:uppercase; font-size:2.9cqw; font-weight:400; color:#fff48e;
  text-shadow:0 .29cqw #ff8e04,.2cqw .47cqw #120923,-.2cqw 0 #120923,.25cqw .67cqw #fc197b }
nav { display:flex; background:#0b0824; border:.17cqw solid #fff; transform:skewX(-11deg); margin-top:.4cqw }
nav button { font:inherit; font-size:1.02cqw; padding:1.05cqw 2cqw; background:transparent; color:white; border:0; cursor:pointer }
nav [aria-pressed=true] { color:#180e26; background:var(--p1) }
nav button:hover { box-shadow:inset 0 0 0 .18cqw white }
.layout { display:grid; grid-template-columns:30cqw 34cqw 30cqw; align-items:center; height:27cqw }
section { display:grid; gap:.68cqw; --accent:var(--p1); z-index:1 }
.attacks { grid-column:3; --accent:var(--p2) }
.focus-art { grid-area:1/2; position:relative; margin:1cqw -2.5cqw 0; pointer-events:none }
.focus-art img { display:block; width:100% }
.focus-art .title { position:absolute; width:56%; top:-6%; left:22%; transform:rotate(-5deg) }
.focus-art p { position:absolute; inset:69% 0 auto; margin:0; font-size:1.04cqw; line-height:1.55; text-align:center; text-transform:uppercase }
.row,header { display:grid; grid-template-columns:1fr 10cqw; gap:.46cqw; align-items:center; text-align:center; padding:0 1.5cqw }
.multi :is(header,.row) { grid-template-columns:1fr repeat(2,7.1cqw) }
header { font-size:.74cqw; text-transform:uppercase; text-shadow:0 .2cqw #110627 }
header b:first-of-type { color:var(--p1) }
header b:last-child { color:#ff8ad1 }
.row { position:relative; font-size:1cqw; height:4.65cqw; background:var(--accent); isolation:isolate;
  --cut:polygon(5% 0,95% 0,100% 50%,95% 100%,5% 100%,0 50%); clip-path:var(--cut) }
.row::after { content:''; position:absolute; inset:.19cqw .27cqw; clip-path:var(--cut); z-index:-1;
  background:linear-gradient(100deg,#181139dd 5%,#0a071e 68%),radial-gradient(var(--accent) 23%,#211136 27%) 0 0/.45cqw .45cqw }
.row span { white-space:nowrap; font-size:1.05cqw }
.multi .row span { font-size:.92cqw }
kbd { font: bold 1.51cqw Arial,sans-serif; color:#10091d; background:linear-gradient(#fff,#e4e0ff); border-radius:.44cqw;
  box-shadow:0 .23cqw #9685ca; padding:.38cqw 0; line-height:1.25; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
kbd.long { font-size:1.04cqw }
@media(pointer:coarse) {
  nav button { font-size:1.25cqw; padding:1.3cqw 2cqw }
  .row span { font-size:1.24cqw }
  .tip { font-size:1.1cqw }
}
.tip { display:flex; align-items:center; gap:.7cqw; margin:-.5cqw 0 0; font-size:.94cqw; line-height:1.5; text-shadow:0 .18cqw #08051c }
.tip img { width:3.3cqw }
</style>
