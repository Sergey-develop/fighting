import { afterEach, expect, it, vi } from 'vitest'

const url = 'https://rank.example/api/scores.php'
async function loadBoard() {
  vi.resetModules()
  vi.stubEnv('VITE_RANKING_URL', '')
  vi.stubEnv('VITE_GUEST_SCORES_URL', url)
  return import('../src/ui/ranking')
}
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('loads the shared guest top ten without requesting Telegram', async () => {
  const net = vi.fn().mockResolvedValue(Response.json([{ name: 'Искра', points: 705 }]))
  vi.stubGlobal('fetch', net)
  const board = await loadBoard()
  expect(await board.prepareLogin()).toBeNull()
  await board.refreshRanking()
  expect(net).toHaveBeenCalledOnce()
  expect(net).toHaveBeenCalledWith(url, expect.objectContaining({ method: 'GET' }))
  expect(board.sharedScores.value).toEqual([{ name: 'Искра', points: 705 }])
  expect(board.shared.value).toBe(true)
})

it('sends only the winning nickname and score and keeps a higher record', async () => {
  const net = vi.fn().mockResolvedValue(Response.json([{ name: 'Игрок', points: 720 }]))
  vi.stubGlobal('fetch', net)
  const board = await loadBoard()
  board.players.value[1] = { name: 'Игрок', session: 'test-only' }
  board.recordBoss(1, 415)
  expect(net).toHaveBeenCalledWith(url, expect.objectContaining({
    method: 'POST', body: JSON.stringify({ name: 'Игрок', points: 415 }),
  }))
  await vi.waitFor(() => expect(board.shared.value).toBe(true))
  expect(board.sharedScores.value[0]?.points).toBe(720)
})

it('retains the local result on service failure', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error()))
  const board = await loadBoard()
  board.recordBoss(0, 115)
  await vi.waitFor(() => expect(board.message.value).toContain('только на устройстве'))
  expect(board.shared.value).toBe(false)
  expect(board.localScores.value[0]?.points).toBe(115)
})
