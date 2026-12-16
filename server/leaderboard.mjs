import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

const issuer = 'https://oauth.telegram.org'
const random = () => randomBytes(32).toString('base64url')
const digest = value => createHash('sha256').update(value).digest('hex')
const decode = part => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))

async function telegramKeys() {
  const response = await fetch(issuer + '/.well-known/jwks.json', { signal: AbortSignal.timeout(4500) })
  if (!response.ok) throw new Error('Keys unavailable')
  return (await response.json()).keys
}

export function rankingServer({ clientId, origin, filename, fetchKeys = telegramKeys }) {
  if (!/^[1-9]\d{0,15}$/.test(clientId) || !Number.isSafeInteger(Number(clientId))) throw new Error('Invalid client ID')
  if (new URL(origin).origin !== origin) throw new Error('Invalid game origin')
  const db = new DatabaseSync(filename)
  db.exec('CREATE TABLE IF NOT EXISTS records (player TEXT PRIMARY KEY, name TEXT NOT NULL, points INTEGER NOT NULL)')
  const best = db.prepare('SELECT name, points FROM records ORDER BY points DESC, rowid LIMIT 10')
  const save = db.prepare('INSERT INTO records VALUES (?,?,?) ON CONFLICT(player) DO UPDATE SET name=excluded.name, points=max(records.points, excluded.points)')
  const nonces = new Map()
  const sessions = new Map()
  let keys
  let nextUpdate = 0
  let attempts = 0
  const sweep = setInterval(() => {
    attempts = 0
    for (const map of [nonces, sessions]) {
      for (const [id, entry] of map) if (entry.expires <= Date.now()) map.delete(id)
    }
  }, 60000).unref()

  async function identify(token, nonce) {
    const challenge = nonces.get(nonce)
    if (!challenge || challenge.expires <= Date.now()) return null
    nonces.delete(nonce)
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [header, payload, signature] = parts
    const { alg, kid } = decode(header)
    if (alg !== 'RS256' || typeof kid !== 'string') return null
    if (!keys || nextUpdate <= Date.now()) {
      nextUpdate = Date.now() + 3600000
      keys = fetchKeys().catch(err => { nextUpdate = Date.now() + 10000; throw err })
    }
    const key = (await keys).find(k => k.kid === kid && k.kty === 'RSA' && (!k.alg || k.alg === alg) && (!k.use || k.use === 'sig'))
    if (!key || !verify('RSA-SHA256', Buffer.from(header + '.' + payload),
      createPublicKey({ format: 'jwk', key }), Buffer.from(signature, 'base64url'))) return null

    const claims = decode(payload)
    const now = Math.floor(Date.now() / 1000)
    if (claims.iss !== issuer || String(claims.aud) !== String(clientId) || Array.isArray(claims.aud) ||
        claims.nonce !== nonce || typeof claims.sub !== 'string' || !claims.sub ||
        !Number.isSafeInteger(claims.exp) || claims.exp <= now ||
        !Number.isSafeInteger(claims.iat) || claims.iat > now + 30 || claims.iat < now - 600) return null
    const player = digest(clientId + '/' + claims.sub)
    const username = claims.preferred_username
    const name = typeof username === 'string' && /^[a-zA-Z0-9_]{1,32}$/.test(username)
      ? username.slice(0, 18) : 'Игрок-' + player.slice(0, 8)
    return { player, name, expires: Date.now() + 3600000 }
  }

  const server = createServer({ requestTimeout: 10000 }, async (req, res) => {
    const reply = (status, data = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      res.end(JSON.stringify(data))
    }
    if (req.headers.origin !== origin) return reply(403)
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    if (req.method === 'OPTIONS') return reply(204)
    try {
      if (req.method === 'GET' && req.url === '/scores') return reply(200, best.all())
      if (++attempts > 600) return reply(429)
      if (req.method === 'GET' && req.url === '/challenge') {
        const nonce = random()
        nonces.set(nonce, { expires: Date.now() + 300000 })
        return reply(200, { clientId, nonce })
      }
      if (req.method !== 'POST' || !['/login','/scores'].includes(req.url)) return reply(404)
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(415)
      let size = 0
      const chunks = []
      for await (const chunk of req) {
        size += chunk.length
        if (size > 16384) return reply(413)
        chunks.push(chunk)
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (req.url === '/login') {
        const identity = await identify(body.token, body.nonce)
        if (!identity) return reply(401)
        const session = random()
        sessions.set(digest(session), identity)
        return reply(200, { session, name: identity.name })
      }
      const user = typeof body.session === 'string' && sessions.get(digest(body.session))
      if (!user || user.expires <= Date.now()) return reply(401)
      if (!Number.isSafeInteger(body.points) || body.points < 0 || body.points > 99999) return reply(400)
      save.run(user.player, user.name, body.points)
      return reply(200, best.all())
    } catch { reply(400) }
  })
  server.on('close', () => { clearInterval(sweep); db.close() })
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  rankingServer({
    clientId: process.env.TELEGRAM_CLIENT_ID,
    origin: process.env.GAME_ORIGIN || 'https://sergey-develop.github.io',
    filename: process.env.RANKING_DB || 'records.sqlite',
  }).listen(Number(process.env.PORT || 8787), process.env.HOST || '127.0.0.1')
}
