import type { Metadata } from 'next'
import { getDb } from '@/lib/db'
import { formatDate, formatPrice } from '@/lib/format'
import { listAttendees, salesByTier } from '@/lib/tickets'
import { addEvent, checkInTicket, logIn, logOut, saveTier } from './actions'
import AdminForm from './admin-form'
import { isAdmin } from './auth'

export const metadata: Metadata = { title: 'Admin', robots: { index: false } }

const EVENT_FIELDS = [
  ['title', 'Title', 'text'], ['category', 'Category', 'text'], ['venue', 'Venue', 'text'],
  ['starts_at', 'Starts (Indian time)', 'datetime-local'], ['tier', 'Ticket type', 'text'],
  ['price', 'Price (₹)', 'number'], ['capacity', 'Capacity', 'number'],
] as const

export default async function AdminPage() {
  if (!(await isAdmin())) {
    return (
      <AdminForm action={logIn} button="Log in" className="card mx-auto max-w-sm space-y-4">
        <h1 className="text-2xl font-bold">Admin</h1>
        <label className="block">
          Password
          <input name="password" type="password" required autoComplete="current-password" className="field mt-1" />
        </label>
      </AdminForm>
    )
  }

  const sales = salesByTier(getDb())
  const orders = listAttendees(getDb())
  const totals = [
    ['Revenue', formatPrice(sales.reduce((sum, tier) => sum + tier.revenue, 0))],
    ['Tickets sold', sales.reduce((sum, tier) => sum + tier.sold, 0)],
    ['Refunds due', orders.filter((order) => order.status === 'refund_due').length],
  ]

  return (
    <div className="space-y-10">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Admin</h1>
        <form action={logOut}><button className="underline">Log out</button></form>
      </div>
      <dl className="grid gap-4 sm:grid-cols-3">
        {totals.map(([label, value]) => (
          <div key={label} className="card"><dt>{label}</dt><dd className="text-2xl font-bold">{value}</dd></div>
        ))}
      </dl>

      <section className="card">
        <h2 className="mb-4 text-xl font-semibold">Check in a ticket</h2>
        <AdminForm action={checkInTicket} button="Check in" className="flex flex-wrap items-center gap-3">
          <input name="code" required aria-label="Ticket code" placeholder="Ticket code" autoComplete="off" className="field max-w-xs font-mono" />
        </AdminForm>
      </section>

      <section className="card">
        <h2 className="mb-4 text-xl font-semibold">Ticket types</h2>
        <ul className="divide-y divide-gray-200 dark:divide-gray-700">
          {sales.map((tier) => (
            <li key={tier.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
              <p>
                <span className="block font-semibold">{tier.title}: {tier.tier}</span>
                {tier.sold} sold, {formatPrice(tier.revenue)}
              </p>
              <AdminForm action={saveTier} button="Save" className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="id" value={tier.id} />
                <label>₹ <input name="price" type="number" min="1" step="0.01" defaultValue={tier.price / 100} className="field w-28" /></label>
                <label>Capacity <input name="capacity" type="number" min="0" defaultValue={tier.capacity} className="field w-24" /></label>
              </AdminForm>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2 className="mb-4 text-xl font-semibold">Add an event</h2>
        <AdminForm action={addEvent} button="Add event" className="grid items-end gap-4 sm:grid-cols-2">
          {EVENT_FIELDS.map(([name, label, type]) => (
            <label key={name}>{label}<input name={name} type={type} required min={type === 'number' ? 1 : undefined} className="field mt-1" /></label>
          ))}
          <label className="sm:col-span-2">Description<textarea name="description" rows={3} className="field mt-1" /></label>
        </AdminForm>
      </section>

      <section className="card overflow-x-auto">
        <div className="mb-4 flex justify-between">
          <h2 className="text-xl font-semibold">Orders</h2>
          <a href="/admin/export" className="underline">Download CSV</a>
        </div>
        {orders.length === 0 ? <p>No orders yet.</p> : (
          <table className="w-full text-left text-sm">
            <thead><tr><th>Name</th><th>Email</th><th>Event</th><th>Tickets</th><th>Paid</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {orders.slice(0, 100).map((order) => (
                <tr key={order.id}>
                  <td className="py-2">{order.name}</td><td>{order.email}</td><td>{order.title}</td>
                  <td>{order.quantity} × {order.tier}</td><td>{formatPrice(order.amount)}</td>
                  <td>{order.status === 'paid' ? 'Paid' : 'Refund due'}</td><td>{formatDate(order.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
