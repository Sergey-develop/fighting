import type { GameEvent } from '../core/events'
import type { Fighter } from '../combat/fighter'
import type { PlayerSlot } from '../core/types'
import { COMBAT_CONFIG } from '../core/config'

/** Presentation inside the existing KO slow motion. No extra input or simulation phase. */
export const BREAK_TICK = 30
export const END_TICK = COMBAT_CONFIG.rounds.koFreezeFrames

export class Fatality {
  age = 0

  private constructor(readonly winner: PlayerSlot) {}

  static fromKO(event: GameEvent, decisiveWinner: PlayerSlot | null, fighters: readonly [Fighter, Fighter]): Fatality | null {
    if (event.type !== 'ko' || event.impact !== 'special' || event.slot !== decisiveWinner) return null
    // At 0.35x the usual 14-tick hitstop would hold both sprites still for 667 ms.
    // Only trim the pause once the result is locked, leaving the KO clock intact.
    for (const f of fighters) f.hitstop = Math.min(f.hitstop, 3)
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
