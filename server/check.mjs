import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { rankingServer } from './leaderboard.mjs'

test('only signed, one-time identities can record their own best score', async t => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const origin = 'https://game.example'
  const server = rankingServer({
    filename: ':memory:', origin, clientId: '12345',
    fetchKeys: async () => [{ ...publicKey.export({ format: 'jwk' }), kid: 'sample' }],
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  const send = (path, body) => fetch(url + path, {
    method: body ? 'POST' : 'GET', headers: { origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url')
  async function login(overrides = {}, invalidSignature = false) {
    const { nonce } = await (await send('/challenge')).json()
    const iat = Math.floor(Date.now() / 1000)
    const claims = { sub: '1', iss: 'https://oauth.telegram.org', aud: '12345', preferred_username: 'Guest',
      iat, exp: iat + 500, nonce, ...overrides }
    const input = encode({ kid: 'sample', alg: 'RS256' }) + '.' + encode(claims)
    const signature = sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')
    return { token: input + '.' + (invalidSignature ? 'bad' : signature), nonce }
  }
  assert.equal((await fetch(url + '/challenge')).status, 403)
  for (const claims of [{ exp: 1 }, { aud: '0' }, { iss: 'https://other.example' }, { nonce: 'wrong' }]) {
    assert.equal((await send('/login', await login(claims))).status, 401)
  }
  assert.equal((await send('/login', await login({}, true))).status, 401)
  const data = await login()
  const { name, session } = await (await send('/login', data)).json()
  assert.equal(name, 'Guest')
  assert.equal((await send('/login', data)).status, 401)
  assert.equal((await send('/scores', { name, points: 999 })).status, 401)
  assert.equal((await send('/scores', { session, points: -1 })).status, 400)
  for (const points of [42,696,100]) {
    assert.equal((await send('/scores', { session, points, name: 'fake' })).status, 200)
  }
  const other = await (await send('/login', await login({ sub: '2', preferred_username: 'Rival' }))).json()
  await send('/scores', { session: other.session, points: 500 })
  assert.deepEqual(await (await send('/scores')).json(), [{ name, points: 696 }, { name: 'Rival', points: 500 }])
})
