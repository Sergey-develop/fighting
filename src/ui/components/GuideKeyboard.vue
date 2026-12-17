<script setup lang="ts">
import type { Key } from './guide-layout'

defineProps<{ keys: Key[]; colors: Map<string,string>; active: string[] }>()
</script>

<template>
  <g stroke-linejoin="round" text-anchor="middle" aria-hidden="true">
    <defs>
      <linearGradient id="frame" x2="1" y2=".2">
        <stop stop-color="#fff769" /><stop offset=".24" stop-color="#ffbc00" />
        <stop offset=".49" stop-color="#fff" /><stop offset=".72" stop-color="#ff138b" /><stop offset="1" stop-color="#ff58b9" />
      </linearGradient>
      <linearGradient id="cap" x2=".15" y2="1">
        <stop stop-color="#424e79" /><stop offset=".45" stop-color="#212949" /><stop offset="1" stop-color="#10142f" />
      </linearGradient>
      <linearGradient id="goldKey" x2="0" y2="1">
        <stop stop-color="#fffaaa" /><stop offset=".4" stop-color="#fff029" /><stop offset="1" stop-color="#ffb400" />
      </linearGradient>
      <linearGradient id="pinkKey" x2="0" y2="1">
        <stop stop-color="#ff91cb" /><stop offset=".38" stop-color="#ff168e" /><stop offset="1" stop-color="#d60060" />
      </linearGradient>
    </defs>
    <path d="M383 307H1217L1242 332V627L1215 656H385L358 627V332Z" stroke="#060317" stroke-width="23" fill="#06041a"/>
    <path d="M383 307H1217L1242 332V627L1215 656H385L358 627V332Z" stroke="url(#frame)" stroke-width="8" fill="#2c3158"/>
    <path d="M384 312H1216L1235 333V612L1210 634H390L365 612V333Z" stroke="#8690bc" stroke-width="3" fill="#121632" />
    <rect x="372" y="326" width="856" height="299" fill="#07091c" rx="8" />
    <path d="M405 643H699L710 650H415Z M1195 643H901L890 650H1185Z" fill="url(#frame)"/>
    <path v-for="i in 9" :key="i" :transform="'translate('+(716+i*15)+',639)'" d="M0 0H9L4 10H-5Z" :fill="i<5?'#ffcd08':'#ff087b'" />
    <g v-for="key in keys" :key="key.code" :data-key="key.code" :data-mapped="colors.has(key.code) || undefined"
       :transform="'translate('+key.x+','+key.y+')'" :class="{ pressed: active.includes(key.code) }">
      <g :transform="'translate('+(-key.width/2)+','+(-key.height/2)+')'">
        <rect :width="key.width" :height="key.height" rx="6" stroke="#040218" stroke-width="3"
              :fill="colors.has(key.code) ? colors.get(key.code)==='gold' ? '#b65308':'#83064b' : '#090921'" />
        <rect :width="key.width-2" :height="key.height-8" x="1" y="1" rx="6" class="surface"
              :fill="colors.has(key.code) ? 'url(#'+colors.get(key.code)+'Key)' : 'url(#cap)'"
              :stroke="colors.has(key.code) ? '#fff' : '#55628e'" :stroke-width="colors.has(key.code)?3:1.6" />
        <path :d="'M6 4H'+(key.width-6)" stroke="#fff" stroke-opacity=".34" stroke-width="2" />
      </g>
      <text y="-1" dominant-baseline="central" :x="key.code==='Escape'?3:0"
            :fill="colors.has(key.code)? colors.get(key.code)==='gold'?'#10051d':'white':'#bdc8ed'"
            :font-size="Math.min(colors.has(key.code)?33:21,(key.width-7)/(key.label.length*.75))"
            :stroke="colors.get(key.code)==='pink'?'#840042':'none'" stroke-width="3" paint-order="stroke">{{ key.label }}</text>
    </g>
  </g>
</template>

<style scoped>
.pressed .surface { fill:white; stroke:#fff }
.pressed text { fill:#160822; stroke:none }
</style>
