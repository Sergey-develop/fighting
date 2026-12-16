<script setup lang="ts">
import { eventArt } from '@/game/assets/interface'
import { computed, ref } from 'vue'
import { audioManager } from '@/game/audio/audio-manager'
import { hasMenu } from '@/game/input/actions'
import { inputManager, type PromptStyle } from '@/game/input/input-manager'
import { useMenuInput } from '../use-menu-input'
import ButtonPrompt from './ButtonPrompt.vue'

const props = defineProps<{
  disconnected: [boolean, boolean]
  /** online: the match keeps running behind the menu and can't be restarted */
  online?: boolean
}>()
const emit = defineEmits<{
  resume: []
  restart: []
  quit: []
}>()

const missing = computed(() => props.disconnected.findIndex((d) => d))
const items = computed(() =>
  props.online
    ? [
        { label: 'Продолжить', run: () => emit('resume'), disabled: false },
        { label: 'Выйти', run: () => emit('quit'), disabled: false },
      ]
    : [
        { label: 'Продолжить', run: () => emit('resume'), disabled: missing.value >= 0 },
        { label: 'Начать заново', run: () => emit('restart'), disabled: false },
        { label: 'Выйти', run: () => emit('quit'), disabled: false },
      ],
)
const focus = ref(0)
/** prompts follow the device that was pressed last */
const promptStyle = ref<PromptStyle>(inputManager.promptStyle)

function move(dir: 1 | -1): void {
  const n = items.value.length
  focus.value = (focus.value + dir + n) % n
  audioManager.play('ui-move')
}

function activate(i: number): void {
  const item = items.value[i]
  if (!item || item.disabled) return
  audioManager.play('ui-confirm')
  item.run()
}

useMenuInput(({ any }) => {
  if (inputManager.promptStyle !== promptStyle.value) promptStyle.value = inputManager.promptStyle
  if (hasMenu(any, 'up')) move(-1)
  if (hasMenu(any, 'down')) move(1)
  if (hasMenu(any, 'confirm')) activate(focus.value)
  if (hasMenu(any, 'back') && missing.value < 0) {
    audioManager.play('ui-back')
    emit('resume')
  }
})
</script>

<template>
  <div class="pause">
    <img class="heading" :src="eventArt('pause')" alt="Пауза" />

    <p v-if="missing >= 0" class="warn">
      Контроллер игрока {{ missing + 1 }} отключён — подключите его, чтобы продолжить
    </p>

    <ul class="items">
      <li v-for="(item, i) in items" :key="item.label" class="row" :class="{ focused: focus === i }">
        <button
          class="btn comic"
          :class="{ focused: focus === i }"
          :disabled="item.disabled"
          @mouseenter="focus = i"
          @click="activate(i)"
        >
          <span class="label" :class="{ caption: item.label !== 'Начать заново', exit: item.label === 'Выйти' }">{{ item.label }}</span>
        </button>
      </li>
    </ul>

    <div class="legend">
      <ButtonPrompt action="confirm" :device="promptStyle" /> Выбрать
      <ButtonPrompt class="gap" action="back" :device="promptStyle" /> Назад
    </div>
  </div>
</template>

<style scoped>
.pause {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.6cqw;
  background:rgba(3,3,14,.72);
}
.heading { width:41cqw; }
.warn {
  margin: 0;
  font-size: 0.8cqw;
  color: #fff;
  background: var(--ink);
  padding: 0.6cqw 1.2cqw;
  border: 0.2cqw solid var(--p2);
}
.items {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1.1cqw;
}
.btn.comic { width:32cqw; height:5.85cqw; font-size:1.4cqw }
.caption {
  display:block; margin:auto; width:19cqw; height:2.55cqw; font-size:0;
  background:url('/assets/ui/event/lighttext.webp') 50% 19% / 100% auto no-repeat;
}
.caption.exit { background-position-y:91% }
.comic:is(.focused,:hover,:focus-visible):not(:disabled) .caption { background-image:url('/assets/ui/event/darktext.webp') }
.legend {
  margin-top: 0.6cqw;
  display: flex;
  align-items: center;
  gap: 0.6cqw;
  font-size: 0.85cqw;
  text-transform: uppercase;
  padding: 0.6cqw 1.4cqw;
  background: rgba(10, 6, 28, 0.75);
}
.legend .gap {
  margin-left: 1.6cqw;
}
</style>
