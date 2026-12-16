<script setup lang="ts">
import { eventArt } from '@/game/assets/interface'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { audioManager } from '@/game/audio/audio-manager'
import { hasMenu } from '@/game/input/actions'
import { LOCATIONS, isLocationLocked, sceneImageUrl, type LocationDefinition } from '@/game/locations/locations'
import { net } from '@/game/net/connection'
import { app, go, hostStartMatch, online, onlineBackToSelect } from '../store'
import { useMenuInput } from '../use-menu-input'

const n = LOCATIONS.length
const start = LOCATIONS.findIndex((l) => l.id === app.location)
const focus = ref(start >= 0 ? start : 0)
/** bumps to replay the "locked" shake */
const denied = ref(0)
/** direction of the last switch: new cards slide in from that side */
const dir = ref<1 | -1>(1)
/** confirmed: plays the "chosen" flash, then moves on */
const chosen = ref(false)
let leaveTimer = 0
onBeforeUnmount(() => window.clearTimeout(leaveTimer))

/** online: the host picks the arena, the guest watches the carousel */
const isOnline = app.mode === 'online'
const spectating = isOnline && online.role === 'guest'
if (isOnline && !spectating) watch(focus, (i) => net.send({ t: 'loc', i }), { immediate: true })
if (spectating) {
  watch(
    () => online.remoteLocation,
    (i) => {
      if (i === focus.value || i < 0 || i >= n) return
      const forward = (((i - focus.value) % n) + n) % n
      dir.value = forward <= n / 2 ? 1 : -1
      focus.value = i
      audioManager.play('ui-move')
    },
    { immediate: true },
  )
}

/** lightning frame drawn over every location card (border.png) */
const FRAME_ART = `${import.meta.env.BASE_URL}assets/ui/location-frame.webp`

/** placeholder art for locked cards: the default arena, darkened */
const placeholder = sceneImageUrl()

function at(offset: number): LocationDefinition {
  const l = LOCATIONS[(((focus.value + offset) % n) + n) % n]
  if (!l) throw new Error('no locations')
  return l
}

const current = computed(() => at(0))
const sides = computed(() => ({ left: [at(-2), at(-1)], right: [at(1), at(2)] }))

function move(step: 1 | -1): void {
  if (chosen.value || spectating) return
  dir.value = step
  focus.value = (((focus.value + step) % n) + n) % n
  audioManager.play('ui-move')
}

function pick(l: LocationDefinition): void {
  const i = LOCATIONS.indexOf(l)
  if (chosen.value || spectating) return
  if (i >= 0 && i !== focus.value) {
    // shortest way round the carousel decides the slide direction
    const forward = (((i - focus.value) % n) + n) % n
    dir.value = forward <= n / 2 ? 1 : -1
    focus.value = i
    audioManager.play('ui-move')
  }
}

function confirm(): void {
  if (spectating) return
  const l = current.value
  if (isLocationLocked(l)) {
    denied.value++
    audioManager.play('ui-back')
    return
  }
  if (chosen.value) return
  app.location = l.id
  audioManager.play('ui-confirm')
  chosen.value = true
  // let the "chosen" flash play before the VS screen
  leaveTimer = window.setTimeout(() => (isOnline ? hostStartMatch() : go('versus')), 420)
}

function back(): void {
  if (chosen.value) return
  audioManager.play('ui-back')
  if (isOnline) onlineBackToSelect()
  else go('select')
}

useMenuInput(({ any }) => {
  if (hasMenu(any, 'left')) move(-1)
  if (hasMenu(any, 'right')) move(1)
  if (hasMenu(any, 'confirm')) confirm()
  if (hasMenu(any, 'back')) back()
})
</script>

<template>
  <div class="screen locations" :class="{ 'from-left': dir === -1 }">
    <img v-if="current.image" class="backdrop" :src="current.image" alt="" draggable="false" />
    <div v-if="chosen" class="chosen-flash" />
    <img class="heading" :src="eventArt('choose-arena')" alt="Выберите локацию" />
    <div class="carousel">
      <div :key="`left-${focus}`" class="side slide">
        <button v-for="l in sides.left" :key="l.id" class="card small" :class="{ locked: isLocationLocked(l) }" @click="pick(l)">
          <span class="frame">
            <span class="window">
              <img :src="l.image ?? placeholder ?? ''" alt="" draggable="false" />
              <span v-if="isLocationLocked(l)" class="lock" aria-label="Закрыто">🔒</span>
            </span>
            <img class="frame-art" :src="FRAME_ART" alt="" draggable="false" />
          </span>
          <span class="plate">{{ l.name }}</span>
        </button>
      </div>

      <div
        :key="`big-${focus}-${denied}`"
        class="card big enter"
        :class="{ locked: isLocationLocked(current), shake: denied > 0, chosen }"
      >
        <span class="frame">
          <span class="window">
            <img :src="current.image ?? placeholder ?? ''" alt="" draggable="false" />
            <span v-if="isLocationLocked(current)" class="lock-big">
              <span class="lock-icon">🔒</span>
              <span>Скоро</span>
            </span>
          </span>
          <img class="frame-art" :src="FRAME_ART" alt="" draggable="false" />
        </span>
        <span class="plate">{{ current.name }}</span>
      </div>

      <div :key="`right-${focus}`" class="side slide">
        <button v-for="l in sides.right" :key="l.id" class="card small" :class="{ locked: isLocationLocked(l) }" @click="pick(l)">
          <span class="frame">
            <span class="window">
              <img :src="l.image ?? placeholder ?? ''" alt="" draggable="false" />
              <span v-if="isLocationLocked(l)" class="lock" aria-label="Закрыто">🔒</span>
            </span>
            <img class="frame-art" :src="FRAME_ART" alt="" draggable="false" />
          </span>
          <span class="plate">{{ l.name }}</span>
        </button>
      </div>
    </div>

    <p v-if="spectating" class="hint waiting">Соперник выбирает локацию...</p>
    <div v-else class="actions">
      <button class="arrow" aria-label="Предыдущая" @click="move(-1)">◀</button>
      <button class="btn pink" :class="{ playable: !isLocationLocked(current) }" :disabled="isLocationLocked(current)" @click="confirm">
        {{ isLocationLocked(current) ? 'Закрыто' : 'Выбрать' }}
      </button>
      <button class="arrow" aria-label="Следующая" @click="move(1)">▶</button>
    </div>
    <button v-if="!spectating" class="game-back back" @click="back">← Назад</button>
  </div>
</template>

<style scoped>
.waiting {
  position: relative;
  font-size: 1cqw;
}
.locations {
  justify-content: center;
  gap: 1.6cqw;
  isolation: isolate;
  background: #0a061c;
}
.backdrop {
  position: absolute;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: .48;
}

/* ------------------------------------------------------------- heading */
.heading { position:absolute; top:.2cqw; width:43cqw }
.carousel {
  display: flex;
  align-items: center;
  gap: 0.6cqw;
  margin-top: 16cqw;
}
.side {
  display: flex;
  gap: 0.35cqw;
}
.card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6cqw;
  padding: 0;
  background: none;
  border: 0;
  font-family: var(--font);
  color: #fff;
  cursor: pointer;
}
/*
 * Card = the lightning frame art (16:9). The location picture sits in the
 * frame's window, cut to its slightly skewed quad; the art is drawn on top,
 * so its halftone corners and spikes overlap the picture.
 */
.frame {
  position: relative;
  display: block;
}
.window {
  position: absolute;
  left: 8.85%;
  top: 14.88%;
  width: 81.34%;
  height: 68.86%;
  overflow: hidden;
  background: #0b0a22;
  clip-path: polygon(2.2% 0, 100% 0.8%, 97.8% 99.5%, 0 100%);
}
.window img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.frame-art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.plate {
  --edge:polygon(5.5% 0,94.5% 0,100% 50%,94.5% 100%,5.5% 100%,0 50%);
  position:relative; isolation:isolate; display:grid; place-items:center;
  clip-path:var(--edge); background:linear-gradient(180deg,#fff 0%,#ff7ace 12%,#f70083 45%,#ad0059 74%,#ff52be);
  color:white; text-shadow:0 .14cqw #080417; text-transform:uppercase; white-space:nowrap;
}
.plate::before,.plate::after { content:''; position:absolute; clip-path:var(--edge); z-index:-1 }
.plate::before { inset:6% 1.2%; background:linear-gradient(90deg,#fff 0,#e10076 6%,#ff2694 54%,#fff) }
.plate::after { inset:10% 1.65%;
  background:linear-gradient(90deg,transparent 2%,#100720 25% 75%,transparent 98%),
    radial-gradient(#f70083 28%,transparent 33%) 0 0/.44cqw .44cqw,#180724;
}
.card.small .frame {
  width: 12.5cqw;
  height: 7.03cqw;
}
.card.small .plate {
  font-size: 0.69cqw;
  height:2.05cqw;
  width: 12cqw;
}
.card.small:hover .frame-art {
  filter: brightness(1.25) drop-shadow(0 0 0.8cqw rgba(255, 46, 154, 0.8));
}

.card.big {
  cursor: default;
}
.card.big .frame {
  width: 46cqw;
  height: 25.875cqw;
  filter: drop-shadow(0 0 1.2cqw rgba(255, 46, 154, 0.55));
}
.card.big .plate {
  margin-top:-2.75cqw; z-index:1; width:37cqw; height:5.45cqw; font-size:1.63cqw;
  --edge:polygon(6.5% 0,93.5% 0,100% 50%,93.5% 100%,6.5% 100%,0 50%);
}
.card.big.shake {
  animation: shake 0.3s ease;
}

/* -------------------------------------------------------------- locked */
.card.locked .window img {
  filter: grayscale(1) brightness(0.35) blur(1px);
}
.card.locked .frame-art {
  filter: grayscale(0.9) brightness(0.6);
}
.card.big.locked .frame {
  filter: none;
}
.card.locked .plate {
  border-color: #6b5a8a;
  color: #b9addb;
  box-shadow: none;
}
.lock {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 2cqw;
  filter: grayscale(0.2);
}
.lock-big {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.8cqw;
  font-size: 1.6cqw;
  text-transform: uppercase;
  color: #e6dcff;
  text-shadow: 0.2cqw 0.2cqw 0 var(--ink);
}
.lock-icon {
  font-size: 4.5cqw;
}

/* ------------------------------------------------------------- actions */
.actions {
  display: flex;
  align-items: center;
  gap: 1.5cqw;
  margin-top:0;
}
.arrow {
  font-family: var(--font);
  font-size: 1.6cqw;
  color: var(--p2);
  background: none;
  border: 0;
  cursor: pointer;
  text-shadow: 0 0 0.8cqw rgba(255, 46, 154, 0.8);
}
.back { top:auto; bottom:1.2cqw }
@keyframes shake {
  0%,
  100% {
    transform: translateX(0);
  }
  25% {
    transform: translateX(-1cqw);
  }
  75% {
    transform: translateX(1cqw);
  }
}
@media (prefers-reduced-motion: reduce) {
  .card.big.shake {
    animation: none;
  }
}
/* ------------------------------------------------------------ switching */
.locations {
  --dir: 1;
}
.locations.from-left {
  --dir: -1;
}
/* the big card flies in from the side we are scrolling towards */
.card.big.enter .frame {
  animation: big-in 0.38s cubic-bezier(0.2, 1.35, 0.4, 1);
}
.card.big.enter .plate {
  animation: plate-in 0.32s cubic-bezier(0.2, 1.8, 0.4, 1) 0.08s both;
}
/* small cards glide over */
.side.slide {
  animation: side-in 0.3s ease-out;
}
.actions .playable {
  background:transparent url('/assets/ui/event/pick.webp') center/100% auto no-repeat;
  border:0; box-shadow:none; width:27cqw; height:5cqw; font-size:0; outline:none;
}
/* confirmed */
.card.big.chosen .frame {
  animation: chosen-pulse 0.42s ease-out forwards;
}
.chosen-flash {
  position: absolute;
  inset: 0;
  z-index: 5;
  background: #fff;
  pointer-events: none;
  animation: flash-out 0.42s ease-out forwards;
}

@keyframes big-in {
  0% {
    opacity: 0;
    transform: translateX(calc(var(--dir) * 30%)) rotate(calc(var(--dir) * 6deg)) scale(0.82);
    filter: brightness(2.6);
  }
  60% {
    opacity: 1;
    filter: brightness(1.3);
  }
  100% {
    transform: none;
    filter: none;
  }
}
@keyframes plate-in {
  0% {
    opacity: 0;
    transform: scale(1.6);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}
@keyframes side-in {
  from {
    opacity: 0.2;
    transform: translateX(calc(var(--dir) * 4cqw));
  }
}
@keyframes burst-breathe {
  from {
    transform: scale(1);
  }
  to {
    transform: scale(1.05);
  }
}
@keyframes chosen-pulse {
  0% {
    transform: scale(1);
    filter: brightness(1);
  }
  35% {
    transform: scale(1.08);
    filter: brightness(1.9);
  }
  100% {
    transform: scale(1.04);
    filter: brightness(1.2);
  }
}
@keyframes flash-out {
  0% {
    opacity: 0;
  }
  30% {
    opacity: 0.7;
  }
  100% {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .card.big.enter .frame,
  .card.big.enter .plate,
  .side.slide,
  .burst,
  .card.big.chosen .frame,
  .chosen-flash {
    animation: none;
  }
}
</style>
