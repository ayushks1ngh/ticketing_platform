import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getDb } from '@/lib/db'
import { formatDate } from '@/lib/format'
import { currentPrice, getEvent, getTiers } from '@/lib/tickets'
import BookingForm from './booking-form'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: getEvent(getDb(), Number((await params).id))?.title }
}

export default async function EventPage({ params }: Props) {
  const event = getEvent(getDb(), Number((await params).id))
  if (!event) notFound()
  const now = Date.now()
  const tiers = getTiers(getDb(), event.id, now).map((tier) => ({
    id: tier.id,
    name: tier.name,
    description: tier.description,
    price: currentPrice(tier, now),
    fullPrice: tier.price,
    left: Math.max(0, tier.capacity - tier.taken),
  }))

  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <div>
        <p className="font-medium text-indigo-600 dark:text-indigo-400">{event.category}</p>
        <h1 className="mt-1 text-4xl font-bold">{event.title}</h1>
        <p className="mt-6">{formatDate(event.starts_at)}</p>
        <p>{event.venue}</p>
        <p className="mt-6 text-gray-600 dark:text-gray-300">{event.description}</p>
      </div>
      {event.starts_at > now ? <BookingForm tiers={tiers} /> : <p className="card">Sales for this event have closed.</p>}
    </div>
  )
}
