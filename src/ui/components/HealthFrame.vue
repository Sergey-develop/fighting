<script setup lang="ts">
import type { PlayerSlot } from '@/game/core/types'

const props = defineProps<{ slot: PlayerSlot }>()
const id = 'hp' + props.slot
const paint = (key: string) => 'url(#' + id + key + ')'
</script>

<template>
  <!-- Left half of the 1068-wide combat layout. The second player mirrors the whole frame. -->
  <svg viewBox="0 0 470 112" aria-hidden="true" fill="none" stroke="#080515" stroke-width="2.5">
    <defs>
      <linearGradient :id="id + 'rim'" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop stop-color="#fff" />
        <stop offset=".13" stop-color="var(--shine)" />
        <stop offset=".53" stop-color="var(--accent)" />
        <stop offset=".84" stop-color="var(--edge)" />
        <stop offset="1" stop-color="var(--shine)" />
      </linearGradient>
      <linearGradient :id="id + 'rail'" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop stop-color="var(--shine)" />
        <stop offset=".18" stop-color="#fff" />
        <stop offset=".56" stop-color="var(--rail)" />
        <stop offset=".87" stop-color="var(--shine)" />
        <stop offset="1" stop-color="var(--rail)" />
      </linearGradient>
      <linearGradient :id="id + 'panel'">
        <stop stop-color="var(--edge)" />
        <stop offset=".26" stop-color="#100d25" />
        <stop offset=".67" stop-color="#09081b" />
        <stop offset="1" stop-color="var(--edge)" />
      </linearGradient>
      <pattern :id="id + 'dots'" width="4" height="4" patternUnits="userSpaceOnUse" stroke="none" fill="var(--accent)">
        <circle cx="1" cy="1" r=".75" />
        <circle cx="3" cy="3" r=".75" />
      </pattern>
    </defs>

    <!-- Player tab, inset metal rail and dark well behind the live health fill. -->
    <path d="M91 15H233L253 40H112Z" :fill="paint('panel')" />
    <path d="M97 17H232L249 38H112Z" :fill="paint('dots')" stroke="none" />
    <path d="M104 16H233L249 36" stroke="var(--accent)" stroke-width="1.6" />
    <path d="M119 37H322L325 39H444L465 71H116Z" :fill="paint('rail')" />
    <path d="M125 44H439L453 65H122Z" fill="#100c22" stroke-width="3" />
    <path d="M148 41H443L461 68M148 68H321" stroke="#fff" stroke-width="1.6" />
    <path d="M323 40H444L459 63L442 42H326Z" fill="var(--shine)" stroke="none" />

    <!-- Halftone portrait surround and the pointed joint with the health bar. -->
    <path d="M14 56L48 26H117L156 65L129 89H15L22 72Z" :fill="paint('rim')" />
    <path d="M21 57L50 31H115L148 65L125 85H22L28 72Z" :fill="paint('panel')" />
    <path d="M22 57L51 32H115L147 65L125 84H23L29 72Z" :fill="paint('dots')" stroke="none" opacity=".38" />
    <path d="M19 54L50 28H111L152 65L140 77M18 60L24 72L19 85" stroke="var(--shine)" stroke-width="1.8" />
    <path d="M100 8L119 22L115 14L142 41L130 38L148 57L111 30L117 30Z" :fill="paint('rim')" stroke-width="1.5" />
    <path d="M105 14L131 35L122 31L137 46" stroke="#fff" stroke-width="2" />
    <path d="M28 34L38 35L34 30L43 32L40 27L57 28L37 44L28 43L34 40Z" :fill="paint('rim')" stroke-width="1.3" />
    <path d="M32 41L46 32L40 39Z" fill="white" stroke="none" />
  </svg>
</template>
