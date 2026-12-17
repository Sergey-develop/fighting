<template>
  <g aria-hidden="true">
    <defs>
      <radialGradient id="pop">
        <stop stop-color="#fffddd" /><stop offset=".54" stop-color="#ffec00" />
        <stop offset=".78" stop-color="#ff8a08" /><stop offset="1" stop-color="#fa007e" />
      </radialGradient>
      <linearGradient id="metal" x2="0" y2="1">
        <stop stop-color="#fff" /><stop offset=".32" stop-color="#ffeb00" />
        <stop offset=".65" stop-color="#ffbb00" /><stop offset="1" stop-color="#e73300" />
      </linearGradient>
      <linearGradient id="plasma" x2="0" y2="1">
        <stop stop-color="#ffd6fb" /><stop offset=".32" stop-color="#ff138e" />
        <stop offset="1" stop-color="#bf005e" />
      </linearGradient>
      <pattern id="tone" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <circle cx="3" cy="3" r="1.75" fill="#14031c" />
      </pattern>
      <pattern id="micro" width="5" height="5" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.1" fill="#ab87e0" />
      </pattern>
      <path id="burst" d="M197 455 359 322 284 236 476 265 411 133 622 192 630 130 837 190 1010 128 1090 185 1289 149 1247 274 1406 298 1347 412 1380 601 1265 609 1302 737 1071 767 997 736 883 797 769 759 541 764 356 737 296 641 219 600Z" />
      <path id="spark" d="M0 -43 Q3 -4 32 0 Q4 3 0 42 Q-4 3 -32 0 Q-3 -5 0 -43" fill="white" stroke="#fd097d" stroke-width="4" />
      <g id="bolts">
        <path d="M223 390 362 197 279 230 477 105 424 176 573 146 340 311 407 241Z
          M251 581 182 716 333 638 270 784 512 619 408 631 446 569Z
          M344 609 307 753 558 738 489 784 783 718 683 700 627 677Z" fill="#ffdc00" stroke="#080118" stroke-width="17" />
        <path d="M239 369 386 173 313 207 447 124 395 190 544 155 352 285 428 223Z
          M288 580 208 690 359 613 294 753 492 629 392 645 425 581Z
          M362 619 318 742 596 728 535 765 758 721 697 706 627 691Z" fill="#ff9a00" stroke="#fff820" stroke-width="8" />
        <path fill="white" d="M257 344 409 155 380 205 509 167 378 257 446 211Z M216 687 344 540 289 632 398 579 326 717 458 644 357 674 433 554Z M332 731 408 654 381 710 672 702 579 720Z" />
        <path d="M249 311 364 162 300 187 552 88 498 135 654 141 457 209 490 170 376 183 413 136Z
          M331 132 470 132 396 72 624 132 484 132 525 171Z
          M180 478 297 555 210 529 249 571 178 625 212 566 174 570Z
          M280 714 420 657 370 716 583 705 392 758 448 696Z" fill="#ff008d" stroke="#080118" stroke-width="10" />
        <path d="M285 268 388 149 356 154 502 105 454 146 553 146 407 166 457 124Z M409 100 471 124 456 108 558 129Z M381 727 492 712 415 736 462 695Z" fill="#fff" />
        <path d="M355 119 311 84 393 111 345 102Z M273 282 228 269 247 321Z M250 660 189 756 282 687 221 715Z M478 771 424 795 449 767Z" fill="#ffcd00" stroke="#100321" stroke-width="5" />
      </g>
    </defs>
    <use href="#burst" stroke="#080119" stroke-width="28" fill="url(#pop)" />
    <use href="#burst" stroke="#fff326" stroke-width="9" fill="url(#tone)" fill-opacity=".64" />
    <g transform="translate(800 451) scale(1.48 .8)">
      <path v-for="i in 44" :key="i" :transform="'rotate('+i*360/44+')'" d="M0 0 378 -10 370 13Z" fill="#fff9ac" :opacity="i%3 ? .28 : .54" />
    </g>
    <use href="#bolts" />
    <use href="#bolts" transform="translate(1600) scale(-1 1)" />
    <use href="#spark" transform="translate(311 239) scale(.8)" />
    <use href="#spark" transform="translate(1240 181) scale(.74)" />
    <use href="#spark" transform="translate(350 725)" />
    <use href="#spark" transform="translate(1113 735) scale(.76)" />
    <use href="#spark" transform="translate(1310 752) scale(.5)" />
    <g transform="translate(800 156)">
      <path d="M-349 2 -402 -44 -310 -28 -341 -66 -150 -57 -178 -108 -55 -71 -83 -131 0 -87 81 -132 49 -65 172 -101 156 -61 333 -75 307 -31 393 -51 325 22 231 63 -214 61Z" fill="#ff0080" stroke="#070014" stroke-width="9" />
      <path d="M-340 0 -320 -51 -177 -37 -146 -57 146 -57 176 -37 320 -51 340 0 268 78 135 78 116 96 -116 96 -135 78 -268 78Z" fill="#08051b" stroke="#090015" stroke-width="30" />
      <path id="crown" d="M-335 0 -284 -51 -177 -51 -154 -69 154 -69 177 -51 284 -51 335 0 266 78 236 78 216 96 -216 96 -236 78 -266 78Z" fill="#10091e" stroke="#ff0089" stroke-width="20"/>
      <use href="#crown" stroke="white" stroke-width="10" fill="url(#micro)" fill-opacity=".26" />
      <path d="M-325 0 -278 -44 -165 -44 M165 -44 278 -44 325 0 M-277 69H-231 M231 69H277" fill="none" stroke="#fff" stroke-width="5" />
      <g v-for="dir in [-1,1]" :key="dir" :transform="'scale('+dir+' 1)'">
        <path d="M-350 35 -311 -26 -234 -23 -262 4 -207 -6 -299 58 -275 21Z" stroke="#070014" stroke-width="9" fill="#ffea00" />
        <path d="M-332 22 -305 -18 -258 -20 -278 9 -232 4 -278 38 -263 14Z" fill="white" />
        <path d="M-127 -44 -63 -54 -125 -94 -55 -72 -72 -129 -22 -93 0 -147 0 -15Z" fill="#ff0088" stroke="#0a0219" stroke-width="7" />
        <path d="M-115 -45 -54 -51 -94 -80 -34 -57 -51 -100 -14 -69 0 -132 0 -22Z" fill="#fff" />
      </g>
      <g transform="translate(0 -65)" stroke="#10031b" stroke-width="6">
        <path d="M-28 15 C-63 -56 63 -56 28 15 L17 20 15 34 -15 34 -17 20Z" fill="#fff" stroke="#ff0080" stroke-width="17"/>
        <path d="M-28 15 C-63 -56 63 -56 28 15 L17 20 15 34 -15 34 -17 20Z" fill="white" />
        <path fill="#09021a" stroke="none" d="M-23 -7 Q-4 -1 -4 8 Q-24 19 -23 -7 M23 -7 Q4 -1 4 8 Q24 19 23 -7 M0 7 5 17 -5 17Z M-9 24H-4V36H-9Z M4 24H9V36H4Z" />
      </g>
      <text y="38" text-anchor="middle" font-size="82" textLength="405" lengthAdjust="spacingAndGlyphs" fill="url(#metal)" stroke="#090119" stroke-width="11" paint-order="stroke">FATALITY</text>
      <text y="72" text-anchor="middle" font-size="24" fill="white" textLength="430" lengthAdjust="spacingAndGlyphs">ЗАВЕРШИ МАТЧ СПЕЦПРИЁМОМ</text>
    </g>
  </g>
</template>
