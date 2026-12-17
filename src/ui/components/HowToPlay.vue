<script setup lang="ts">
import { computed, ref } from 'vue'
import { eventArt } from '@/game/assets/interface'
import { inputManager } from '@/game/input/input-manager'
import { hasMenu } from '@/game/input/actions'
import { defaultKeyboardBindings, keyCodeLabel, AXIS_BASE, PAD } from '@/game/input/bindings'
import type { GameMode } from '@/game/fight-session'
import GuideBurst from './GuideBurst.vue'
import GuideKeyboard from './GuideKeyboard.vue'
import GuideController from './GuideController.vue'
import { actions, keyboard, padLabel, padPoints, touchPoints, type Device, type GuideAction } from './guide-layout'

const props = defineProps<{ mode: GameMode }>()
const emit = defineEmits<{ back: []; proceed: [] }>()
const multi = props.mode === 'versus'
const touch = window.matchMedia('(pointer:coarse)').matches && !multi
const tabs: { id: Device; label: string }[] = [
  { id: 'key', label: 'Клавиатура' },
  { id: 'pad', label: 'Геймпад' },
]
if (touch) tabs.push({ id: 'touch', label: 'Сенсор' })
const xbox = inputManager.promptStyle === 'xbox'
const index = ref(inputManager.promptStyle !== 'keyboard' ? 1 : touch ? 2 : 0)
const device = computed(() => tabs[index.value]?.id ?? 'key')
const slot = ref<0|1>(0)
const defaults = [defaultKeyboardBindings(0),defaultKeyboardBindings(1)] as const
const player = computed(() => inputManager.controls.players[slot.value])
const hovered = ref<GuideAction | null>(null)
const activeKeys = computed(() => hovered.value ? player.value.keyboard[hovered.value] : [])
const keys = computed(() => keyboard(Object.values(player.value.keyboard).flat().some(c => c.startsWith('Numpad'))))
const colors = computed(() => {
  const result = new Map<string,string>()
  order.value.forEach((id,i) => {
    const [action] = actions[id]!
    for (const code of player.value.keyboard[action]) result.set(code, accent(i))
  })
  return result
})
function accent(i: number) {
  return [0,2,4,6,8].includes(i) ? 'pink' : 'gold'
}
function label(action: GuideAction) {
  if (device.value === 'touch') return touchPoints[action][2]
  if (device.value === 'pad') {
    const [code] = player.value.gamepad[action]
    if (code === undefined) return '—'
    const a = padLabel(code,xbox), b = padLabel(code,!xbox)
    return a === b ? a : a+' / '+b
  }
  return player.value.keyboard[action].map(c=>c==='ShiftRight'?'RShift':c==='Backspace'?'⌫':keyCodeLabel(c)).join(' · ') || '—'
}
function target(action: GuideAction): [number,number] | undefined {
  if (device.value === 'touch') {
    const [x,y] = touchPoints[action]
    return [x,y]
  }
  if (device.value === 'pad') {
    const [code] = player.value.gamepad[action]
    if (code === undefined) return
    return padPoints[code >= AXIS_BASE ? (code<AXIS_BASE+4?PAD.LS:PAD.RS) : code]
  }
  for (const code of player.value.keyboard[action]) {
    const cap = keys.value.find(k=>k.code===code)
    if (cap) return [cap.x,cap.y]
  }
}
// Keep the labels in physical button order so that the leaders don't cross.
const order = computed(() => {
  if (device.value === 'pad') return [5,0,2,3,4,7,6,1,8]
  if (device.value === 'key' && slot.value===1) return [0,1,2,3,4,6,7,8,5]
  return [0,1,2,3,4,5,6,7,8]
})
type Point = [number, number]
function lead(action: GuideAction, i: number, x: number, y: number) {
  const dest = target(action)
  if (!dest) return
  const [u,v] = dest
  const side = i<4 ? -1 : 1
  const gap = device.value==='touch' ? (action==='pause'?25:45) : device.value==='key' ? 23 : 26
  function wire(...path: Point[]) {
    const [endX,endY] = path[path.length-1]!
    return { endX, endY, path:'M'+[[x,y],...path].map(p=>p.join(' ')).join(' L') }
  }
  const direct = (edge: number) => {
    const turn = Math.min(42,Math.abs(u-x)*.32)
    return wire([x-side*turn,y],[x-side*(turn+Math.min(Math.abs(y-v),50)),v],[edge,v])
  }
  if (device.value==='key') {
    // The points between the key rows are cable channels, including on the narrower numpad layout.
    const fromRow = (lane:number, edge:number, bend=45) =>
      wire([x-side*36,y],[x-side*(36+bend),lane],[u,lane],[u,edge])
    const primary = player.value.keyboard[action][0]
    if (primary !== defaults[slot.value][action][0]) return direct(u+side*gap)
    switch (primary) {
      case 'Escape': return wire([341,y],[363,v],[u-25,v])
      case 'Backspace': return fromRow(313,v-22,15)
      case 'KeyW': return fromRow(392,v-21,35)
      case 'KeyA': return fromRow(450,v-22,57)
      case 'KeyD': return wire([344,y],[373,617],[373,522],[387,508],[u,508],[u,v+22])
      case 'KeyU': return wire([u+38,279],[u,317],[u,v-22])
      case 'KeyI': return wire([1233,y],[1161,313],[u+39,313],[u,352],[u,v-22])
      case 'KeyL': return fromRow(450,v-22,26)
      case 'KeyK': return fromRow(508,v+22,56)
      case 'KeyJ': return wire([1225,y],[1169,621],[u+75,621],[u+42,588],[u+42,508],[u,508],[u,v+23])
      case 'ArrowUp': return fromRow(508,v-23,79)
      case 'ArrowLeft': return fromRow(566,v-21,34)
      case 'ArrowRight': return fromRow(624,v+21,28)
      case 'Numpad5': return wire([u+49,286],[u+22,313],[u+22,433],[u,450],[u,v-22])
      case 'Numpad3': return wire([1248,y],[1220,420],[1220,v],[u+16,v])
      case 'Numpad2': return wire([1261,y],[1212,508],[u,508],[u,v-21])
      case 'Numpad1': return wire([1240,y],[1206,566],[u,566],[u,v+20])
      case 'Numpad0': return wire([1239,y],[1197,626],[u,626],[u,v+21])
    }
  }
  if (device.value==='pad') {
    const code = player.value.gamepad[action][0]
    if (code===PAD.START) return wire([404,y],[449,369],[u-32,369],[u-19,v])
    if (code===PAD.LEFT) return wire([363,y],[428,v],[u-24,v])
    if (code===PAD.RIGHT) return wire([609,y],[u,594],[u,v+24])
    if (code===PAD.X) return wire([984,y],[u,632],[u,v+28])
    if (code===PAD.A) return wire([1145,y],[1096,v],[u+29,v])
    if (code===PAD.Y) return wire([1100,y],[1079,v],[u+28,v])
    if (code===PAD.LB || code===PAD.RB) return wire([u+side*95,y],[u+side*73,v],[u+side*39,v])
  }
  if (device.value==='touch') {
    if (action==='right') return wire([588,y],[u,612],[u,v+44])
    if (action==='special') return wire([1150,y],[u,334],[u,v-44])
    if (action==='light') return wire([1119,y],[1075,630],[u,630],[u,v+44])
    if (action==='heavy') return wire([1180,y],[1144,603],[u,603],[u,v+44])
  }
  return direct(u+side*gap)
}
const hints = computed(() => order.value.map((id,i)=>{
  const [action,title] = actions[id]!
  const left=i<4
  const x=left?176:1424
  const y=left?319+i*110:286+(i-4)*97
  const value=label(action)
  const lines = value.includes(' · ') ? value.split(' · ') : [value]
  return {action,title,value,lines,x,y,left,accent:accent(i),line:lead(action,i,left?313:1287,y)}
}))
function navigate(any: number) {
  if (hasMenu(any, 'back')) return emit('back')
  if (hasMenu(any, 'confirm')) return emit('proceed')
  if (multi && (hasMenu(any,'up') || hasMenu(any,'down'))) slot.value = slot.value ? 0 : 1
  const delta = Number(hasMenu(any, 'right')) - Number(hasMenu(any, 'left'))
  index.value = (index.value + delta + tabs.length) % tabs.length
}
defineExpose({ navigate })
</script>

<template>
  <div class="screen guide" aria-label="Как играть">
    <button class="game-back" @click="emit('back')">← Назад</button>
    <nav aria-label="Способ управления">
      <button v-for="(tab,i) of tabs" :key="tab.id" :aria-pressed="index===i" @click="index=i">{{ tab.label }}</button>
    </nav>
    <nav v-if="multi" class="players" aria-label="Раскладка игрока">
      <button v-for="n in ([0,1] as const)" :key="n" :aria-pressed="slot===n" @click="slot=n">Игрок {{ n+1 }}</button>
    </nav>
    <svg :class="{ 'keyboard-map': device === 'key' }" viewBox="0 0 1600 900" role="img" :aria-label="hints.map(h=>h.title+' '+h.value).join(', ')+'. Для фаталити победи в дуэли спецприёмом.'">
      <GuideBurst />
      <GuideKeyboard v-if="device==='key'" :keys="keys" :colors="colors" :active="activeKeys" />
      <GuideController v-else :touch="device==='touch'" :xbox="xbox" />
      <g v-for="h in hints" :key="h.action" :class="['binding', h.accent]" @pointerenter="hovered=h.action" @pointerleave="hovered=null">
        <g v-if="h.line" stroke-linejoin="round" fill="none" stroke="#080416">
          <path :d="h.line.path" stroke-width="9"/>
          <path :d="h.line.path" stroke="currentColor" stroke-width="4"/>
          <circle :cx="h.line.endX" :cy="h.line.endY" r="8" fill="currentColor" stroke-width="4"/>
          <circle :cx="h.line.endX-1" :cy="h.line.endY-2" r="2.8" fill="#fff" stroke="none"/>
        </g>
        <g :transform="'translate('+h.x+','+h.y+')'">
          <path d="M-148 0 -115 -40 H115 L148 0 115 40 H-115Z" fill="#08061c" stroke="#050318" stroke-width="17" />
          <path d="M-148 0 -115 -40 H115 L148 0 115 40 H-115Z" fill="url(#micro)" fill-opacity=".29" stroke="currentColor" stroke-width="8" />
          <path d="M-142 0 -113 -36 H112 L142 0 113 36 H-113Z" fill="none" stroke="white" stroke-width="2.4" />
          <g :transform="'translate('+(h.left?78:-78)+' 0)'">
            <rect x="-45" y="-28" width="90" height="56" rx="13" fill="#04021a" stroke="currentColor" stroke-width="4"/>
            <rect x="-41" y="-24" width="82" height="45" rx="9" :fill="h.accent==='gold'?'url(#metal)':'url(#plasma)'" />
            <text y="-1" dominant-baseline="central" text-anchor="middle" :font-size="h.lines.length>1 ? 17 : Math.min(35,116/h.value.length)"
                  :fill="h.accent==='gold'?'#10051d':'white'" stroke="#210423" :stroke-width="h.accent==='gold'?0:3" paint-order="stroke">
              <tspan v-for="(key,j) of h.lines" :key="j" x="0" :y="h.lines.length>1?j*21-13:-1"
                     :textLength="key.length>6?74:undefined" lengthAdjust="spacingAndGlyphs">{{ key }}</tspan>
            </text>
          </g>
          <text :x="h.left?-44:44" :y="h.title.includes(' ')?-3:10" text-anchor="middle" fill="white" font-size="29" stroke="#050113" stroke-width="5" paint-order="stroke">
            <tspan v-for="(word,j) in h.title.split(' ')" :key="j" :x="h.left?-44:44" :dy="j?28:0"
                   :textLength="word.length>6?135:undefined" lengthAdjust="spacingAndGlyphs">{{ word }}</tspan>
          </text>
        </g>
      </g>
      <g transform="translate(800 720)">
        <path d="M-375 0 -347 -31H347L375 0 347 31H-347Z" fill="#090820" stroke="#080219" stroke-width="15"/>
        <path d="M-375 0 -347 -31H347L375 0 347 31H-347Z" fill="none" stroke="#ffdb00" stroke-width="5"/>
        <image :href="eventArt('fist1')" x="-335" y="-27" width="56" height="54" />
        <text x="30" y="9" fill="#fff" font-size="25" text-anchor="middle">ДЛЯ СПЕЦПРИЁМА НУЖНО 50% ЭНЕРГИИ</text>
      </g>
    </svg>
    <button class="start" @click="emit('proceed')">
      <span class="confirm" aria-hidden="true">{{ device==='key'?'↵':device==='pad'?(xbox?'A':'×'):'▶' }}</span>
      {{ mode === 'online' ? 'К лобби' : 'Начать игру' }}
    </button>
  </div>
</template>

<style scoped>
.guide { font:400 1.15cqw 'Russo One',Arial,sans-serif; -webkit-font-smoothing:antialiased }
svg { position:absolute; inset:0; width:100%; height:100% }
.keyboard-map { margin:auto; width:80%; height:80% }
@container (max-width: 900px) {
  .keyboard-map { width:92%; height:92% }
}
.gold { color:#ffde00 }
.pink { color:#ff0a89 }
.binding { cursor:default }
nav { position:absolute; z-index:2; top:1cqw; right:1.55cqw; display:flex; background:#0b0824;
  border:.17cqw solid white; box-shadow:0 0 0 .23cqw #08021b,0 .4cqw 0 #070222; transform:skewX(-11deg) }
nav.players { top:4.7cqw }
nav button { font:inherit; font-size:1.14cqw; padding:.65cqw 1.22cqw; text-transform:uppercase; background:transparent; color:white; border:0; cursor:pointer }
nav [aria-pressed=true] { color:#150526; background:linear-gradient(#fffd78,#ffbc00) }
nav.players [aria-pressed=true] { background:#fe057f; color:white }
.start {
  position:absolute; isolation:isolate; display:grid; place-items:center; bottom:1.75cqw; width:26cqw; height:4.7cqw;
  border:none; background:none; color:white; cursor:pointer; padding:0 0 0 2cqw; text-transform:uppercase;
  font:italic 1.92cqw 'Russo One',Arial,sans-serif; -webkit-text-stroke:.35cqw #19031c; paint-order:stroke;
  text-shadow:0 .22cqw #19031c; filter:drop-shadow(0 .31cqw #090219);
  transition:transform 140ms ease-out,filter 140ms ease-out
}
.start::before,.start::after { content:''; position:absolute; z-index:-1; transform:skewX(-13deg) }
.start::before { inset:.3cqw -1.6cqw .15cqw; background:linear-gradient(90deg,#09041a 83%,transparent),radial-gradient(#ff0c89 23%,#110828 27%) 0 0/.4cqw .4cqw }
.start::after { inset:0 -.1cqw 0 1.3cqw; border:.29cqw solid #08051c; border-radius:.9cqw;
  box-shadow:inset 0 0 0 .22cqw #ff007b,inset 0 0 0 .39cqw white,inset 0 -.74cqw 0 #a4005a;
  background:linear-gradient(#ff9ac4,#fc0882 42%,#c90062) }
.confirm { position:absolute; left:-.95cqw; display:grid; place-items:center; height:3.1cqw; width:3.4cqw; font:900 2cqw Arial,sans-serif;
  text-shadow:none; background:#0d0820; border:.25cqw solid #ff1b95; border-radius:1cqw; box-shadow:0 0 0 .22cqw #090218 }
@media(hover:hover) and (pointer:fine) {
  nav button:hover { box-shadow:inset 0 0 0 .16cqw white }
  .binding:hover { filter:brightness(1.3) }
  .start:hover { transform:scale(1.045); filter:drop-shadow(0 .28cqw #090219) brightness(1.18) }
}
.start:active,nav button:active { transform:scale(.97) }
@media(prefers-reduced-motion:reduce) { .start { transition:none } }
</style>
