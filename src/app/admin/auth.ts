import { cookies } from 'next/headers'
import { isValidSession, SESSION_COOKIE } from '@/lib/session'

export async function isAdmin() {
  return isValidSession((await cookies()).get(SESSION_COOKIE)?.value)
}
