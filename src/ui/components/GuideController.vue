<script setup lang="ts">
import { eventArt } from '@/game/assets/interface'
import { PAD } from '@/game/input/bindings'
import { padLabel, padPoints, touchPoints } from './guide-layout'

defineProps<{ touch: boolean; xbox: boolean }>()
const xboxButtons = [PAD.X, PAD.Y, PAD.B, PAD.A, PAD.LB, PAD.RB, PAD.LT, PAD.RT]
</script>
<template>
  <g aria-hidden="true" text-anchor="middle" dominant-baseline="central" fill="white">
    <defs>
      <linearGradient id="shell" x2=".22" y2="1">
        <stop stop-color="#455076"/><stop offset=".3" stop-color="#111738"/><stop offset=".8" stop-color="#070920"/><stop offset="1" stop-color="#242b52"/>
      </linearGradient>
    </defs>
    <g v-if="touch">
      <rect x="389" y="307" width="822" height="357" rx="66" fill="#06041a" stroke="#01010f" stroke-width="20" />
      <rect x="389" y="307" width="822" height="357" rx="66" fill="url(#shell)" stroke="#ff1987" stroke-width="6" />
      <rect x="405" y="323" width="790" height="325" rx="49" fill="url(#micro)" stroke="#909ac9" stroke-width="3" />
      <path d="M732 633H868" stroke="white" stroke-width="6" stroke-linecap="round" />
      <g v-for="([x,y,label],id) in touchPoints" :key="id" :transform="'translate('+x+','+y+')'">
        <circle :r="id==='pause'?26:47" fill="#070727" :stroke="x<810?'#ffd500':'#ff1582'" stroke-width="6" />
        <text :font-size="label.length>1?18:32">{{ label }}</text>
      </g>
    </g>
    <g v-else>
      <image :href="eventArt('guide-pad')" x="480" y="264" width="640" height="427" />
      <template v-if="xbox">
        <g v-for="code of xboxButtons" :key="code" :transform="'translate('+padPoints[code]!.join(' ')+')'">
          <circle :r="code <= PAD.Y ? 18 : 15" :fill="code <= PAD.Y ? '#efefff' : '#060d26'" />
          <text :font-size="code <= PAD.Y ? 28 : 17" :fill="code <= PAD.Y ? '#091435' : 'white'">{{ padLabel(code,true) }}</text>
        </g>
      </template>
    </g>
  </g>
</template>
