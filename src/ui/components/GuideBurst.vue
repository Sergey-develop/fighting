<script setup lang="ts">
import { eventArt } from '@/game/assets/interface'
</script>

<template>
  <g aria-hidden="true">
    <defs>
      <linearGradient id="metal" x2="0" y2="1">
        <stop stop-color="#fff" /><stop offset=".32" stop-color="#ffeb00" />
        <stop offset=".65" stop-color="#ffbb00" /><stop offset="1" stop-color="#e73300" />
      </linearGradient>
      <linearGradient id="plasma" x2="0" y2="1">
        <stop stop-color="#ffd6fb" /><stop offset=".32" stop-color="#ff138e" />
        <stop offset="1" stop-color="#bf005e" />
      </linearGradient>
      <pattern id="micro" width="5" height="5" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.1" fill="#ab87e0" />
      </pattern>
      <g id="chevrons">
        <rect x="-66" y="-35" width="132" height="70" rx="14" fill="#060d26" />
        <path d="M-50 -26H-20L7 0 -20 26H-50L-23 0Z M-4 -26H26L53 0 26 26H-4L23 0Z" fill="url(#metal)" />
      </g>
    </defs>
    <image :href="eventArt('guide-flash')" x="226" y="95" width="1153" height="727" />
    <!-- The exported title includes a combo that does not trigger a finisher in this game. -->
    <g transform="translate(431 4) scale(.45)">
      <image :href="eventArt('guide-fatality')" width="1640" height="672" />
      <use href="#chevrons" transform="translate(386 430)" />
      <use href="#chevrons" transform="translate(1261 430) scale(-1 1)" />
      <path d="M621 480H1020L1076 560H567Z" fill="#060622" />
      <text x="820" y="543" text-anchor="middle" font-size="54" textLength="440" lengthAdjust="spacingAndGlyphs" fill="white">ПОСЛЕ ПОБЕДЫ В ДУЭЛИ</text>
    </g>
  </g>
</template>
