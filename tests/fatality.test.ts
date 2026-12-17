import { expect, it } from 'vitest'
import { CombatSystem } from '../src/game/combat/combat-system'
import { Fighter } from '../src/game/combat/fighter'
import { EventQueue } from '../src/game/core/events'
import type { PlayerSlot } from '../src/game/core/types'
import { FIGHTERS, getFighter } from '../src/game/fighters/registry'
import { ACTION_BIT, createInputFrame } from '../src/game/input/actions'
import { BREAK_TICK, END_TICK } from '../src/game/rounds/fatality'
import { FINISH_PRESS, FINISH_TICKS, Match } from '../src/game/rounds/match'

function play(id: string, slot: PlayerSlot, kind: 'special' | 'light', wins: number, block = false, aiOpponent = false) {
  const events = new EventQueue()
  const fighters = [new Fighter(getFighter(id), 0), new Fighter(getFighter(id), 1)] as const
  const combat = new CombatSystem(fighters, events)
  const match = new Match(fighters, combat, { roundsToWin: 2, roundTimeSeconds: 60, aiOpponent })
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
    match.advance(inputs, t)
    for (let i = 0; i < events.length; i++) {
      const e = events.at(i)
      if (e.type === 'ko') return { match, fighters, inputs }
    }
  }
  throw new Error('KO did not occur')
}

for (const def of FIGHTERS) {
  it(def.id + ' waits for a new winner input on both sides, even after a special KO', () => {
    for (const slot of [0, 1] as const) {
      const { match, fighters, inputs } = play(def.id, slot, 'special', 1)
      const other = slot === 0 ? 1 : 0
      expect(match.finishWinner).toBe(slot)
      expect(match.fatality).toBeNull()
      expect(fighters[other].state).toBe('HIT')
      expect(fighters[other].airborne).toBe(false)
      expect(fighters[other].y).toBe(0)
      fighters[slot].energy = 0
      inputs[slot].held = inputs[slot].pressed = ACTION_BIT.special
      inputs[other].pressed = FINISH_PRESS
      for (let t = 0; t < 90; t++) match.advance(inputs, t)
      expect(match.fatality).toBeNull()
      expect(fighters[other].stateFrame).toBe(90)
      expect(fighters[other].stunFrames).toBeGreaterThan(20)
      inputs[slot].pressed = FINISH_PRESS
      match.advance(inputs, 90)
      expect(match.fatality?.winner).toBe(slot)
      expect(fighters[slot].state).toBe('SPECIAL')
      expect(fighters[slot].energy).toBe(0)
      const calls = []
      for (let i = 0; i < 300 && !match.isOver; i++) {
        if (match.fatality?.call) calls.push([i, match.fatality.call])
        match.advance(inputs, i + 91)
      }
      expect(calls).toEqual([[BREAK_TICK, 'fatality']])
      expect(match.fatality?.age).toBe(END_TICK)
      expect(match.wins[slot]).toBe(2)
      expect(match.matchWinner).toBe(slot)
      match.startBossRound(other)
      expect(match.fatality).toBeNull()
      expect(match.phase).toBe('READY')
    }
  })
}

it('keeps early KOs unchanged and never prompts the AI winner', () => {
  const early = play('developer', 0, 'special', 0)
  expect(early.match.phase).toBe('KO')
  expect(early.fighters.map(f => f.hitstop)).toEqual([14, 14])
  expect(play('host', 1, 'light', 1, false, true).match.phase).toBe('KO')
  expect(play('host', 0, 'light', 1, false, true).match.finishWinner).toBe(0)
  expect(play('boss', 0, 'special', 1, true).match.finishWinner).toBe(0)
})

it('allows a light KO, then expires without an automatic finisher or lost victory', () => {
  const { match, inputs, fighters } = play('developer', 1, 'light', 1)
  for (let t = 0; t < FINISH_TICKS - 1; t++) match.advance(inputs, t)
  expect(match.finishWinner).toBe(1)
  match.advance(inputs, FINISH_TICKS)
  expect(match.phase).toBe('ROUND_END')
  expect(fighters[0].isKO).toBe(true)
  inputs[1].pressed = FINISH_PRESS
  for (let t = 0; t < 180; t++) match.advance(inputs, t)
  expect(match.fatality).toBeNull()
  expect(match.matchWinner).toBe(1)
  match.startBossRound(0)
  expect(match.wins).toEqual([0, 2])
})

it('offers the same choice at 2:1 on time, including the final delayed online press', () => {
  const def = getFighter('host')
  const fighters = [new Fighter(def, 0), new Fighter(def, 1)] as const
  const match = new Match(fighters, new CombatSystem(fighters, new EventQueue()), {
    roundsToWin: 2, roundTimeSeconds: 1, inputDelay: 6,
  })
  match.startMatch()
  match.wins[0] = match.wins[1] = 1
  fighters[1].hp = 1
  while (match.phase === 'READY' || match.phase === 'FIGHT_TEXT' || match.phase === 'FIGHTING') match.step()
  expect(match.finishWinner).toBe(0)
  expect(match.wins).toEqual([2, 1])
  for (let t = 0; t < FINISH_TICKS + 5; t++) match.step()
  match.step(0)
  expect(match.fatality?.winner).toBe(0)
  for (let t = 0; t < BREAK_TICK; t++) match.step()
  expect(fighters[1].hp).toBe(0)
})

it('separates overlapping airborne fighters at the wall without changing their energy', () => {
  const { match, fighters } = play('host', 0, 'light', 0)
  for (let t = 0; t < 500 && match.phase !== 'FIGHT_TEXT'; t++) match.step()
  for (const f of fighters) {
    f.x = 150
    f.airborne = true
    f.y = 76
    f.energy = 7
  }
  fighters[1].setState('KO')
  match.step()
  expect(match.finishWinner).toBe(0)
  expect(fighters.map(f => [f.x, f.y, f.energy])).toEqual([[150, 0, 7], [410, 0, 7]])
})

it('does not open a finish window on a tied decider', () => {
  const { match, fighters } = play('host', 0, 'light', 0)
  for (let t = 0; t < 500 && match.phase !== 'FIGHT_TEXT'; t++) match.step()
  match.wins[1] = 1
  for (const f of fighters) f.setState('KO')
  match.step()
  expect(match.roundResult).toBe('draw')
  expect(match.finishWinner).toBeNull()
  expect(match.wins).toEqual([1, 1])
})
