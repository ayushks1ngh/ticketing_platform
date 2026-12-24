import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { verifySignature } from './payments'

export const SESSION_COOKIE = 'admin_session'
export const SESSION_MS = 8 * 3_600_000

export function createSession(now = Date.now()) {
  const secret = process.env.SESSION_SECRET
  if (!secret) throw new Error('SESSION_SECRET is not set')
  const expires = String(now + SESSION_MS)
  return `${expires}.${createHmac('sha256', secret).update(`admin:${expires}`).digest('hex')}`
}

export function isValidSession(value: string | undefined, now = Date.now()) {
  const [expires, signature] = (value ?? '').split('.')
  if (!expires || !signature || !(Number(expires) > now)) return false
  return verifySignature(`admin:${expires}`, signature, process.env.SESSION_SECRET)
}

export function isAdminPassword(password: string) {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected) return false
  const hash = (text: string) => createHash('sha256').update(text).digest()
  return timingSafeEqual(hash(password), hash(expected))
}
