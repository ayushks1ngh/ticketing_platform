'use client'

import Script from 'next/script'
import { useState } from 'react'
import { confirmRazorpay, startRazorpay } from './actions'

interface RazorpayResult {
  razorpay_payment_id: string
  razorpay_signature: string
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open(): void }
  }
}

export default function RazorpayButton({ orderId, name, email }: { orderId: string; name: string; email: string }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function pay() {
    if (!window.Razorpay) return setMessage('Checkout is still loading. Please try again.')
    setBusy(true)
    setMessage('')
    try {
      const start = await startRazorpay(orderId)
      if (start.error !== undefined) {
        setMessage(start.error)
        return setBusy(false)
      }
      new window.Razorpay({
        key: start.key,
        order_id: start.providerOrderId,
        amount: start.amount,
        currency: 'INR',
        name: 'Party Tickets',
        prefill: { name, email },
        modal: { ondismiss: () => setBusy(false) },
        handler: async (result: RazorpayResult) => {
          const ok = await confirmRazorpay(orderId, result.razorpay_payment_id, result.razorpay_signature).catch(() => false)
          if (!ok) setMessage('We are still confirming your payment. Refresh this page in a minute.')
        },
      }).open()
    } catch {
      setMessage('Something went wrong. Please try again.')
      setBusy(false)
    }
  }

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" />
      <button type="button" onClick={pay} disabled={busy} className="button-primary">Pay now</button>
      {message && <p role="alert">{message}</p>}
    </>
  )
}
