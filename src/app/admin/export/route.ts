import { getDb } from '@/lib/db'
import { csvCell } from '@/lib/format'
import { listAttendees } from '@/lib/tickets'
import { isAdmin } from '../auth'

export async function GET() {
  if (!(await isAdmin())) return new Response('Log in first', { status: 401 })
  const rows = [
    ['Name', 'Email', 'Event', 'Ticket type', 'Quantity', 'Amount (INR)', 'Status', 'Payment', 'Ordered at'],
    ...listAttendees(getDb()).map((order) => [
      order.name, order.email, order.title, order.tier, order.quantity, order.amount / 100, order.status,
      order.payment_id ?? '', new Date(order.created_at).toISOString(),
    ]),
  ]
  return new Response(rows.map((row) => row.map(csvCell).join(',')).join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="orders.csv"' },
  })
}
