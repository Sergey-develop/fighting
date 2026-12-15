<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fighterAssetUrl, loadAtlas, type SpriteAtlas } from '@/game/assets/atlas'
import { loadPreview } from '@/game/assets/preview'
import { getFighter } from '@/game/fighters/registry'
import type { LoopAnimation } from '@/game/fighters/types'

const props = defineProps<{
  fighterId: string
  /** which loop animation to show */
  pose: 'idle' | 'win' | 'intro'
  /** mirror (player 2 faces left) */
  flip?: boolean
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
const fallback = ref('')
let atlas: SpriteAtlas | null = null
let activePose: 'idle' | 'win' | 'intro' = 'idle'
let activeId = ''
let raf = 0
let start = 0
let loadToken = 0

async function loadFor(id: string, pose: typeof activePose): Promise<void> {
  const token = ++loadToken
  const def = getFighter(id)
  if (activeId !== id) {
    activeId = id
    atlas = null
    fallback.value = fighterAssetUrl(def.assetDir, 'face-' + def.portraits.select + '.webp')
  }
  function show(a: SpriteAtlas, next: typeof activePose) {
    if (token !== loadToken) return
    atlas = a
    activePose = next
    start = performance.now()
    paint(start)
    fallback.value = ''
  }
  if (pose !== 'idle' && !atlas) {
    void loadPreview(def).then(a => { if (!atlas) show(a, 'idle') }).catch(() => {})
  }
  try {
    const a = pose === 'idle' ? await loadPreview(def).catch(() => loadAtlas(def.assetDir)) : await loadAtlas(def.assetDir)
    show(a, pose)
  } catch { /* Keep the matching portrait or stance if the connection drops. */ }
}

function draw(now: number): void {
  raf = requestAnimationFrame(draw)
  paint(now)
}

function paint(now: number): void {
  const c = canvas.value
  const ctx = c?.getContext('2d')
  if (!c || !ctx || !atlas) return
  const def = getFighter(props.fighterId)
  const anim: LoopAnimation = def.animations[activePose] ?? def.animations.idle
  const tick = Math.max(0, Math.floor(((now - start) / 1000) * 60))
  const n = anim.frames.length
  let i = Math.floor(tick / anim.ticksPerFrame)
  // non-looping poses hold the last frame for a moment, then restart
  i = anim.loop ? i % n : Math.min(i % (n + 6), n - 1)
  const fr = atlas.rows[anim.row - 1]?.[anim.frames[i] ?? 0]
  ctx.clearRect(0, 0, c.width, c.height)
  if (!fr) return
  const scale = Math.min((c.height * 0.95) / fr.h, (c.width * 0.95) / fr.w, 1.4)
  ctx.save()
  ctx.translate(c.width / 2, c.height - 4)
  ctx.scale(props.flip ? -scale : scale, scale)
  ctx.drawImage(atlas.image, fr.x, fr.y, fr.w, fr.h, -fr.ax, -fr.ay, fr.w, fr.h)
  ctx.restore()
}

watch(
  [() => props.fighterId, () => props.pose],
  ([id, pose]) => void loadFor(id, pose),
)

onMounted(() => {
  void loadFor(props.fighterId, props.pose)
  raf = requestAnimationFrame(draw)
})
onBeforeUnmount(() => {
  loadToken++
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div class="preview">
    <img v-if="fallback" :src="fallback" alt="" draggable="false" />
    <canvas v-show="!fallback" ref="canvas" width="560" height="620" />
  </div>
</template>

<style scoped>
.preview, canvas, img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
img { object-fit: scale-down; }
</style>
