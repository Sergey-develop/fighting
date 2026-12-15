<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { loadAtlas, fighterAssetUrl } from '@/game/assets/atlas'
import { audioManager } from '@/game/audio/audio-manager'
import { CombatSystem } from '@/game/combat/combat-system'
import { Fighter } from '@/game/combat/fighter'
import { COMBAT_CONFIG, TICK_MS } from '@/game/core/config'
import { END_TICK, Fatality } from '@/game/rounds/fatality'
import { EventQueue } from '@/game/core/events'
import { getFighter } from '@/game/fighters/registry'
import { ROSTER } from '@/game/fighters/roster'
import { ACTION_BIT, createInputFrame } from '@/game/input/actions'
import { locationImage } from '@/game/locations/locations'
import { FighterFx } from '@/game/render/fighter-fx'
import { Renderer } from '@/game/render/renderer'
import { VfxSystem } from '@/game/vfx/vfx'
import FighterPreview from '../components/FighterPreview.vue'

const roster = ROSTER.flatMap(r => r.kind === 'fighter' ? [r.fighter] : [])
const selected = ref(0)
const hero = computed(() => roster[selected.value]!)
const rival = computed(() => getFighter(hero.value.id === 'host' ? 'helper' : 'host'))
const loading = ref(true)
const params = new URLSearchParams(location.search)
const actions = [
  { kind: 'light', key: 'J', label: 'Джеб' },
  { kind: 'heavy', key: 'K', label: 'Сильный' },
  { kind: 'kick', key: 'L', label: 'Нога' },
  { kind: 'special', key: 'U', label: 'Спец' },
] as const
type Action = typeof actions[number]['kind']
const finale = ref(params.has('fatality'))
const action = ref<Action>(finale.value ? 'special' : actions.find(a => params.has(a.kind))?.kind ?? 'special')
function toggleFinale() {
  finale.value = !finale.value
  action.value = 'special'
  speed.value = finale.value ? 1 : .5
}
const move = computed(() => action.value === 'special' ? hero.value.special : hero.value.attacks[action.value])
const close = computed(() => action.value === 'light' || action.value === 'kick')
const canvas = ref<HTMLCanvasElement>()
const speed = ref(finale.value ? 1 : .5)
const paused = ref(false)
const failed = ref(false)
const frame = ref(0)
const end = computed(() => close.value ? 70 : 126)
let hoverTimer = 0
function clearHover() { window.clearTimeout(hoverTimer) }

// Wait for the pointer to settle so sweeping across the roster stays cheap.
function warmMove(index: number) {
  clearHover()
  const fighter = roster[index]
  if (!fighter || index === selected.value) return
  hoverTimer = window.setTimeout(() => {
    void loadAtlas(fighter.assetDir).catch(() => {})
  }, 100)
}

let seek: ((frame: number) => void) | null = null
watch(paused, (value) => { if (value) audioManager.stopVoice() }, { flush: 'sync' })
function onVisibilityChange() {
  if (document.hidden) audioManager.stopVoice()
}

// Use the very same combat ticks, fighter effects and renderer as a match.
// Replaying a move never alters game settings, energy or match statistics.
watch([hero, move, canvas, finale], async ([def, attack, surface, showFinale], _, cleanup) => {
  if (!surface) return
  let disposed = false
  let raf = 0
  cleanup(() => {
    disposed = true
    audioManager.stopVoice()
    cancelAnimationFrame(raf)
    seek = null
  })
  failed.value = false
  loading.value = true
  audioManager.prepareFighter(def.id)
  const other = rival.value
  try {
    const atlases = await Promise.all([loadAtlas(def.assetDir), loadAtlas(other.assetDir)] as const)
    if (disposed) return
    const render = new Renderer(surface, atlases, locationImage('red-square'), [def, other])
    const a = new Fighter(def, 0)
    const b = new Fighter(other, 1)
    const fighters = [a, b] as const
    const fx = [new FighterFx(), new FighterFx()] as const
    const vfx = new VfxSystem()
    const inputs = [createInputFrame(), createInputFrame()] as const
    const events = new EventQueue()
    const combat = new CombatSystem(fighters, events)
    combat.controlEnabled = true
    const reach = attack.hitbox.x + attack.hitbox.width / 2
    let dim = 0
    let finisher: Fatality | null = null
    function reset() {
      finisher = null
      combat.controlEnabled = true
      a.resetForRound(890 - reach / 2, 1)
      b.resetForRound(890 + reach / 2, -1)
      a.setState('IDLE')
      b.setState('IDLE')
      a.energy = 100
      if (showFinale) b.hp = 1
      fx[0].reset()
      fx[1].reset()
      vfx.clear()
      dim = 0
      frame.value = 0
    }
    function step(sound: boolean) {
      events.clear()
      inputs[0].pressed = frame.value === 10 ? ACTION_BIT[attack.kind] : 0
      combat.step(inputs, frame.value++)
      finisher?.advance()
      vfx.update()
      fx[0].update(a, vfx)
      fx[1].update(b, vfx)
      const charging = a.state === 'SPECIAL' && a.attackPhase !== 'recovery'
      dim += ((charging ? 1 : 0) - dim) * .2
      for (let i = 0; i < events.length; i++) {
        const e = events.at(i)
        if (e.type === 'hit') fx[0].onHit(a, e, vfx)
        if (e.type === 'ko') {
          finisher = Fatality.fromKO(e, 0, fighters)
          combat.controlEnabled = false
          vfx.ko()
        }
        if (sound && e.type === 'attack') audioManager.playAttack(def.id, e.sound)
        if (sound && e.type === 'hit') audioManager.play(e.sound)
      }
      if (sound && finisher?.call) audioManager.call(finisher.call)
    }
    const interval = () => finisher && finisher.age < END_TICK ? TICK_MS / COMBAT_CONFIG.rounds.koTimeScale : TICK_MS
    reset()
    render.render(fighters, vfx, 1, fx, dim)
    loading.value = false
    let last = performance.now()
    let elapsed = 0
    seek = (target) => {
      paused.value = true
      if (target < frame.value) reset()
      while (frame.value < target) step(false)
      render.render(fighters, vfx, 1, fx, dim, finisher)
    }
    function draw(now: number) {
      if (!paused.value) {
        elapsed += Math.min(100, now - last) * speed.value
        while (elapsed >= interval()) {
          elapsed -= interval()
          if (frame.value >= end.value) reset()
          step(!document.hidden)
        }
        render.render(fighters, vfx, Math.min(1, elapsed / interval()), fx, dim, finisher)
      }
      last = now
      raf = requestAnimationFrame(draw)
    }
    paused.value = false
    raf = requestAnimationFrame(draw)
  } catch {
    if (!disposed) failed.value = true
  }
}, { flush: 'post' })
function playMove(kind: Action) {
  audioManager.stopVoice()
  action.value = kind
  if (kind !== 'special') finale.value = false
  seek?.(0)
  paused.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
  const choice = actions.find(a => e.code === 'Key' + a.key)
  if (choice) playMove(choice.kind)
}
window.addEventListener('keydown', onKey)
document.addEventListener('visibilitychange', onVisibilityChange)
onBeforeUnmount(() => {
  clearHover()
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('keydown', onKey)
  seek = null
})
</script>

<template>
  <div class="screen showcase">
    <canvas v-show="!loading" ref="canvas" :class="{ close }" :aria-label="move.name" />
    <div v-if="loading" class="stances" :aria-busy="!failed">
      <FighterPreview :fighter-id="hero.id" pose="idle" />
      <FighterPreview :fighter-id="rival.id" pose="idle" flip />
    </div>
    <header>
      <a href="./">◀ В игру</a>
      <div class="portraits">
        <button v-for="(f,i) in roster" :key="f.id" :aria-label="f.name" :title="f.name"
          @pointerenter="warmMove(i)" @pointerleave="clearHover" @focus="warmMove(i)" @blur="clearHover"
          :aria-pressed="i === selected" @click="selected = i">
          <img :src="fighterAssetUrl(f.assetDir, 'face-' + f.portraits.select + '.webp')" alt="" />
        </button>
      </div>
      <button class="toggle" :aria-pressed="finale" @click="toggleFinale">Фаталити</button>
    </header>
    <nav aria-label="Приёмы">
      <button v-for="a in actions" :key="a.key" :aria-pressed="action === a.kind" @click="playMove(a.kind)">
        {{ a.kind === 'kick' && hero.id === 'boss' ? 'Портфель' : a.label }} · {{ a.key }}
      </button>
    </nav>
    <p v-if="failed">Не удалось загрузить бойца</p>
    <footer>
      <strong>{{ hero.name }} <span> / </span> {{ move.name }}</strong>
      <input type="range" min="0" :max="end" :value="frame" aria-label="Кадр"
        @input="seek?.(($event.target as HTMLInputElement).valueAsNumber)" />
      <button @click="speed = speed === 1 ? .5 : speed === .5 ? .25 : 1">{{ speed }}×</button>
      <button class="toggle" @click="paused = !paused">{{ paused ? 'Старт' : 'Пауза' }}</button>
    </footer>
  </div>
</template>

<style scoped>
canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.showcase { overflow: hidden; }
canvas.close { transform: scale(1.38); transform-origin: 40% 91%; }
nav { position: absolute; top: 7.3cqw; display: flex; gap: .55cqw; left: 50%; transform: translateX(-50%); }
nav button { white-space: nowrap; padding: .58cqw .92cqw; font-size: .79cqw; }
.stances { position: absolute; inset: 39% 9% 11%; display: flex; justify-content: space-between; }
.stances > div { width: 33%; }
header, footer {
  position: absolute; left: 0; right: 0; display: flex; align-items: center;
  justify-content: space-between; gap: 1.3cqw; padding: 1.1cqw 2cqw;
}
header { top: 0; background: linear-gradient(#0b0624, #120a24c9 65%, transparent); padding-bottom: 3cqw; }
footer { bottom: 0; background: #100a29ed; border-top: .18cqw solid var(--p2); padding-block: .75cqw; }
button, a {
  font: inherit; color: white; text-decoration: none; text-transform: uppercase; cursor: pointer;
  background: #231740; border: .22cqw solid #655393; padding: .8cqw; font-size: .94cqw;
}
.toggle { background: #e62182; border-color: #ff91c9; min-width: 9.5cqw; }
.portraits { display: flex; gap: .55cqw; transform: skewX(-7deg); }
.portraits button { width: 5.7cqw; height: 5.7cqw; padding: 0; overflow: hidden; }
img { width: 100%; transform: skewX(7deg) scale(1.09); }
button:hover, a:hover { border-color: white; }
button[aria-pressed=true] { border-color: var(--p1); background: #972464; box-shadow: .24cqw .24cqw var(--p1); }
strong { font-size: .94cqw; line-height: 1.4; text-transform: uppercase; font-weight: normal; }
span { color: var(--p1); }
input { flex: 1; cursor: pointer; min-width: 5cqw; accent-color: var(--p1); }
p { position: absolute; top: 40%; }
</style>
