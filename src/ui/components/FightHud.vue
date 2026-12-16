<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { fighterAssetUrl, loadAtlas } from '@/game/assets/atlas'
import type { HudBridge, HudFighter, HudSnapshot, PortraitMood } from '@/game/bridge/hud-bridge'
import { PLAYER_SLOTS, type PlayerSlot } from '@/game/core/types'
import { getFighter } from '@/game/fighters/registry'
import PixelNumber from './PixelNumber.vue'
import { audioManager } from '@/game/audio/audio-manager'
import { COMBAT_CONFIG } from '@/game/core/config'
import { eventArt } from '@/game/assets/interface'
import HealthFrame from './HealthFrame.vue'

const props = defineProps<{
  bridge: HudBridge
  fighterIds: [string, string]
  labels: [string, string]
}>()

/**
 * DOM is updated imperatively from the bridge (once per rendered frame, only
 * when a value changed) — no Vue reactivity on 60 Hz data.
 */
interface SideRefs {
  hp: HTMLElement | null
  hpTrail: HTMLElement | null
  energy: HTMLElement | null
  portrait: HTMLImageElement | null
  bust: HTMLCanvasElement | null
  combo: HTMLElement | null
  comboName: HTMLElement | null
  callout: HTMLElement | null
  wins: HTMLElement | null
}

function blankRefs(): SideRefs {
  return {
    hp: null,
    hpTrail: null,
    energy: null,
    portrait: null,
    bust: null,
    combo: null,
    comboName: null,
    callout: null,
    wins: null,
  }
}

const sides: [SideRefs, SideRefs] = [blankRefs(), blankRefs()]
/* digits change at most once a second / once per hit: plain reactivity is fine */
const timerText = ref('60')
const timerLow = ref(false)
const comboNums = reactive([
  { hits: 0, damage: 0 },
  { hits: 0, damage: 0 },
])
const roundEl = ref<HTMLElement | null>(null)
const announceEl = ref<HTMLElement | null>(null)
const announceSubEl = ref<HTMLElement | null>(null)

interface SideCache {
  hp: number
  trail: number
  trailDelay: number
  energy: number
  mood: PortraitMood | ''
  comboKey: string
  comboVisible: boolean
  wins: number
  denied: number
  finisher: number
  guardBreak: number
  calloutTimer: number
}

function blankCache(): SideCache {
  return {
    hp: -1,
    trail: 1,
    trailDelay: 0,
    energy: -1,
    mood: '',
    comboKey: '',
    comboVisible: false,
    wins: -1,
    denied: 0,
    finisher: 0,
    guardBreak: 0,
    calloutTimer: 0,
  }
}

const cache: [SideCache, SideCache] = [blankCache(), blankCache()]
let lastTimer = -1
let lastPhaseSerial = -1
let lastRound = -1

const defs = [getFighter(props.fighterIds[0]), getFighter(props.fighterIds[1])] as const
// Reuse the already loaded arena sheet to include the shoulders in the normal portrait.
async function prepareBust(slot: PlayerSlot) {
  const def = defs[slot]
  const atlas = await loadAtlas(def.assetDir)
  const idle = def.animations.idle
  const frame = atlas.rows[idle.row - 1]?.[idle.frames[0] ?? 0]
  const { bust, portrait } = sides[slot]
  const ctx = bust?.getContext('2d')
  if (!frame || !bust || !ctx || !portrait) return
  const crop = frame.h * (def.id === 'boss' ? .43 : .65)
  const width = frame.w * bust.height / crop
  ctx.drawImage(atlas.image, frame.x, frame.y, frame.w, crop, (bust.width - width) / 2, 0, width, bust.height)
  portrait.parentElement?.classList.add('has-bust')
}
const portraitUrl = (slot: PlayerSlot, mood: PortraitMood): string => {
  const d = defs[slot]
  return fighterAssetUrl(d.assetDir, `portrait-${d.portraits[mood]}.webp`)
}
const countdown = ref(0)
const callArt = ref('')
const bossSlot = props.bridge.snapshot.bossSlot
const score = ref(0)

function setText(el: HTMLElement | null, text: string): void {
  if (el && el.textContent !== text) el.textContent = text
}

function callout(slot: PlayerSlot, text: string): void {
  const el = sides[slot].callout
  if (!el) return
  el.textContent = text
  el.classList.remove('show')
  void el.offsetWidth // restart the CSS animation
  el.classList.add('show')
}

// The two parallel slants take 3.8% of the well. Only travel the usable span,
// otherwise the last sliver of health would disappear before the knockout.
function healthOffset(fraction: number): string {
  return `translateX(${(fraction - 1) * 96.2}%)`
}

function updateSide(slot: PlayerSlot, f: HudFighter): void {
  const r = sides[slot]
  const c = cache[slot]
  const hp = Math.min(1, Math.max(0, f.hp / f.maxHp))
  if (hp !== c.hp) {
    if (hp < c.hp) c.trailDelay = 30
    c.hp = hp
    if (r.hp) r.hp.style.transform = healthOffset(hp)
  }
  // the white "damage trail" catches up after a short delay
  if (c.trail > hp) {
    if (c.trailDelay > 0) c.trailDelay--
    else c.trail = Math.max(hp, c.trail - 0.008)
    if (r.hpTrail) r.hpTrail.style.transform = healthOffset(c.trail)
  } else if (c.trail < hp) {
    c.trail = hp
    if (r.hpTrail) r.hpTrail.style.transform = healthOffset(hp)
  }
  const en = Math.floor((f.energy / f.energyMax) * 200) / 200
  if (r.energy && (en !== c.energy || f.wins !== c.wins)) {
    c.energy = en
    r.energy.style.setProperty('--power', en * 100 + '%')
    r.energy.style.setProperty('--special', Math.min(1, f.energy / f.specialCost) * 100 + '%')
    const charged = f.energy >= f.specialCost
    r.energy.classList.toggle('charged', charged)
      r.energy.classList.toggle('decisive', bossSlot === null && charged && f.wins === props.bridge.snapshot.roundsToWin - 1)
    r.energy.setAttribute('aria-valuenow', String(Math.round(en * 100)))
  }
  if (f.mood !== c.mood) {
    c.mood = f.mood
    if (r.portrait) r.portrait.src = portraitUrl(slot, f.mood)
    r.portrait?.parentElement?.classList.toggle('reaction', f.mood !== 'normal')
  }
  if (f.wins !== c.wins) {
    c.wins = f.wins
    r.wins?.querySelectorAll('.pip').forEach((pip, i) => pip.classList.toggle('won', i < f.wins))
  }
  const visible = f.comboHits >= 2
  if (visible !== c.comboVisible) {
    c.comboVisible = visible
    r.combo?.classList.toggle('show', visible)
  }
  if (visible) {
    const key = `${f.comboHits}|${f.comboDamage}|${f.comboName}`
    if (key !== c.comboKey) {
      c.comboKey = key
      const nums = comboNums[slot]
      if (nums) {
        nums.hits = f.comboHits
        nums.damage = f.comboDamage
      }
      setText(r.comboName, f.comboName)
      r.combo?.classList.remove('bump')
      void r.combo?.offsetWidth
      r.combo?.classList.add('bump')
    }
  }
  if (f.energyDeniedSerial !== c.denied) {
    c.denied = f.energyDeniedSerial
    callout(slot, 'Мало энергии')
  }
  if (f.guardBreakSerial !== c.guardBreak) {
    c.guardBreak = f.guardBreakSerial
    callout(slot, 'Блок пробит!')
  }
  if (f.comboFinisherSerial !== c.finisher) {
    c.finisher = f.comboFinisherSerial
    if (f.comboName) callout(slot, f.comboName)
  }
}

function announce(s: HudSnapshot): void {
  const main = announceEl.value
  const sub = announceSubEl.value
  if (!main || !sub) return
  let text = ''
  let small = ''
  callArt.value = ''
  switch (s.phase) {
    case 'READY':
      break
    case 'FIGHT_TEXT':
      callArt.value = 'fight'
      break
    case 'KO':
      if (!s.fatality) text = 'K.O.'
      break
    case 'TIME_OVER':
      text = 'TIME'
      break
    case 'ROUND_END':
      if (s.roundResult === 'draw' || s.roundResult === null) text = 'НИЧЬЯ'
      else {
        callArt.value = 'victory'
        small = `${props.labels[s.roundResult]} · ${s.fighters[s.roundResult].name} берёт раунд`
      }
      break
    case 'MATCH_END':
      text = bossSlot !== null ? 'СЧЁТ ' + s.score : s.matchWinner === null ? '' : `${props.labels[s.matchWinner]} WINS`
      break
    case 'FIGHTING':
      break
  }
  main.textContent = text
  sub.textContent = small
  main.className = 'announce-main'
  if (s.phase === 'ROUND_END' || s.phase === 'MATCH_END') {
    const w = s.phase === 'MATCH_END' ? s.matchWinner : s.roundResult
    if (w === 0) main.classList.add('p1')
    if (w === 1) main.classList.add('p2')
  }
  if (text) {
    void main.offsetWidth
    main.classList.add('show')
  }
}

function update(s: HudSnapshot): void {
  if (s.bossSlot !== bossSlot) return // the bonus remounts the HUD for its new portraits
  score.value = s.score
  for (const slot of PLAYER_SLOTS) updateSide(slot, s.fighters[slot])
  const count = s.phase === 'READY' ? 3 - Math.floor(s.phaseFrame * 3 / COMBAT_CONFIG.rounds.readyFrames) : 0
  if (count !== countdown.value && count) audioManager.call('countdown')
  countdown.value = count
  if (s.timer !== lastTimer) {
    lastTimer = s.timer
    timerText.value = String(s.timer).padStart(2, '0')
    timerLow.value = s.timer <= 10
  }
  if (s.round !== lastRound) {
    lastRound = s.round
    setText(roundEl.value, bossSlot === null ? `ROUND ${s.round}` : 'БОСС')
  }
  if (s.phaseSerial !== lastPhaseSerial) {
    lastPhaseSerial = s.phaseSerial
    announce(s)
  }
}

let unsubscribe: (() => void) | null = null
onMounted(() => {
  unsubscribe = props.bridge.subscribe(update)
  for (const slot of PLAYER_SLOTS) void prepareBust(slot).catch(() => { /* Keep the fallback portrait. */ })
})
onBeforeUnmount(() => unsubscribe?.())

const pips = Array.from({ length: props.bridge.snapshot.roundsToWin }, (_, i) => i)
</script>

<template>
  <div class="hud">
    <div v-for="slot in PLAYER_SLOTS" :key="slot" class="side" :class="slot === 0 ? 'p1' : 'p2'">
      <div class="panel-art">
        <HealthFrame class="frame" :slot="slot" />
        <div class="hp" :class="{ immortal: slot === bossSlot }">
          <div :ref="(el) => (sides[slot].hpTrail = el as HTMLElement | null)" class="hp-trail" />
          <div :ref="(el) => (sides[slot].hp = el as HTMLElement | null)" class="hp-fill" />
          <strong v-if="slot === bossSlot">∞ БЕССМЕРТЕН</strong>
        </div>
        <span class="tag">{{ labels[slot] }}</span>
        <span v-if="bossSlot === null" :ref="(el) => (sides[slot].wins = el as HTMLElement | null)" class="wins">
          <i v-for="p in pips" :key="p" class="pip" />
        </span>
        <div class="portrait-frame">
          <canvas :ref="(el) => (sides[slot].bust = el as HTMLCanvasElement | null)" width="210" height="200" />
          <img :ref="(el) => (sides[slot].portrait = el as HTMLImageElement | null)" :src="portraitUrl(slot, 'normal')" alt="" draggable="false" />
        </div>
        <div class="name"><span>{{ defs[slot].name }}</span></div>
      </div>
      <div :ref="el => (sides[slot].energy = el as HTMLElement | null)" class="meter"
        role="meter" :aria-label="'Энергия · ' + labels[slot]" aria-valuemin="0" aria-valuemax="100">
        <img class="track" :src="eventArt('fatal' + (slot + 1))" alt="" />
        <div class="segments">
          <img v-for="i in 5" :key="i" :src="eventArt('slug' + (slot + 1))" alt="" />
        </div>
        <div class="charge">
          <img class="casing" :src="eventArt('charge' + (slot + 1))" alt="" />
          <span class="cells"><i /><i /><i /></span>
          <img class="fist" :src="eventArt('fist' + (slot + 1))" alt="" />
        </div>
        <div class="skull">
          <svg viewBox="0 0 50 50" fill="white" stroke="#12091e" stroke-width="2.5">
            <path d="M12 32C0 7 22 3 31 7Q48 11 39 32L33 34V42H18V34Z"/>
            <path fill="#130c23" d="M14 19l8 3Q19 32 14 25ZM36 19l-8 3Q31 32 36 25ZM25 27l-2 4h4Z"/>
            <path d="M23 37v6m5-6v6"/>
          </svg>
        </div>
      </div>
      <div :ref="(el) => (sides[slot].combo = el as HTMLElement | null)" class="combo">
        <div class="combo-hits"><span class="combo-word">COMBO x</span><PixelNumber :value="comboNums[slot]?.hits ?? 0" /></div>
        <div class="combo-damage"><PixelNumber :value="comboNums[slot]?.damage ?? 0" /><span class="combo-word">DAMAGE</span></div>
        <div :ref="(el) => (sides[slot].comboName = el as HTMLElement | null)" class="combo-name" />
      </div>
      <div :ref="(el) => (sides[slot].callout = el as HTMLElement | null)" class="callout" />
    </div>

    <div class="center">
      <div class="timer" :class="{ low: timerLow }"><PixelNumber :value="timerText" /></div>
      <div class="round"><span ref="roundEl">ROUND 1</span></div>
    </div>

    <div class="announce">
      <div v-if="bossSlot !== null && countdown" class="mission">БОСС · НАБЕРИ МАКСИМУМ ОЧКОВ</div>
      <div v-if="countdown" :key="countdown" class="count" :aria-label="String(countdown)"
        :style="{ backgroundImage: 'url(' + eventArt('count') + ')', backgroundPositionX: (3-countdown)*50 + '%' }" />
      <img v-else-if="callArt" class="call-art" :src="eventArt(callArt)" :alt="callArt" />
      <div v-show="!countdown && !callArt" ref="announceEl" class="announce-main" />
      <div ref="announceSubEl" class="announce-sub" />
    </div>
    <div v-if="bossSlot !== null" class="boss-score">
      ОЧКИ <b :key="score">{{ score }}</b>
    </div>
  </div>
</template>

<style scoped>
.hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.immortal strong {
  position:absolute; inset:0; display:grid; place-items:center;
  color:white; font-size:1.04cqw; background:repeating-linear-gradient(120deg,#080017ba 0 1cqw,#10041d90 1cqw 2cqw);
  text-shadow:0 .13cqw .15cqw #080313;
}
.p2 .immortal strong { transform:scaleX(-1) }
.mission,.boss-score {
  position:absolute; left:50%; transform:translateX(-50%); white-space:nowrap;
  color:white; text-shadow:0 .14cqw #090418; background:#0b0b24ee;
  padding:.94cqw 2cqw; border:.18cqw solid var(--p1); box-shadow:.24cqw .27cqw #f4037a;
}
.mission { top:-7cqw; font-size:1.26cqw }
.boss-score { bottom:1.3cqw; font-size:1cqw; padding:.75cqw 1cqw }
.boss-score b { display:inline-block; font-size:1.5cqw; color:var(--p1) }
@media (prefers-reduced-motion:no-preference) {
  .boss-score b { animation:pop .18s ease-out }
}
.side {
  position: absolute;
  inset: 0 auto 0 0;
  width: 44.01cqw;
  --accent: #ffce12;
  --edge: #ac5206;
  --shine: #fff9a4;
  --rail: #ffcd17;
  --base: #ffad00;
}
.side.p2 {
  left: auto;
  right: 0;
  --accent: #ff167c;
  --edge: #8d0b4d;
  --shine: #ffcaee;
  --rail: #70dcff;
  --base: #ef005b;
}
.panel-art {
  position: relative;
  width: 100%;
  aspect-ratio: 470 / 112;
}
.frame {
  position: absolute;
  width: 100%;
  height: 100%;
}
.p2 .panel-art,
.p2 .meter,
.p2 .tag,
.p2 .track, .p2 .segments img, .p2 .fist {
  transform: scaleX(-1);
}
.portrait-frame {
  position: absolute;
  left: 11.25%;
  top: 12.5%;
  width: 14.95%;
  height: 59.8%;
  filter: drop-shadow(0 .08cqw .06cqw #060219);
}
.portrait-frame img, .portrait-frame canvas {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.portrait-frame canvas, .has-bust:not(.reaction) img {
  display: none;
}
.portrait-frame.reaction img {
  transform: scale(.88);
}
.has-bust:not(.reaction) canvas {
  display: block;
}
.tag, .name, .round {
  position: absolute;
  display: grid;
  place-items: center;
  font-weight: 400;
  line-height: 1;
  white-space: nowrap;
  text-shadow: 0 .11cqw #03010f;
}
.tag {
  color: var(--accent);
  font-size: .75cqw;
  text-shadow: 0 .11cqw #03010f, .05cqw 0 var(--accent);
  left: 28%;
  top: 15%;
  width: 24%;
  height: 18%;
}
.wins {
  position: absolute;
  display: flex;
  top: 13%;
  left: 54.5%;
  gap: 1.06cqw;
}
.pip {
  width: 1.13cqw;
  height: 1.13cqw;
  background: linear-gradient(135deg,#242242,#0c091e 60%);
  transform: rotate(45deg);
  box-shadow: inset .12cqw .12cqw #6b7398, inset -.1cqw -.1cqw #282844, 0 0 0 .16cqw #070519;
}
.pip.won {
  background: linear-gradient(135deg,#fff,var(--accent) 45%,var(--edge));
  box-shadow: 0 0 0 .16cqw #080414, 0 0 .65cqw var(--accent);
}
.hp {
  /* Translate the tip inside the fixed well so its angle survives damage. */
  position: absolute;
  left: 30%;
  top: 40.55%;
  width: 65.75%;
  height: 15.8%;
  overflow: hidden;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 3.8% 100%);
}
.hp-fill, .hp-trail {
  position: absolute;
  inset: 0;
  will-change: transform;
}
.hp-fill, .hp-trail {
  clip-path: polygon(0 0, 96.2% 0, 100% 100%, 0 100%);
}
.hp-trail {
  background: #fff;
}
.hp-fill {
  background: linear-gradient(var(--shine), var(--accent) 20%, var(--base) 96%,var(--accent));
}
.name {
  top: 69%;
  left: 4.25%;
  width: 35.95%;
  height: 28.5%;
  background: #060514;
  clip-path: polygon(13% 0,100% 0,87% 100%,0 100%);
  font-size: .94cqw;
  text-transform: uppercase;
  text-shadow: 0 .09cqw #050312;
}
.name::before, .name::after, .round::before, .round::after {
  content: '';
  position: absolute;
  clip-path: inherit;
}
.name::before {
  inset: 8% 2.5%;
  background: linear-gradient(112deg,white 9%,var(--accent) 29%,var(--edge) 62%,var(--accent) 88%,white);
}
.name::after {
  inset: 18% 6%;
  background: linear-gradient(120deg,#17132e,#080613 68%,#29172c);
}
.name span, .round span {
  position: relative;
  z-index: 1;
}
.name span { transform: scaleX(.85); }
.p2 .name span { transform: scaleX(-.85); }
.meter {
  position:absolute;
  bottom:-1.1cqw;
  width:40cqw;
  height:9.8cqw;
  --power:0%;
  --special:0%;
  --offset:1.2cqw;
}
.p1 .meter { left:var(--offset) }
.p2 .meter { right:var(--offset) }
.track { width:73%; height:100% }
.segments, .cells {
  position:absolute;
  display:flex;
  left:7.45%;
  width:58%;
  top:44.5%;
  height:25%;
  clip-path:inset(0 calc(100% - var(--power)) 0 0);
}
.segments img { width:22.3%; flex:none; margin-right:-2.875%; height:100% }
.p2 .segments img { height:76%; margin-top:1%; width:20.9%; margin-right:-1.15% }
.charge { position:absolute; left:73%; top:34%; width:25%; height:46% }
.casing { position:absolute; width:160%; height:160%; left:-30%; top:-30% }
.p2 .casing { width:194%; height:174%; left:-47%; top:-37% }
.cells {
  top:35%; height:30%; left:39%; width:46%; gap:6%;
  clip-path:inset(0 calc(100% - var(--special)) 0 0);
}
.cells i { flex:1; transform:skewX(-13deg); background:linear-gradient(white,var(--accent) 42%,var(--edge)) }
.fist { position:absolute; width:33%; height:78%; object-fit:contain; left:6%; top:12%; opacity:.78 }
.p2 .fist { width:42%; left:2% }
.skull {
  display:none; position:absolute; width:12%; aspect-ratio:1; left:64%; top:32%;
  background:var(--accent); clip-path:polygon(0 41%,25% 35%,10% 12%,37% 21%,43% 0,55% 19%,82% 1%,76% 28%,99% 23%,85% 47%,100% 59%,77% 65%,86% 93%,57% 81%,47% 100%,36% 77%,11% 93%,21% 64%,0 66%,17% 52%);
}
.skull svg { width:77%; margin:11.5% }
.charged .fist { opacity:1 }
.decisive .skull { display:block }
@media (prefers-reduced-motion:no-preference) {
  .charged .fist, .decisive .skull { animation:glow .55s ease-in-out infinite alternate }
}
@media (pointer:coarse) {
  .meter { top:8.8cqw; --offset:11.6cqw; width:28cqw; height:6.86cqw }
}
.count, .call-art {
  width:43cqw; display:block; margin:-2cqw auto 0;
  animation:pop .25s cubic-bezier(.15,.9,.2,1.3);
}
.count { width:18cqw; aspect-ratio:1; background-size:300% 100%; clip-path:inset(0 1% 0 7%) }
@keyframes pop { from { transform:scale(.6); opacity:0 } }
.center {
  position: absolute;
  top: 2cqw;
  left: 50%;
  transform: translateX(-50%);
  text-align: center;
}
.timer {
  font-size: 4.65cqw;
  display: flex;
  justify-content: center;
}
.timer.low {
  animation: blink-digits 0.5s steps(2) infinite;
}
@keyframes blink-digits {
  50% {
    filter: hue-rotate(-50deg) brightness(1.4);
  }
}
.round {
  position: relative;
  margin-top: 1.48cqw;
  font-size: .88cqw;
  width: 10.4cqw;
  height: 2cqw;
  color: #c8d6ff;
  background: #070519;
  clip-path: polygon(0 0,100% 0,88% 100%,12% 100%);
}
.round::before {
  inset: 7% 3%;
  background: linear-gradient(160deg,#b9ccff,#303360,#aabcf3);
}
.round::after {
  inset: 15% 5%;
  background: linear-gradient(#262546,#080921);
}
.combo {
  position: absolute;
  top: 12cqw;
  opacity: 0;
  transition: opacity 0.2s ease;
}
.p1 .combo {
  left: 1.9cqw;
}
.p2 .combo {
  right: 1.9cqw;
  text-align: right;
}
.combo.show {
  opacity: 1;
}
.combo.bump .combo-hits {
  animation: bump 0.18s ease-out;
}
.combo-hits {
  /* digit height */
  font-size: 3.2cqw;
  display: flex;
  align-items: flex-end;
  gap: 0.4cqw;
  color: var(--p1);
  text-shadow:
    0.2cqw 0.2cqw 0 var(--ink),
    -0.1cqw -0.1cqw 0 var(--ink);
}
.combo-word {
  font-size: 0.42em;
  margin-bottom: 0.18em;
}
.p2 .combo-hits,
.p2 .combo-damage {
  justify-content: flex-end;
}
.p2 .combo-hits {
  color: var(--p2);
}
.combo-damage {
  margin-top: 0.4cqw;
  font-size: 1.8cqw;
  display: flex;
  align-items: flex-end;
  gap: 0.4cqw;
  text-shadow: 0.15cqw 0.15cqw 0 var(--ink);
}
.combo-name {
  margin-top: 0.4cqw;
  font-size: 0.85cqw;
  color: var(--cyan);
  text-shadow: 0.15cqw 0.15cqw 0 var(--ink);
}
.callout {
  position: absolute;
  top: 19cqw;
  font-size: 1.1cqw;
  color: #fff;
  text-shadow: 0.2cqw 0.2cqw 0 var(--ink);
  opacity: 0;
}
.p1 .callout {
  left: 0.5cqw;
}
.p2 .callout {
  right: 0.5cqw;
}
.callout.show {
  animation: callout 1.2s ease-out forwards;
}
.announce {
  position: absolute;
  top: 38%;
  left: 0;
  right: 0;
  text-align: center;
}
.announce-main {
  font-size: 7cqw;
  color: var(--p1);
  text-shadow:
    0.35cqw 0.35cqw 0 var(--p2),
    0.7cqw 0.7cqw 0 var(--ink);
  transform: rotate(-4deg);
  opacity: 0;
}
.announce-main.p2 {
  color: var(--p2);
  text-shadow:
    0.35cqw 0.35cqw 0 var(--p1),
    0.7cqw 0.7cqw 0 var(--ink);
}
.announce-main.show {
  animation: announce 0.4s cubic-bezier(0.2, 1.6, 0.4, 1) forwards;
}
.announce-sub {
  margin-top: 1cqw;
  font-size: 1.4cqw;
  text-shadow: 0.2cqw 0.2cqw 0 var(--ink);
}
@keyframes announce {
  from {
    opacity: 0;
    transform: rotate(-4deg) scale(0.3);
  }
  to {
    opacity: 1;
    transform: rotate(-4deg) scale(1);
  }
}
@keyframes bump {
  from {
    transform: scale(1.35);
  }
}
@keyframes callout {
  0% {
    opacity: 0;
    transform: translateY(1cqw);
  }
  15% {
    opacity: 1;
    transform: translateY(0);
  }
  80% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
@keyframes glow {
  to {
    filter: brightness(1.3);
  }
}
@keyframes blink {
  50% {
    color: var(--danger);
  }
}
@media (prefers-reduced-motion: reduce) {
  .count, .call-art { animation: none; }
  .announce-main.show,
  .callout.show,
  .combo.bump .combo-hits {
    animation-duration: 0.01s;
  }
}
</style>
