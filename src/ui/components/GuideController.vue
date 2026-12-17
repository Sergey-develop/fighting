<script setup lang="ts">
import { padLabel, padPoints, touchPoints } from './guide-layout'

defineProps<{ touch: boolean; xbox: boolean }>()
const pad = 'M595 337 Q515 329 482 414 Q415 570 430 656 Q445 728 511 673 L609 568 Q666 627 723 617 L877 617 Q934 627 991 568 L1089 673 Q1155 728 1170 656 Q1185 570 1118 414 Q1085 329 1005 337 Q800 367 595 337Z'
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
      <g v-for="dir in [-1,1]" :key="dir" :transform="'translate(800) scale('+dir+' 1)'">
        <path d="M138 357L164 270Q175 247 232 253Q262 256 261 307L255 360Z" fill="#0c0821" stroke="#0a0219" stroke-width="12"/>
        <path d="M138 354L158 311Q168 292 258 300L276 348Z" fill="url(#shell)" stroke="#f92086" stroke-width="5"/>
      </g>
      <path :d="pad" fill="url(#shell)" stroke="#070014" stroke-width="36"/>
      <path :d="pad" fill="none" stroke="#ffdb12" stroke-width="15"/>
      <path :d="pad" fill="none" stroke="#fd1282" stroke-width="8"/>
      <path :d="pad" fill="none" stroke="#fff9ee" stroke-width="2"/>
      <path d="M713 375 Q800 364 887 375 L870 480 Q869 493 851 493 H749Q731 493 730 480Z" fill="url(#micro)" stroke="#ee137b" stroke-width="6"/>
      <path d="M788 527L802 504H819L803 519H814L786 548L796 527Z" fill="#ffdb00" />
      <g v-for="x in [611,1000]" :key="x">
        <circle :cx="x" cy="462" r="103" fill="#0a0c23" stroke="#69719a" stroke-width="3"/>
      </g>
      <g v-for="(pt,code) in padPoints" :key="code" :transform="'translate('+pt![0]+','+pt![1]+')'">
        <g v-if="Number(code)===10 || Number(code)===11">
          <circle r="55" fill="#04051a" stroke="#fd2a8e" stroke-width="6"/>
          <circle r="39" fill="url(#shell)" stroke="#646a8c" stroke-width="5"/>
          <circle r="31" fill="url(#micro)" opacity=".55"/>
        </g>
        <g v-else>
          <rect v-if="Number(code)>=12" x="-26" y="-25" width="52" height="50" rx="10" fill="#dde2ff" stroke="#fc0680" stroke-width="4" />
          <circle v-else-if="Number(code)<4" r="30" fill="#030517" stroke="#d8daf5" stroke-width="4" />
          <text :font-size="Number(code)>=8 && Number(code)<10 ? 13 : Number(code)>=4 && Number(code)<8 ? 22 : 36"
                :fill="Number(code)>=12?'#070622':Number(code)<4?['#44d5ff','#ff555d','#ff4cad','#0affda'][Number(code)]:'white'">{{ padLabel(Number(code),xbox) }}</text>
        </g>
      </g>
    </g>
  </g>
</template>
