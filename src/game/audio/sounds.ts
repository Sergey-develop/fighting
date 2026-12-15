/** Every sound the game can request. Files are optional (see AudioManager). */
export const SOUND_IDS = [
  'ui-move',
  'ui-confirm',
  'ui-back',
  'jump',
  'land',
  'whiff-light',
  'whiff-heavy',
  'whiff-kick',
  'special-charge',
  'hit-light',
  'hit-kick',
  'hit-heavy',
  'hit-special',
  'block',
  'guard-break',
  'ko',
  'round',
  'fight',
] as const

export type SoundId = (typeof SOUND_IDS)[number]

export const MUSIC_IDS = ['menu', 'select', 'vs', 'fight', 'arcade'] as const
export type MusicId = (typeof MUSIC_IDS)[number]

export function arenaMusic(location: string): 'fight' | 'arcade' {
  return ['vdnh', 'krasnaya-polyana', 'barvikha'].includes(location) ? 'arcade' : 'fight'
}

const ROUNDS = ['round-1', 'round-2', 'round-3', 'round-4'] as const
export const CALLS = ['countdown', ...ROUNDS, 'win', 'lose', 'perfect', 'boss-rain', 'finish-him', 'fatality'] as const
export type Call = typeof CALLS[number]

export function roundCall(round: number): Call {
  return ROUNDS[round - 1] ?? 'round-4'
}
