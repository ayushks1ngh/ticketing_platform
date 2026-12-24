import { createHmac, timingSafeEqual } from 'node:crypto'
import { TicketError } from './tickets'

export function paymentMode(): 'razorpay' | 'demo' | 'off' {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) return 'razorpay'
  if (process.env.PAYMENTS === 'demo' || process.env.NODE_ENV !== 'production') return 'demo'
  return 'off'
}

export function verifySignature(message: string, signature: string, secret: string | undefined) {
  if (!secret) return false
  const expected = Buffer.from(createHmac('sha256', secret).update(message).digest('hex'))
  const actual = Buffer.from(signature)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

export function verifyCheckout(orderId: string, paymentId: string, signature: string) {
  return verifySignature(`${orderId}|${paymentId}`, signature, process.env.RAZORPAY_KEY_SECRET)
}

/** Amount is in paise. */
export async function createRazorpayOrder(amount: number, receipt: string) {
  const keys = `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(keys).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount, currency: 'INR', receipt }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null)
  if (!response?.ok) {
    console.error('Razorpay order failed', response?.status)
    throw new TicketError('Payments are unavailable right now. Please try again.')
  }
  return ((await response.json()) as { id: string }).id
}
