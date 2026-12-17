import { describe, expect, it } from 'vitest'
import { CombatSystem } from '../src/game/combat/combat-system'
import { Fighter } from '../src/game/combat/fighter'
import { EventQueue } from '../src/game/core/events'
import { otherSlot, PLAYER_SLOTS } from '../src/game/core/types'
import { getFighter } from '../src/game/fighters/registry'
import { ACTION_BIT, createInputFrame } from '../src/game/input/actions'
import { Match } from '../src/game/rounds/match'
import { nick, topScores } from '../src/game/storage/leaderboard'

describe('boss bonus', () => {
  for (const winner of PLAYER_SLOTS) {
    it('keeps the original victory and converts damage into points for seat ' + winner, () => {
      const slot = otherSlot(winner)
      const fighters: [Fighter, Fighter] = [
        new Fighter(getFighter('developer'), 0), new Fighter(getFighter('producer'), 1),
      ]
      const combat = new CombatSystem(fighters, new EventQueue())
      const match = new Match(fighters, combat)
      const advance = (ready: () => boolean) => {
        for (let i = 0; i < 500 && !ready(); i++) match.step()
        expect(ready()).toBe(true)
      }
      match.startMatch()
      expect(() => match.startBossRound(slot)).toThrow()
      advance(() => combat.controlEnabled)
      match.timerTicks = 1
      match.step()
      advance(() => combat.controlEnabled)
      expect(match.round).toBe(1)
      const winRound = (loser: 0 | 1) => {
        fighters[loser].setState('KO')
        match.step()
        expect(match.finishWinner).toBeNull()
        advance(() => combat.controlEnabled)
        expect(() => match.startBossRound(slot)).toThrow()
      }
      winRound(slot)
      expect(match.round).toBe(2)
      if (winner === 1) winRound(winner)
      const finalRound = winner === 0 ? 2 : 3
      expect(match.round).toBe(finalRound)
      fighters[slot].hp = 0
      fighters[slot].setState('KO')
      advance(() => match.isOver)
      expect(match.matchWinner).toBe(winner)
      expect(() => match.startBossRound(winner)).toThrow()
      const boss = new Fighter(getFighter('boss'), slot)
      fighters[slot] = boss
      match.startBossRound(slot)
      expect(match.round).toBe(finalRound + 1)
      expect(combat.challenge?.score).toBe(0)
      advance(() => combat.controlEnabled)
      const inputs = [createInputFrame(), createInputFrame()] as const
      const attack = () => {
        fighters[0].resetForRound(850, 1)
        fighters[1].resetForRound(1010, -1)
        fighters.forEach(f => f.setState('IDLE'))
        boss.hp = 1
        inputs[winner].pressed = ACTION_BIT.light
        for (let tick = 0; tick < 30; tick++) {
          combat.step(inputs, tick)
          inputs[winner].pressed = 0
        }
        expect(boss.hp).toBe(1)
        expect(boss.isKO).toBe(false)
      }
      attack()
      attack()
      const points = 2 * fighters[winner].def.attacks.light.damage
      expect(combat.challenge?.score).toBe(points)
      if (winner === 0) match.timerTicks = 1
      else fighters[winner].setState('KO')
      match.step()
      expect(match.finishWinner).toBeNull()
      advance(() => match.isOver)
      attack()
      expect(combat.challenge?.score).toBe(points)
      expect(match.matchWinner).toBe(winner)
      expect(match.wins[winner]).toBe(2)
      expect(match.wins[slot]).toBe(finalRound - 2)
      expect(() => match.startBossRound(slot)).toThrow()
    })
  }
})

it('keeps the top ten personal records, cleans invalid entries and preserves Cyrillic', () => {
  expect(nick('  Гром_1!  ')).toBe('Гром_1')
  const rows = topScores([
    { name: 'Пилот', points: 90 }, { name: 'пилот', points: 80 },
    { name: '', points: 100 }, { name: 'bad', points: 120.5 },
    ...Array.from({ length: 11 }, (_, i) => ({ name: 'Участник ' + i, points: i })),
  ])
  expect(rows).toHaveLength(10)
  expect(rows[0]).toEqual({ name: 'Пилот', points: 90 })
  expect(rows[9]?.points).toBe(2)
})
