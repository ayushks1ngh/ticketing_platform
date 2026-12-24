'use server'

import { revalidatePath } from 'next/cache'
import { getDb } from '@/lib/db'
import { createRazorpayOrder, paymentMode, verifyCheckout } from '@/lib/payments'
import { getOrder, markPaid, setProviderOrder, TicketError } from '@/lib/tickets'

export async function payDemo(id: string) {
  if (paymentMode() !== 'demo') throw new Error('Demo payments are off')
  const order = getOrder(getDb(), id)
  if (order?.status === 'pending' && order.hold_until > Date.now()) markPaid(getDb(), id, `demo_${id}`)
  revalidatePath(`/orders/${id}`)
}

export async function startRazorpay(id: string) {
  const order = getOrder(getDb(), id)
  if (paymentMode() !== 'razorpay' || order?.status !== 'pending' || order.hold_until <= Date.now()) {
    return { error: 'This booking can no longer be paid for. Please book again.' }
  }
  try {
    // Reuse the Razorpay order on retry, so a customer cannot pay two of them.
    let providerOrderId = order.provider_order_id
    if (!providerOrderId) {
      providerOrderId = await createRazorpayOrder(order.amount, order.id)
      providerOrderId = setProviderOrder(getDb(), id, providerOrderId)
    }
    return { key: process.env.RAZORPAY_KEY_ID!, providerOrderId, amount: order.amount }
  } catch (error) {
    if (error instanceof TicketError) return { error: error.message }
    throw error
  }
}

export async function confirmRazorpay(id: string, paymentId: string, signature: string) {
  const order = getOrder(getDb(), id)
  if (!order?.provider_order_id || !verifyCheckout(order.provider_order_id, paymentId, signature)) return false
  markPaid(getDb(), id, paymentId)
  revalidatePath(`/orders/${id}`)
  return true
}
