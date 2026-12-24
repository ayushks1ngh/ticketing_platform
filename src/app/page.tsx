import Link from 'next/link'
import { getDb } from '@/lib/db'
import { formatDate, formatPrice } from '@/lib/format'
import { listEvents } from '@/lib/tickets'

export const dynamic = 'force-dynamic'

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; category?: string | string[] }>
}) {
  const params = await searchParams
  const query = String(params.q ?? '').trim()
  const category = String(params.category ?? '')
  const all = listEvents(getDb())
  const categories = [...new Set(all.map((event) => event.category))].sort()
  const events = all.filter(
    (event) =>
      (!category || event.category === category) &&
      `${event.title} ${event.description} ${event.venue}`.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <>
      <h1 className="text-4xl font-bold">Upcoming events</h1>
      <form className="my-8 flex flex-col gap-3 sm:flex-row">
        <input name="q" type="search" defaultValue={query} placeholder="Search events" aria-label="Search events" className="field" />
        <select name="category" defaultValue={category} aria-label="Category" className="field sm:w-56">
          <option value="">All categories</option>
          {categories.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <button className="button-primary">Search</button>
      </form>
      {events.length === 0 && <p>No events match your search.</p>}
      <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {events.map((event) => (
          <li key={event.id}>
            <Link href={`/events/${event.id}`} className="card block h-full hover:ring-2 hover:ring-indigo-500">
              <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">{event.category}</p>
              <h2 className="mt-1 text-xl font-semibold">{event.title}</h2>
              <p className="mt-2 text-gray-600 dark:text-gray-300">{event.description}</p>
              <p className="mt-4 text-sm">{formatDate(event.starts_at)}</p>
              <p className="text-sm">{event.venue}</p>
              <p className="mt-4 font-semibold">From {formatPrice(event.fromPrice)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
