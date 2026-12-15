import { expect, it } from 'vitest'
import { CombatSystem } from '../src/game/combat/combat-system'
import { Fighter } from '../src/game/combat/fighter'
import { EventQueue } from '../src/game/core/events'
import type { PlayerSlot } from '../src/game/core/types'
import { FIGHTERS, getFighter } from '../src/game/fighters/registry'
import { ACTION_BIT, createInputFrame } from '../src/game/input/actions'
import { BREAK_TICK, END_TICK, Fatality } from '../src/game/rounds/fatality'
import { Match } from '../src/game/rounds/match'

function play(id: string, slot: PlayerSlot, kind: 'special' | 'light', wins: number, block = false) {
  const events = new EventQueue()
  const fighters = [new Fighter(getFighter(id), 0), new Fighter(getFighter(id), 1)] as const
  const combat = new CombatSystem(fighters, events)
  const match = new Match(fighters, combat, { roundsToWin: 2, roundTimeSeconds: 60 })
  const inputs = [createInputFrame(), createInputFrame()] as const
  match.startMatch()
  match.wins[slot] = wins
  while (match.phase === 'READY') match.step()
  const loser = slot === 0 ? 1 : 0
  fighters[slot].energy = 100
  fighters[loser].hp = 1
  fighters[0].x = 800
  fighters[1].x = 962
  if (block) inputs[loser].held = ACTION_BIT.block
  for (let t = 0; t < 90; t++) {
    events.clear()
    inputs[slot].pressed = t === 0 ? ACTION_BIT[kind] : 0
    combat.step(inputs, t)
    match.step()
    for (let i = 0; i < events.length; i++) {
      const e = events.at(i)
      if (e.type === 'ko') return { scene: Fatality.fromKO(e, match.decisiveKO, fighters), match, fighters }
    }
  }
  throw new Error('KO did not occur')
}

for (const def of FIGHTERS) {
  it(def.id + ' finishes either side on the winning special and scores only once', () => {
    for (const slot of [0, 1] as const) {
      const { scene, match } = play(def.id, slot, 'special', 1)
      expect(scene?.winner).toBe(slot)
      const calls = []
      for (let i = 0; i < 300 && !match.isOver; i++) {
        if (scene?.call) calls.push([i, scene.call])
        scene?.advance()
        match.step()
      }
      expect(calls).toEqual([[0, 'finish-him'], [BREAK_TICK, 'fatality']])
      expect(scene?.age).toBe(END_TICK)
      expect(match.wins[slot]).toBe(2)
      expect(match.matchWinner).toBe(slot)
    }
  })
}

it('shortens hitstop only after a decisive special, without shortening the scene', () => {
  const decisive = play('developer', 0, 'special', 1)
  expect(decisive.fighters.map(f => f.hitstop)).toEqual([3, 3])
  expect(decisive.match.phaseFrame).toBe(0)
  const early = play('developer', 0, 'special', 0)
  expect(early.fighters.map(f => f.hitstop)).toEqual([14, 14])
  const normal = play('developer', 0, 'light', 1)
  expect(normal.fighters.map(f => f.hitstop)).toEqual([5, 5])
})

it('keeps early special KOs and ordinary match-winning blows as normal KOs', () => {
  expect(play('host', 0, 'special', 0).scene).toBeNull()
  expect(play('developer', 1, 'light', 1).scene).toBeNull()
})

it('counts a special guard break that wins the match', () => {
  expect(play('boss', 0, 'special', 1, true).scene?.winner).toBe(0)
})

it('never treats a timeout as a decisive KO', () => {
  const def = getFighter('host')
  const fighters = [new Fighter(def, 0), new Fighter(def, 1)] as const
  const match = new Match(fighters, new CombatSystem(fighters, new EventQueue()), { roundsToWin: 1, roundTimeSeconds: 1 })
  match.startMatch()
  fighters[1].hp = 1
  for (let i = 0; i < 200; i++) match.step()
  expect(match.phase).toBe('TIME_OVER')
  expect(match.decisiveKO).toBeNull()
})
