// Run from the deployment runner to check the real board without creating a test player.
import assert from 'node:assert/strict'
const url = process.env.VITE_GUEST_SCORES_URL
const origin = 'https://sergey-develop.github.io'
async function check(method, status, options = {}) {
  const res = await fetch(url, {
    method, redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { Origin: origin, ...options.headers }, body: options.body,
  })
  console.log(method, res.status)
  assert.equal(res.status, status)
  assert.equal(res.headers.get('access-control-allow-origin'), origin)
  return res
}
const read = await check('GET', 200)
const board = await read.json()
assert.ok(Array.isArray(board) && board.length <= 10)
for (const row of board) {
  assert.ok(typeof row.name === 'string' && Number.isInteger(row.points))
}
const preflight = await check('OPTIONS', 204, { headers: {
  'Access-Control-Request-Method': 'POST',
  'Access-Control-Request-Headers': 'content-type',
} })
assert.match(preflight.headers.get('access-control-allow-methods'), /POST/)
await check('POST', 400, { headers: { 'Content-Type': 'application/json' }, body: '{}' })
