<script setup lang="ts">
import HowToPlay from '../components/HowToPlay.vue'
import { onMounted, ref } from 'vue'
import { eventArt } from '@/game/assets/interface'
import { hasMenu } from '@/game/input/actions'
import { nick } from '@/game/storage/leaderboard'
import { configured, guestRanking, players, prepareLogin, signIn, type Identity } from '../ranking'
import { app, go } from '../store'
import { useMenuInput } from '../use-menu-input'

const props = defineProps<{ mode: 'ai' | 'versus' | 'online' }>()
const guide = ref(false)
const guidePanel = ref<InstanceType<typeof HowToPlay>>()
const names = ref(['', ''])
const users = ref<(Identity | null)[]>([null, null])
const count = props.mode === 'versus' ? 2 : 1
const error = ref('')
const waiting = ref(false)
const options = ref<Awaited<ReturnType<typeof prepareLogin>>>(null)

async function prepare() {
  options.value = null
  try { options.value = await prepareLogin() }
  catch { error.value = 'Telegram недоступен. Можно сыграть как гость.' }
}
onMounted(prepare)
async function authorize(index: number) {
  if (!options.value || waiting.value) return
  waiting.value = true
  error.value = ''
  try {
    const player = await signIn(options.value)
    if (users.value.some(p => p?.name === player.name)) throw new Error('Already signed in')
    users.value[index] = player
  } catch { error.value = 'Вход не выполнен. Попробуй ещё раз или сыграй как гость.' }
  finally { waiting.value = false; void prepare() }
}
function begin() {
  if (waiting.value) return
  const player = (i: number) => {
    const name = nick(names.value[i] ?? '')
    if (guestRanking && !name && i < count) {
      names.value[i] = 'Гость-' + crypto.getRandomValues(new Uint32Array(1))[0]!.toString(36)
    }
    return users.value[i] ?? { name: nick(names.value[i] ?? '') || 'Игрок ' + (i + 1) }
  }
  const first = player(0), second = player(1)
  if (count === 2 && first.name.toLowerCase() === second.name.toLowerCase()) {
    error.value = 'Выберите разные ники'
    return
  }
  players.value = [first, second]
  guide.value = true
}
function proceed() {
  if (props.mode === 'online') go('online')
  else { app.mode = props.mode; go('select') }
}
useMenuInput(({ any }) => {
  if (guide.value) return guidePanel.value?.navigate(any)
  if (hasMenu(any, 'back')) go('menu')
  else if (hasMenu(any, 'confirm')) begin()
})
</script>

<template>
  <HowToPlay v-if="guide" ref="guidePanel" :mode="mode" @back="guide = false" @proceed="proceed" />
  <form v-else class="screen dim login" @submit.prevent="begin" @keydown.esc.prevent="go('menu')">
    <img class="brand" :src="eventArt('brand')" alt="Event Fighter" />
    <div class="slots">
      <section v-for="i in count" :key="i" class="panel profile">
        <img :src="eventArt('player'+i)" :alt="'Игрок '+i" />
        <template v-if="users[i-1]">
          <strong>{{ users[i-1]?.name }}</strong>
          <button type="button" class="change" @click="users[i-1] = null">Сменить игрока</button>
        </template>
        <template v-else>
          <button v-if="configured" type="button" class="telegram" :disabled="!options || waiting" @click="authorize(i-1)">Войти через Telegram</button>
          <input v-model="names[i-1]" :aria-label="'Ник игрока '+i" maxlength="18" autocomplete="off" spellcheck="false"
            :placeholder="guestRanking ? 'Твой ник' : 'Твой ник в Telegram'" />
        </template>
      </section>
    </div>
    <p role="status">{{ error || (guestRanking ? 'Ник и лучший счёт увидят все. Без ника игра выдаст гостевой.' : configured ? 'С Telegram ник и рекорд попадут в общий рейтинг. Гости играют локально.' : 'Гостевой режим · Вход не требуется · Рекорды на этом устройстве') }}</p>
    <button class="btn comic focused" type="submit" :disabled="waiting">Дальше</button>
    <button type="button" class="back game-back" @click="go('menu')">← Назад</button>
  </form>
</template>

<style scoped>
.login { justify-content:center; gap:1.55cqw }
.login>* { position:relative }
.brand { width:27cqw }
.slots { display:flex; gap:3cqw }
.profile { display:grid; justify-items:center; gap:1.25cqw; padding:1cqw 2.4cqw 2.5cqw; width:36cqw }
.profile:nth-child(2) { border-color:var(--p2) }
.profile img { width:19cqw }
input, .telegram, .change { background:#060b1e; color:white; border:.17cqw solid #6168a0; text-align:center; font:inherit; font-size:1cqw; padding:1.2cqw; width:100%; user-select:text }
input::placeholder { color:#b0b7d3 }
button { cursor:pointer }
.telegram { background:#086ba6; border-color:#70ceff }
.login .back { position:absolute; top:auto; bottom:2cqw; left:2cqw }
p { font-size:.83cqw; text-align:center }
strong { font-size:1.4cqw; color:var(--p1) }
</style>
