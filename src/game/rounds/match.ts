import { COMBAT_CONFIG, TICK_RATE } from '../core/config'
import { BREAK_TICK, END_TICK, Fatality } from './fatality'
import { clamp, otherSlot, type PlayerSlot } from '../core/types'
import type { CombatSystem } from '../combat/combat-system'
import type { InputFrame } from '../input/actions'
import type { Fighter } from '../combat/fighter'

export type MatchPhase = 'READY' | 'FIGHT_TEXT' | 'FIGHTING' | 'FINISH' | 'FINISHING' | 'KO' | 'TIME_OVER' | 'ROUND_END' | 'MATCH_END'

/** Outcome of a round: a slot, or 'draw' (double KO / equal HP at time over). */
export type RoundResult = PlayerSlot | 'draw'

export interface MatchOptions {
  roundTimeSeconds: number
  roundsToWin: number
  aiOpponent?: boolean
  inputDelay?: number
}

export const FINISH_TICKS = 5 * TICK_RATE
// A distinct lockstep edge prevents a delayed combat input from confirming a finisher.
export const FINISH_PRESS = 1 << 10

const R = COMBAT_CONFIG.rounds

/**
 * Best-of-N round flow. Drives CombatSystem.controlEnabled and fighter
 * intro, finisher and win states.
 */
export class Match {
  phase: MatchPhase = 'READY'
  phaseFrame = 0
  fatality: Fatality | null = null
  round = 1
  readonly wins: [number, number] = [0, 0]
  timerTicks = 0
  roundResult: RoundResult | null = null
  matchWinner: PlayerSlot | null = null
  /** monotonically increasing; lets the HUD notice phase changes cheaply */
  phaseSerial = 0

  constructor(
    private readonly fighters: readonly [Fighter, Fighter],
    private readonly combat: CombatSystem,
    readonly options: MatchOptions = { roundTimeSeconds: R.roundTimeSeconds, roundsToWin: R.roundsToWin },
  ) {}

  get timeScale(): number {
    return this.phase === 'KO' || this.phase === 'FINISHING' ? R.koTimeScale : 1
  }

  get secondsLeft(): number {
    return Math.ceil(this.timerTicks / TICK_RATE)
  }

  get isOver(): boolean {
    return this.phase === 'MATCH_END'
  }

  get finishWinner(): PlayerSlot | null {
    return this.phase === 'FINISH' && this.roundResult !== 'draw' ? this.roundResult : null
  }

  get inFinale(): boolean {
    return this.phase === 'FINISH' || this.phase === 'FINISHING'
  }

  startMatch(): void {
    this.combat.challenge = null
    this.wins[0] = 0
    this.wins[1] = 0
    this.round = 1
    this.matchWinner = null
    this.startRound()
  }

  /** The original winner keeps the duel. The bonus can only add points. */
  startBossRound(slot: PlayerSlot): void {
    if (!this.isOver || this.matchWinner === null || this.matchWinner === slot || this.combat.challenge) {
      throw new Error('Boss round requires a completed duel')
    }
    this.combat.challenge = { slot, score: 0 }
    this.round++
    this.startRound()
  }

  private setPhase(p: MatchPhase): void {
    this.phase = p
    this.phaseFrame = 0
    this.phaseSerial++
  }

  private startRound(): void {
    const [a, b] = this.fighters
    const [x0, x1] = COMBAT_CONFIG.arena.spawnX
    a.resetForRound(x0, 1)
    b.resetForRound(x1, -1)
    this.timerTicks = this.options.roundTimeSeconds * TICK_RATE
    this.fatality = null
    this.roundResult = null
    this.combat.controlEnabled = false
    this.setPhase('READY')
  }

  /** The finisher owns both poses. Combat, collisions and resource updates stay frozen. */
  advance(inputs: readonly [InputFrame, InputFrame], tick: number): void {
    if (!this.inFinale) this.combat.step(inputs, tick)
    const winner = this.finishWinner
    this.step(winner !== null && (inputs[winner].pressed & FINISH_PRESS) ? winner : undefined)
  }

  /** Advance the round clock after combat. */
  step(confirm?: PlayerSlot): void {
    this.phaseFrame++
    const [a, b] = this.fighters
    switch (this.phase) {
      case 'READY':
        if (this.phaseFrame >= R.readyFrames) {
          for (const f of this.fighters) if (f.state === 'INTRO') f.setState('IDLE')
          this.combat.controlEnabled = true
          this.setPhase('FIGHT_TEXT')
        }
        break
      case 'FIGHT_TEXT':
        if (this.phaseFrame >= R.fightTextFrames) this.setPhase('FIGHTING')
        this.tickTimer()
        break
      case 'FIGHTING':
        this.tickTimer()
        break
      case 'FINISH': {
        const winner = this.finishWinner!
        a.stateFrame++
        b.stateFrame++
        if (confirm === winner) {
          const hero = this.fighters[winner]
          hero.setState('SPECIAL')
          hero.attack = hero.def.special
          hero.attackSlot = 'special'
          hero.attackHitDone = true
          this.fatality = new Fatality(winner)
          this.setPhase('FINISHING')
        } else if (this.phaseFrame >= FINISH_TICKS + (this.options.inputDelay ?? 0)) {
          this.closeFinale(winner)
        }
        break
      }
      case 'FINISHING': {
        const scene = this.fatality!
        scene.advance()
        const hero = this.fighters[scene.winner]
        const target = this.fighters[otherSlot(scene.winner)]
        target.stateFrame++
        // Sync each fighter's contact pose to the burst, with damage simulation disabled.
        hero.stateFrame = scene.age < BREAK_TICK
          ? Math.floor(scene.age * hero.def.special.startupFrames / BREAK_TICK)
          : hero.def.special.startupFrames + scene.age - BREAK_TICK
        if (scene.age === BREAK_TICK) target.hp = 0
        if (scene.age >= END_TICK) this.closeFinale(scene.winner)
        break
      }
      case 'KO':
      case 'TIME_OVER':
        this.celebrateWhenSettled()
        if (this.phaseFrame >= R.koFreezeFrames) {
          this.setPhase(this.combat.challenge ? 'MATCH_END' : 'ROUND_END')
        }
        break
      case 'ROUND_END':
        this.celebrateWhenSettled()
        if (this.phaseFrame >= R.roundEndFrames) {
          const w = this.matchWinnerIfAny()
          if (w !== null) {
            this.matchWinner = w
            this.setPhase('MATCH_END')
          } else {
            // Replay ties without consuming a round of the series.
            if (this.roundResult !== 'draw') this.round++
            this.startRound()
          }
        }
        break
      case 'MATCH_END':
        break
    }
    // KO is checked every fighting tick (also during the FIGHT! banner)
    if (this.phase === 'FIGHTING' || this.phase === 'FIGHT_TEXT') {
      if (a.isKO || b.isKO) {
        this.endRound(a.isKO && b.isKO ? 'draw' : a.isKO ? 1 : 0, 'KO')
      }
    }
  }

  private tickTimer(): void {
    if (this.timerTicks > 0) this.timerTicks--
    if (this.timerTicks === 0) {
      const [a, b] = this.fighters
      const ra = a.hp / a.def.stats.maxHp
      const rb = b.hp / b.def.stats.maxHp
      this.endRound(Math.abs(ra - rb) < 1e-6 ? 'draw' : ra > rb ? 0 : 1, 'TIME_OVER')
    }
  }

  private endRound(result: RoundResult, phase: 'KO' | 'TIME_OVER'): void {
    this.roundResult = this.combat.challenge ? null : result
    if (!this.combat.challenge && result !== 'draw') this.wins[result]++
    this.combat.controlEnabled = false
    if (!this.combat.challenge && result !== 'draw' && this.wins[result] >= this.options.roundsToWin &&
        !(this.options.aiOpponent && result === 1)) {
      // A jumping KO can leave both fighters on top of each other at the wall.
      const [a, b] = this.fighters
      const left = a.x <= b.x ? a : b
      const half = Math.max(130, Math.abs(a.x - b.x) / 2)
      const { leftBound, rightBound } = COMBAT_CONFIG.arena
      const center = clamp((a.x + b.x) / 2, leftBound + half, rightBound - half)
      for (const f of this.fighters) {
        const { hp, energy } = f
        f.resetForRound(f === left ? center - half : center + half, f === left ? 1 : -1)
        f.hp = hp
        f.energy = energy
        f.setState(f.slot === result ? 'IDLE' : 'HIT')
        if (f.slot !== result) f.stunFrames = FINISH_TICKS
      }
      this.setPhase('FINISH')
      return
    }
    this.setPhase(phase)
  }

  private closeFinale(winner: PlayerSlot): void {
    this.fighters[winner].setState('WIN')
    const loser = this.fighters[otherSlot(winner)]
    loser.stunFrames = 0
    loser.setState('KO')
    this.setPhase('ROUND_END')
  }

  /** Winner switches to WIN once back on the ground and free. */
  private celebrateWhenSettled(): void {
    const r = this.roundResult
    if (r === null || r === 'draw') return
    const w = this.fighters[r]
    if (w.state === 'IDLE' && !w.airborne) {
      w.vx = 0
      w.setState('WIN')
    }
  }

  private matchWinnerIfAny(): PlayerSlot | null {
    if (this.wins[0] >= this.options.roundsToWin) return 0
    if (this.wins[1] >= this.options.roundsToWin) return 1
    return null
  }
}
