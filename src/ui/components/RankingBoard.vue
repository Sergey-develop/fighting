<script setup lang="ts">
import { computed } from 'vue'
import { eventArt } from '@/game/assets/interface'
import { localScores, sharedScores, shared, message } from '../ranking'
defineProps<{ result?: { name: string; points: number } }>()
defineEmits<{ close: [] }>()
const rows = computed(() => {
  const scores = shared.value ? sharedScores.value : localScores.value
  return Array.from({ length: 10 }, (_, i) => scores[i])
})
</script>

<template>
  <div class="screen board">
    <img class="leaders" :src="eventArt('leaders')" alt="Таблица лидеров" />
    <div class="ranking" :style="{ backgroundImage:'url(' + eventArt('board') + ')' }">
      <div class="caption">{{ shared ? 'Общий рейтинг' : 'На этом устройстве' }} · Очки на Боссе</div>
      <ol>
        <li v-for="(row,i) in rows" :key="i" :class="{ highlight: row && row.name === result?.name }">
          <span>{{ row?.name ?? '—' }}</span><b>{{ row?.points }}</b>
        </li>
      </ol>
    </div>
    <p v-if="result" class="result">{{ result.name }} <b>+{{ result.points }}</b></p>
    <p v-else class="result">Победи в дуэли и набери очки на Боссе</p>
    <p class="hint">{{ message || 'В зачёт идёт лучший результат каждого игрока' }}</p>
    <button class="btn comic focused" @click="$emit('close')">{{ result ? 'Дальше' : 'Назад' }}</button>
  </div>
</template>

<style scoped>
.board { background:linear-gradient(120deg,#0d062678,#08091c99) }
.leaders { position:absolute; top:.25cqw; width:33cqw; z-index:1 }
.ranking { position:relative; margin-top:8.5cqw; width:66cqw; aspect-ratio:1686/933; background-size:contain }
.caption { position:absolute; top:25%; left:50%; transform:translateX(-50%); white-space:nowrap; padding:.7cqw 1.5cqw;
  background:#100b28; border:.15cqw solid #ff3796; font-size:.85cqw; box-shadow:0 .22cqw #050313 }
ol { position:absolute; inset:42.5% 7.7% 10% 17.5%; list-style:none; margin:0; padding:0; display:grid;
  grid-template:repeat(5,1fr)/repeat(2,minmax(0,1fr)); grid-auto-flow:column; column-gap:18% }
li { display:flex; align-items:center; justify-content:space-between; font-size:1.04cqw; gap:.3cqw }
li span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font:900 1.65cqw Arial,sans-serif }
b,.highlight { color:var(--p1) }
p { margin:.28cqw auto .48cqw; font-size:1.02cqw }
.hint { color:white; font-size:.76cqw }
</style>
