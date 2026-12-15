import type { GameEvent } from '../core/events'
import type { PlayerSlot } from '../core/types'
import { COMBAT_CONFIG } from '../core/config'

/** Presentation inside the existing KO slow motion. No extra input or simulation phase. */
export const BREAK_TICK = 30
export const END_TICK = COMBAT_CONFIG.rounds.koFreezeFrames

export class Fatality {
  age = 0

  private constructor(readonly winner: PlayerSlot) {}

  static fromKO(event: GameEvent, decisiveWinner: PlayerSlot | null): Fatality | null {
    if (event.type !== 'ko' || event.impact !== 'special' || event.slot !== decisiveWinner) return null
    return new Fatality(event.slot)
  }

  get call(): 'finish-him' | 'fatality' | null {
    if (this.age === 0) return 'finish-him'
    if (this.age === BREAK_TICK) return 'fatality'
    return null
  }

  advance(): void {
    if (this.age < END_TICK) this.age++
  }
}
