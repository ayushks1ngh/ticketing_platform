import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import QRCode from 'qrcode'
import SubmitButton from '@/components/submit-button'
import { getDb } from '@/lib/db'
import { formatDate, formatPrice } from '@/lib/format'
import { paymentMode } from '@/lib/payments'
import { getOrder, getOrderTickets } from '@/lib/tickets'
import { payDemo } from './actions'
import RazorpayButton from './razorpay-button'

// The address is the only key to these tickets, so keep it out of search and referrers.
export const metadata: Metadata = { title: 'Your order', robots: { index: false }, referrer: 'no-referrer' }

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const order = getOrder(getDb(), (await params).id)
  if (!order) notFound()
  const tickets = await Promise.all(
    getOrderTickets(getDb(), order.id).map(async (ticket) => ({
      ...ticket,
      qr: await QRCode.toDataURL(ticket.code, { width: 220, margin: 2 }),
    })),
  )
  const mode = paymentMode()

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-3xl font-bold">
        {order.status === 'paid' ? 'Your tickets' : order.status === 'pending' ? 'Complete your order' : 'Refund due'}
      </h1>
      <div className="card">
        <h2 className="text-xl font-semibold">{order.title}</h2>
        <p>{formatDate(order.starts_at)}, {order.venue}</p>
        <p className="mt-3">{order.quantity} × {order.tier}</p>
        <p className="font-semibold">Total {formatPrice(order.amount)}</p>
      </div>

      {order.status === 'pending' && order.hold_until <= Date.now() && (
        <p className="card">
          This booking expired before it was paid. <Link href={`/events/${order.event_id}`} className="underline">Book again</Link>.
          If you have already paid, refresh this page in a minute.
        </p>
      )}
      {order.status === 'pending' && order.hold_until > Date.now() && (
        <div className="card space-y-4">
          <p>Your tickets are held until {formatDate(order.hold_until)}.</p>
          {mode === 'razorpay' && <RazorpayButton orderId={order.id} name={order.name} email={order.email} />}
          {mode === 'demo' && (
            <form action={payDemo.bind(null, order.id)} className="space-y-3">
              <p>This is a demo. No money will be taken.</p>
              <SubmitButton>Complete demo payment</SubmitButton>
            </form>
          )}
          {mode === 'off' && <p>Payments are not available right now.</p>}
        </div>
      )}
      {order.status === 'refund_due' && (
        <p className="card">
          Your payment arrived after the booking expired, and the tickets had sold out. The organiser needs to refund you.
          Your payment reference is {order.payment_id}.
        </p>
      )}
      {order.status === 'paid' && (
        <>
          <p>Save this page. You will need to show each code at the door.</p>
          <ul className="grid gap-4 sm:grid-cols-2">
            {tickets.map((ticket) => (
              <li key={ticket.code} className="card text-center">
                <img src={ticket.qr} alt={`QR code for ticket ${ticket.code}`} width={220} height={220} className="mx-auto" />
                <p className="mt-2 font-mono text-sm">{ticket.code}</p>
                {ticket.checked_in_at && <p className="text-sm">Used {formatDate(ticket.checked_in_at)}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
