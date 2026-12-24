import { getDb } from '@/lib/db'
import { verifySignature } from '@/lib/payments'
import { findByProviderOrder, markPaid } from '@/lib/tickets'

/** Confirms payments even when the customer closes the browser too early. */
export async function POST(request: Request) {
  const body = await request.text()
  const signature = request.headers.get('x-razorpay-signature') ?? ''
  if (!verifySignature(body, signature, process.env.RAZORPAY_WEBHOOK_SECRET)) {
    return new Response('Bad signature', { status: 401 })
  }
  const event = JSON.parse(body)
  const payment = event.payload?.payment?.entity
  if (event.event === 'payment.captured' && payment?.order_id) {
    const order = findByProviderOrder(getDb(), payment.order_id)
    if (order) markPaid(getDb(), order.id, payment.id)
  }
  return new Response('ok')
}
