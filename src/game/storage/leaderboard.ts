import { isObject, type StoredRecord } from './storage'

export interface Score { name: string; points: number }
export const nick = (s: string) => s.trim().replace(/[^\p{L}\p{N}_ .-]/gu, '').slice(0, 18).trim()

export function topScores(scores: Score[]): Score[] {
  const best = new Map<string, Score>()
  for (const row of scores) {
    if (!isObject(row) || typeof row.name !== 'string' || !Number.isSafeInteger(row.points) || row.points < 0) continue
    const name = nick(row.name)
    const key = name.toLowerCase()
    if (name && (best.get(key)?.points ?? -1) < row.points) best.set(key, { name, points: row.points })
  }
  return [...best.values()].sort((a, b) => b.points - a.points).slice(0, 10)
}

export const bossScores: StoredRecord<Score[]> = {
  key: 'bossScores', version: 1, defaults: () => [],
  validate: rows => Array.isArray(rows) ? topScores(rows) : null,
}
