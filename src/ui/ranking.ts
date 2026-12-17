import { ref } from 'vue'
import { load, save } from '@/game/storage/storage'
import { bossScores, nick, topScores, type Score } from '@/game/storage/leaderboard'
import type { PlayerSlot } from '@/game/core/types'

export type Identity = { name: string; session?: string }
export const players = ref<[Identity, Identity]>([{ name: 'Игрок 1' }, { name: 'Игрок 2' }])
export const localScores = ref(load(bossScores))
export const sharedScores = ref<Score[]>([])
export const shared = ref(false)
export const message = ref('')
const api = (import.meta.env.VITE_RANKING_URL as string | undefined)?.replace(/\/$/, '')
// Telegram and the anonymous PHP board have different trust models. Never send a session to PHP.
const guestUrl = !api && (import.meta.env.VITE_GUEST_SCORES_URL as string | undefined)
export const guestRanking = !!guestUrl
export const configured = !!api

async function request(path: string, data?: object) {
  const res = await fetch(guestUrl && path === '/scores' ? guestUrl : api + path, {
    method: data ? 'POST' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(8000),
    headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
  })
  if (!res.ok) throw new Error('Ranking service unavailable')
  return res.json()
}

type Auth = { auth(opts: object, callback: (data: { id_token?: string }) => void): void }
const login = () => (window as Window & { Telegram?: { Login: Auth } }).Telegram?.Login
let sdk: Promise<void> | null = null
export async function prepareLogin() {
  if (!api) return null
  if (!sdk) sdk = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://oauth.telegram.org/js/telegram-login.js?6'
    script.onload = () => resolve()
    script.onerror = () => { sdk = null; reject(new Error('Telegram unavailable')) }
    document.head.appendChild(script)
  })
  const [, challenge] = await Promise.all([sdk, request('/challenge')])
  return { client_id: Number(challenge.clientId), nonce: challenge.nonce as string, scope: ['profile'], lang: 'ru' }
}

export function signIn(options: NonNullable<Awaited<ReturnType<typeof prepareLogin>>>): Promise<Identity> {
  return new Promise((resolve, reject) => {
    const telegram = login()
    if (!telegram) return reject(new Error('Telegram unavailable'))
    telegram.auth(options, result => {
      if (!result?.id_token) return reject(new Error('Login cancelled'))
      request('/login', { token: result.id_token, nonce: options.nonce })
        .then(data => resolve({ name: nick(data.name), session: data.session })).catch(reject)
    })
  })
}

function validateScores(data: unknown): Score[] {
  if (!Array.isArray(data)) throw new Error('Invalid leaderboard')
  return guestUrl ? topScores(data) : data
}

let version = 0
export async function refreshRanking() {
  if (!api && !guestUrl) return
  const serial = ++version
  try {
    const scores = await request('/scores')
    if (serial !== version) return
    sharedScores.value = validateScores(scores)
    shared.value = true
    message.value = ''
  } catch {
    if (serial !== version) return
    shared.value = false
    message.value = 'Общий рейтинг недоступен'
  }
}

export function recordBoss(slot: PlayerSlot, points: number) {
  const { name, session } = players.value[slot]
  const serial = ++version
  shared.value = false
  message.value = ''
  localScores.value = topScores([...localScores.value, { name, points }])
  save(bossScores, localScores.value)
  if (!guestUrl && (!api || !session)) return
  message.value = 'Сохраняем результат…'
  void request('/scores', guestUrl ? { name, points } : { session, points }).then(rows => {
    if (serial !== version) return
    sharedScores.value = validateScores(rows)
    shared.value = true
    message.value = ''
  }).catch(() => {
    if (serial === version) message.value = 'Результат сохранён только на устройстве'
  })
}

export function clearScores() {
  localScores.value = []
  save(bossScores, [])
}
