'use server'

import { redirect } from 'next/navigation'
import { getDb } from '@/lib/db'
import { paymentMode } from '@/lib/payments'
import { createOrder, TicketError } from '@/lib/tickets'

export async function book(_: string, form: FormData) {
  if (paymentMode() === 'off') return 'Ticket sales are not open yet'
  let id: string
  try {
    id = createOrder(getDb(), {
      tierId: Number(form.get('tier')),
      quantity: Number(form.get('quantity')),
      name: String(form.get('name') ?? ''),
      email: String(form.get('email') ?? ''),
    }).id
  } catch (error) {
    if (error instanceof TicketError) return error.message
    throw error
  }
  redirect(`/orders/${id}`)
}
