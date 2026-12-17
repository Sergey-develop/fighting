import { AiController } from './ai/ai-controller'
import { loadAtlas, type SpriteAtlas } from './assets/atlas'
import { audioManager } from './audio/audio-manager'
import { arenaMusic, roundCall } from './audio/sounds'
import { HudBridge } from './bridge/hud-bridge'
import { CombatSystem } from './combat/combat-system'
import { Fighter } from './combat/fighter'
import { COMBAT_CONFIG } from './core/config'
import { EventQueue } from './core/events'
import { FixedLoop } from './core/loop'
import { PLAYER_SLOTS, otherSlot, type PlayerSlot } from './core/types'
import { locationImage } from './locations/locations'
import { getFighter, validateFighter } from './fighters/registry'
import type { NetConnection } from './net/connection'
import { CHECKSUM_INTERVAL, Lockstep } from './net/lockstep'
import { netDiag } from './net/diag'
import { ACTION_BIT, createInputFrame, type InputFrame } from './input/actions'
import type { InputManager } from './input/input-manager'
import { AnyDeviceInputSource, DeviceInputSource, SoloInputSource, type InputSource } from './input/sources'
import { FighterFx } from './render/fighter-fx'
import { Renderer } from './render/renderer'
import { FINISH_PRESS, FINISH_TICKS, Match, type MatchPhase } from './rounds/match'
import { VfxSystem } from './vfx/vfx'

export type GameMode = 'versus' | 'ai' | 'online'

export interface FightSetup {
  mode: GameMode
  fighters: [string, string]
  roundTimeSeconds: number
  showHitboxes: boolean
  /** arena background image (null = gradient) */
  stageImage: string | null
  location: string
  /** online match: the opponent's seat is driven by the network */
  online?: {
    link: NetConnection
    /** this browser's seat */
    localSlot: PlayerSlot
    /** serial of the match within the connection (both sides count the same) */
    matchId: number
    /** input delay, ticks (chosen by the host) */
    delay: number
  }
}

export interface MatchSummary {
  bossScore: number | null
  winner: PlayerSlot
  wins: [number, number]
  fighters: [string, string]
  mode: GameMode
}

/** Below this pace the clocks of the two sides are pulled together (online). */
const NET_SLOWDOWN = 0.96
/** Frames without the opponent's input before "waiting" is shown. */
const NET_WAIT_FRAMES = 20

/** Ticks the MATCH_END banner stays before the result screen. */
const MATCH_END_HOLD = 90

/**
 * One fight: wires input sources → combat → rounds → vfx/audio → renderer
 * inside a fixed-timestep loop. Vue only creates it, reads the HUD bridge and
 * calls pause/resume/destroy.
 */
export class FightSession {
  readonly hud = new HudBridge()
  readonly fighters: [Fighter, Fighter]
  private readonly combat: CombatSystem
  private readonly match: Match
  private readonly events = new EventQueue()
  private readonly vfx = new VfxSystem()
  private readonly fx: [FighterFx, FighterFx] = [new FighterFx(), new FighterFx()]
  /** 0..1 stage darkening while a special charges */
  private superDim = 0
  private finishRequested = false
  private renderer: Renderer
  private readonly loop: FixedLoop
  private readonly sources: [InputSource, InputSource]
  private ai: AiController | null
  private readonly inputs: [InputFrame, InputFrame] = [createInputFrame(), createInputFrame()]
  private readonly pauseProbe: InputFrame = createInputFrame()
  private readonly lockstep: Lockstep | null
  /** local input sampled for the online lockstep */
  private readonly sampled: InputFrame = createInputFrame()
  private stallFrames = 0
  /** performance.now() when the current wait for the opponent began (0 = not waiting) */
  private stallSince = 0
  private stallReported = 0
  private tick = 0
  private lastPhaseSerial = -1
  private matchEndTicks = 0
  private finished = false
  private userPaused = false
  onMatchEnd: ((summary: MatchSummary) => void) | null = null

  static async create(canvas: HTMLCanvasElement, setup: FightSetup, input: InputManager): Promise<FightSession> {
    if (setup.fighters.includes('boss')) throw new Error('Босс доступен только после победы в матче')
    const defs = [getFighter(setup.fighters[0]), getFighter(setup.fighters[1])] as const
    const atlases = (await Promise.all(defs.map((d) => loadAtlas(d.assetDir)))) as [SpriteAtlas, SpriteAtlas]
    defs.forEach((d, i) => {
      const problems = validateFighter(d, atlases[i] as SpriteAtlas)
      if (problems.length) throw new Error(`Fighter definition errors:\n${problems.join('\n')}`)
    })
    const boss = await loadAtlas(getFighter('boss').assetDir)
    return new FightSession(canvas, setup, input, atlases, boss)
  }

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly setup: FightSetup,
    private readonly input: InputManager,
    private readonly atlases: [SpriteAtlas, SpriteAtlas],
    private readonly bossAtlas: SpriteAtlas,
  ) {
    const a = new Fighter(getFighter(setup.fighters[0]), 0)
    const b = new Fighter(getFighter(setup.fighters[1]), 1)
    this.fighters = [a, b]
    this.combat = new CombatSystem(this.fighters, this.events)
    this.match = new Match(this.fighters, this.combat, {
      roundTimeSeconds: setup.roundTimeSeconds,
      aiOpponent: setup.mode === 'ai',
      inputDelay: setup.online?.delay ?? 0,
      roundsToWin: COMBAT_CONFIG.rounds.roundsToWin,
    })
    this.renderer = new Renderer(canvas, atlases, setup.stageImage, [a.def, b.def])
    this.renderer.options.showHitboxes = setup.showHitboxes
    this.ai = setup.mode === 'ai' ? new AiController(b, a) : null
    const online = setup.online
    this.lockstep = online ? new Lockstep(online.link, online.localSlot, online.matchId, online.delay) : null
    this.sources = this.ai
      ? [new AnyDeviceInputSource(input, 0), this.ai]
      : online
        ? // online the local player drives its seat with any keys / pad / touch (the other seat comes from the network)
          [new SoloInputSource(input), new SoloInputSource(input)]
        : [new DeviceInputSource(input, 0), new DeviceInputSource(input, 1)]
    if (online && this.lockstep) {
      const ls = this.lockstep
      online.link.setGameHandler((m) => ls.receive(m))
    }
    this.loop = new FixedLoop({
      beginFrame: () => this.beginFrame(),
      step: () => this.step(),
      canStep: this.lockstep ? () => this.lockstep?.ready(this.tick) ?? true : undefined,
      render: (alpha) => this.render(alpha),
    })
    this.setHudFighters()
  }

  private setHudFighters(): void {
    const s = this.hud.snapshot
    s.bossSlot = this.combat.challenge?.slot ?? null
    PLAYER_SLOTS.forEach((slot) => {
      const f = this.fighters[slot]
      const h = s.fighters[slot]
      h.name = f.def.name
      h.maxHp = f.def.stats.maxHp
      h.energyMax = COMBAT_CONFIG.energy.max
      h.specialCost = f.def.special.energyCost
    })
    s.roundsToWin = this.match.options.roundsToWin
  }

  private enterBossRound(winner: PlayerSlot): void {
    const slot = otherSlot(winner)
    const boss = new Fighter(getFighter('boss'), slot)
    this.fighters[slot] = boss
    this.atlases[slot] = this.bossAtlas
    this.match.startBossRound(slot)
    // Both clients run the exact same AI. Never reuse the eliminated player's input.
    let seed = 0x5ab015 ^ this.tick
    this.ai = new AiController(boss, this.fighters[winner], undefined, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    })
    if (!this.lockstep) this.sources[slot] = this.ai
    this.renderer = new Renderer(this.canvas, this.atlases, locationImage('boss-stage'),
      [this.fighters[0].def, this.fighters[1].def])
    this.renderer.options.showHitboxes = this.setup.showHitboxes
    this.setHudFighters()
  }

  start(): void {
    for (const f of this.fighters) audioManager.prepareFighter(f.def.id)
    this.match.startMatch()
    this.loop.start()
  }

  destroy(): void {
    audioManager.stopVoice()
    this.loop.stop()
    this.onMatchEnd = null
    this.setup.online?.link.setGameHandler(null)
  }

  /** Online: the opponent's input is late and the game is waiting for it. */
  get netWaiting(): boolean {
    return this.stallFrames >= NET_WAIT_FRAMES
  }

  /** Online: how long the game has been waiting for the opponent's input, ms. */
  get stallMs(): number {
    return this.stallSince ? performance.now() - this.stallSince : 0
  }

  /** Online: the tick the game is stuck on. */
  get stallTick(): number {
    return this.tick
  }

  private trackStall(): void {
    const ls = this.lockstep
    if (!ls) return
    if (ls.ready(this.tick)) {
      if (this.stallSince && this.stallFrames >= NET_WAIT_FRAMES) {
        netDiag('lockstep: resumed', { tick: this.tick, waitedMs: Math.round(this.stallMs) })
      }
      this.stallFrames = 0
      this.stallSince = 0
      this.stallReported = 0
      return
    }
    this.stallFrames++
    if (!this.stallSince) this.stallSince = performance.now()
    // report when the wait becomes visible, then every 2 s while it lasts
    const ms = this.stallMs
    if (this.stallFrames >= NET_WAIT_FRAMES && ms - this.stallReported >= (this.stallReported ? 2000 : 0)) {
      this.stallReported = ms || 1
      netDiag('lockstep: waiting for opponent input', {
        match: this.setup.online?.matchId,
        ...ls.waitInfo(this.tick),
        delay: ls.delay,
        waitedMs: Math.round(ms),
      })
    }
  }

  /** Online: state checksums of the two sides differed. */
  get desynced(): boolean {
    return this.lockstep?.desynced ?? false
  }

  setPaused(paused: boolean): void {
    this.userPaused = paused
    this.updatePause()
  }

  get paused(): boolean {
    return this.loop.paused
  }

  private updatePause(): void {
    const s = this.hud.snapshot
    if (this.lockstep) {
      // online the match never stops: the menu only mutes this player's input
      this.loop.paused = false
      s.paused = this.userPaused
      return
    }
    const disconnected = s.disconnected[0] || s.disconnected[1]
    if (!this.loop.paused && (this.userPaused || disconnected)) audioManager.stopVoice()
    this.loop.paused = this.userPaused || disconnected
    s.paused = this.loop.paused
  }

  // ---------------------------------------------------------------- frame

  private updateDisconnected(): void {
    const s = this.hud.snapshot
    for (const slot of PLAYER_SLOTS) {
      // vs AI player 1 uses every device, so nothing can go missing
      const missing =
        this.setup.mode === 'versus' && this.combat.challenge?.slot !== slot && !this.input.isSeatConnected(slot)
      // a controller unplugged mid-fight pauses the game; the player resumes manually
      if (missing && !s.disconnected[slot]) this.userPaused = true
      s.disconnected[slot] = missing
    }
  }

  private beginFrame(): void {
    if (this.lockstep) {
      this.trackStall()
      // while the menu is open, the Vue pause menu owns input polling
      if (this.userPaused) return
      this.input.poll()
      this.input.readSoloPlayer(this.pauseProbe)
      if (this.pauseProbe.pressed & ACTION_BIT.pause && !this.finished) this.userPaused = true
      this.updatePause()
      return
    }
    if (this.loop.paused) {
      // while paused the Vue pause menu owns input polling
      this.updateDisconnected()
      this.updatePause()
      return
    }
    this.input.poll()
    this.updateDisconnected()
    let pausePressed = false
    for (const slot of PLAYER_SLOTS) {
      if (this.sources[slot].kind !== 'device') continue
      if (this.setup.mode === 'ai') this.input.readPlayerAnyDevice(slot, this.pauseProbe)
      else this.input.readPlayer(slot, this.pauseProbe)
      if (this.pauseProbe.pressed & ACTION_BIT.pause) pausePressed = true
    }
    if (pausePressed && !this.finished) this.userPaused = true
    this.updatePause()
    if (this.loop.paused) this.input.endTick()
  }

  requestFatality(): void {
    const winner = this.match.finishWinner
    if (winner !== null && !this.userPaused && !this.paused && (!this.lockstep || winner === this.lockstep.localSlot)) {
      this.finishRequested = true
    }
  }

  private sampleFinish(slot: PlayerSlot, frame: InputFrame): void {
    if (this.match.finishWinner !== slot || this.match.phaseFrame >= FINISH_TICKS || this.userPaused) return
    if (this.finishRequested || (frame.pressed & ACTION_BIT.special)) frame.pressed |= FINISH_PRESS
  }

  private step(): void {
    if (this.lockstep) {
      const smp = this.sampled
      if (this.userPaused) {
        smp.held = 0
        smp.pressed = 0
      } else {
        this.sources[this.lockstep.localSlot].readTick(smp)
        this.input.endTick()
      }
      smp.held &= ~ACTION_BIT.pause
      smp.pressed &= ~ACTION_BIT.pause
      this.sampleFinish(this.lockstep.localSlot, smp)
      this.lockstep.advance(this.tick, smp, this.inputs)
      if (this.combat.challenge && this.ai) {
        this.ai.observe()
        this.ai.readTick(this.inputs[this.combat.challenge.slot])
      }
    } else {
      if (!this.match.inFinale) this.ai?.observe()
      this.sources[0].readTick(this.inputs[0])
      this.sources[1].readTick(this.inputs[1])
      const winner = this.match.finishWinner
      if (winner !== null) this.sampleFinish(winner, this.inputs[winner])
      this.input.endTick()
    }

    this.events.clear()
    this.finishRequested = false
    this.match.advance(this.inputs, this.tick)
    this.vfx.update()
    this.fx[0].update(this.fighters[0], this.vfx)
    this.fx[1].update(this.fighters[1], this.vfx)
    const [fa, fb] = this.fighters
    const charging =
      (fa.state === 'SPECIAL' && fa.attackPhase !== 'recovery') || (fb.state === 'SPECIAL' && fb.attackPhase !== 'recovery')
    this.superDim += ((charging ? 1 : 0) - this.superDim) * 0.2
    this.handleEvents()
    if (this.match.fatality?.call) audioManager.call(this.match.fatality.call)
    this.handlePhase()
    this.loop.timeScale = this.match.timeScale
    if (this.lockstep) {
      if (this.tick % CHECKSUM_INTERVAL === 0) this.lockstep.checksum(this.tick, this.checksum())
      // running ahead of the opponent: ease off instead of stalling in bursts
      if (this.lockstep.advantage(this.tick) > 1.5) this.loop.timeScale *= NET_SLOWDOWN
    }
    this.tick++
  }

  /** Cheap hash of the simulation state, compared between the two sides. */
  private checksum(): number {
    let h = 0x811c9dc5
    const mix = (v: number): void => {
      h = Math.imul(h ^ (v | 0), 16777619)
    }
    for (const f of this.fighters) {
      mix(Math.round(f.x * 100))
      mix(Math.round(f.y * 100))
      mix(Math.round(f.hp * 100))
      mix(Math.round(f.energy * 100))
      mix(f.stateFrame)
    }
    mix(this.match.timerTicks)
    mix(this.match.round)
    mix(this.match.phaseSerial)
    mix(this.match.phaseFrame)
    mix(this.combat.challenge?.score ?? -1)
    return h >>> 0
  }

  private handleEvents(): void {
    const s = this.hud.snapshot
    for (let i = 0; i < this.events.length; i++) {
      const e = this.events.at(i)
      const attacker = this.fighters[e.slot]
      switch (e.type) {
        case 'attack':
          audioManager.playAttack(attacker.def.id, e.sound)
          break
        case 'jump':
          audioManager.play('jump')
          break
        case 'land':
          audioManager.play('land')
          break
        case 'hit':
          audioManager.play(e.sound)
          this.fx[e.slot].onHit(attacker, e, this.vfx)
          break
        case 'guardBreak':
          audioManager.play('guard-break')
          audioManager.play(e.sound)
          this.fx[e.slot].onHit(attacker, e, this.vfx)
          s.fighters[e.slot].guardBreakSerial++
          break
        case 'block':
          audioManager.play('block')
          this.vfx.block(e.x, e.y)
          break
        case 'ko': {
          if (this.match.phase !== 'FINISH') {
            audioManager.play('ko')
            if (attacker.def.id === 'boss') audioManager.call('boss-rain')
          }
          this.vfx.ko()
          break
        }
        case 'energyDenied':
          s.fighters[e.slot].energyDeniedSerial++
          break
        case 'comboFinisher':
          s.fighters[e.slot].comboFinisherSerial++
          break
      }
    }
  }

  private handlePhase(): void {
    const m = this.match
    if (m.isOver && !this.combat.challenge && m.matchWinner !== null &&
        (this.setup.mode !== 'ai' || m.matchWinner === 0)) {
      this.enterBossRound(m.matchWinner)
    }
    if (m.phaseSerial !== this.lastPhaseSerial) {
      this.lastPhaseSerial = m.phaseSerial
      const phase: MatchPhase = m.phase
      if (phase === 'READY') {
        this.finishRequested = false
        this.vfx.clear()
        this.fx[0].reset()
        this.fx[1].reset()
        this.superDim = 0
        audioManager.stopVoice()
        audioManager.call(roundCall(m.round))
        // every round (also after a rematch / restart) starts the fight track from the top;
        // coming from the VS sting it crossfades
        audioManager.playMusic(arenaMusic(this.combat.challenge ? 'boss-stage' : this.setup.location), { restart: true })
      } else if (phase === 'FINISH') {
        this.vfx.clear()
        for (const fx of this.fx) fx.reset()
        this.superDim = 0
        audioManager.call('finish-him')
      } else if (phase === 'FINISHING') {
        const hero = this.fighters[m.fatality!.winner]
        audioManager.playAttack(hero.def.id, hero.def.special.sound)
      } else if (phase === 'FIGHT_TEXT') audioManager.play('fight')
      else if (phase === 'ROUND_END' && m.roundResult !== 'draw' && m.roundResult !== null) {
        audioManager.stopVoice()
        const winner = this.fighters[m.roundResult]
        const lost = this.setup.mode !== 'versus' && m.roundResult !== (this.setup.online?.localSlot ?? 0)
        audioManager.call(lost ? 'lose' : winner.hp === winner.def.stats.maxHp ? 'perfect' : 'win')
      }
    }
    if (m.phase === 'MATCH_END' && !this.finished) {
      this.matchEndTicks++
      if (this.matchEndTicks >= MATCH_END_HOLD && m.matchWinner !== null) {
        this.finished = true
        const summary: MatchSummary = {
          bossScore: this.combat.challenge?.score ?? null,
          winner: m.matchWinner,
          wins: [m.wins[0], m.wins[1]],
          fighters: [...this.setup.fighters],
          mode: this.setup.mode,
        }
        this.onMatchEnd?.(summary)
      }
    }
  }

  // --------------------------------------------------------------- render

  private render(alpha: number): void {
    this.renderer.render(this.fighters, this.vfx, alpha, this.fx, this.superDim, this.match.fatality)
    const s = this.hud.snapshot
    const m = this.match
    s.timer = m.secondsLeft
    s.score = this.combat.challenge?.score ?? 0
    s.round = m.round
    s.phase = m.phase
    s.phaseFrame = m.phaseFrame
    s.fatality = this.match.fatality !== null
    s.phaseSerial = m.phaseSerial
    s.roundResult = m.roundResult
    s.matchWinner = m.matchWinner
    for (const slot of PLAYER_SLOTS) {
      const f = this.fighters[slot]
      const h = s.fighters[slot]
      h.hp = f.hp
      h.energy = f.energy
      h.wins = m.wins[slot]
      h.comboHits = f.comboHits
      h.comboDamage = f.comboDamage
      h.comboName = f.lastComboName
      h.mood = f.state === 'KO' ? 'ko' : f.state === 'HIT' || f.hp < f.def.stats.maxHp * 0.25 ? 'hurt' : 'normal'
    }
    this.hud.publish()
  }
}
