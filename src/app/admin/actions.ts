'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getDb } from '@/lib/db'
import { createSession, isAdminPassword, SESSION_COOKIE, SESSION_MS } from '@/lib/session'
import { checkIn, createEvent, TicketError, updateTier } from '@/lib/tickets'
import { isAdmin } from './auth'

// Every action can be called directly, so each one checks for itself.
async function requireAdmin() {
  if (!(await isAdmin())) redirect('/admin')
}

export async function logIn(_: string, form: FormData) {
  if (!process.env.ADMIN_PASSWORD || !process.env.SESSION_SECRET) return 'Set ADMIN_PASSWORD and SESSION_SECRET first'
  // Slows down password guessing.
  await new Promise((resolve) => setTimeout(resolve, 500))
  if (!isAdminPassword(String(form.get('password') ?? ''))) return 'Wrong password'
  ;(await cookies()).set(SESSION_COOKIE, createSession(), {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_MS / 1000,
    path: '/admin',
  })
  redirect('/admin')
}

export async function logOut() {
  ;(await cookies()).delete({ name: SESSION_COOKIE, path: '/admin' })
  redirect('/admin')
}

export async function checkInTicket(_: string, form: FormData) {
  await requireAdmin()
  return checkIn(getDb(), String(form.get('code') ?? '')).message
}

const toPaise = (value: FormDataEntryValue | null) => Math.round(Number(value) * 100)

export async function saveTier(_: string, form: FormData) {
  await requireAdmin()
  const price = toPaise(form.get('price'))
  const capacity = Number(form.get('capacity'))
  if (!(price > 0) || !Number.isInteger(capacity) || capacity < 0) return 'Enter a valid price and capacity'
  try {
    updateTier(getDb(), Number(form.get('id')), price, capacity)
  } catch (error) {
    if (error instanceof TicketError) return error.message
    throw error
  }
  revalidatePath('/admin')
  return 'Saved'
}

export async function addEvent(_: string, form: FormData) {
  await requireAdmin()
  const text = (name: string) => String(form.get(name) ?? '').trim()
  // The form collects Indian time, which has no daylight saving.
  const startsAt = Date.parse(`${text('starts_at')}:00+05:30`)
  const price = toPaise(form.get('price'))
  const capacity = Number(form.get('capacity'))
  if (!text('title') || !text('venue') || !text('category') || !text('tier')) return 'Fill in every field'
  if (!(startsAt > Date.now())) return 'Choose a date in the future'
  if (!(price > 0) || !Number.isInteger(capacity) || capacity < 1) return 'Enter a valid price and capacity'
  createEvent(getDb(), {
    title: text('title'), description: text('description'), category: text('category'), venue: text('venue'),
    starts_at: startsAt, tier: text('tier'), price, capacity,
  })
  revalidatePath('/admin')
  return 'Event added'
}
