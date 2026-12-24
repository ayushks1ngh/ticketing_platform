import type { Database } from 'better-sqlite3'
import { randomBytes, randomUUID } from 'node:crypto'

export const HOLD_MS = 10 * 60_000
export const MAX_PER_ORDER = 5

export interface Event {
  id: number
  title: string
  description: string
  category: string
  venue: string
  starts_at: number
}

export interface Tier {
  id: number
  event_id: number
  name: string
  description: string
  price: number
  early_price: number | null
  early_until: number | null
  capacity: number
  /** Seats that are paid for or held by an open checkout. */
  taken: number
}

export interface Order {
  id: string
  tier_id: number
  quantity: number
  amount: number
  name: string
  email: string
  status: 'pending' | 'paid' | 'refund_due'
  created_at: number
  hold_until: number
  provider_order_id: string | null
  payment_id: string | null
}

export interface OrderDetails extends Order {
  event_id: number
  title: string
  venue: string
  starts_at: number
  tier: string
}

/** An error whose message is safe to show to the customer. */
export class TicketError extends Error {}

const TIER_QUERY = `
  SELECT t.*, COALESCE((
    SELECT SUM(o.quantity) FROM orders o
    WHERE o.tier_id = t.id AND (o.status = 'paid' OR (o.status = 'pending' AND o.hold_until > @now))
  ), 0) AS taken
  FROM tiers t`

export function currentPrice(tier: Tier, now = Date.now()) {
  const early = tier.early_price !== null && tier.early_until !== null && now < tier.early_until
  return early ? tier.early_price! : tier.price
}

export function listEvents(db: Database, now = Date.now()) {
  const events = db.prepare('SELECT * FROM events WHERE starts_at > ? ORDER BY starts_at').all(now) as Event[]
  return events.map((event) => ({
    ...event,
    fromPrice: Math.min(...getTiers(db, event.id, now).map((tier) => currentPrice(tier, now))),
  }))
}

export function getEvent(db: Database, id: number) {
  return db.prepare('SELECT * FROM events WHERE id = ?').get(id) as Event | undefined
}

export function getTiers(db: Database, eventId: number, now = Date.now()) {
  return db.prepare(`${TIER_QUERY} WHERE t.event_id = @eventId ORDER BY t.price`).all({ now, eventId }) as Tier[]
}

function getTier(db: Database, id: number, now: number) {
  return db.prepare(`${TIER_QUERY} WHERE t.id = @id`).get({ now, id }) as Tier | undefined
}

export function getOrder(db: Database, id: string) {
  return db
    .prepare(
      `SELECT o.*, e.id AS event_id, e.title, e.venue, e.starts_at, t.name AS tier
       FROM orders o JOIN tiers t ON t.id = o.tier_id JOIN events e ON e.id = t.event_id
       WHERE o.id = ?`,
    )
    .get(id) as OrderDetails | undefined
}

export function getOrderTickets(db: Database, orderId: string) {
  return db.prepare('SELECT code, checked_in_at FROM tickets WHERE order_id = ? ORDER BY rowid').all(orderId) as {
    code: string
    checked_in_at: number | null
  }[]
}

export function createOrder(
  db: Database,
  input: { tierId: number; quantity: number; name: string; email: string },
  now = Date.now(),
) {
  const name = input.name.trim()
  const email = input.email.trim().toLowerCase()
  if (!name || name.length > 100) throw new TicketError('Enter your name')
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new TicketError('Enter a valid email')
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > MAX_PER_ORDER) {
    throw new TicketError(`Choose between 1 and ${MAX_PER_ORDER} tickets`)
  }

  // "Immediate" takes the write lock before counting seats, so two buyers
  // cannot both claim the last one.
  return db
    .transaction(() => {
      const tier = getTier(db, input.tierId, now)
      if (!tier) throw new TicketError('That ticket type does not exist')
      if (getEvent(db, tier.event_id)!.starts_at <= now) throw new TicketError('Sales for this event have closed')
      const left = Math.max(0, tier.capacity - tier.taken)
      if (left < input.quantity) throw new TicketError(left ? `Only ${left} left` : 'Sold out')
      const id = randomUUID()
      db.prepare(
        `INSERT INTO orders (id, tier_id, quantity, amount, name, email, status, created_at, hold_until)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      ).run(id, tier.id, input.quantity, currentPrice(tier, now) * input.quantity, name, email, now, now + HOLD_MS)
      return getOrder(db, id)!
    })
    .immediate()
}

/** Keeps the first provider order if two requests race, and returns the one kept. */
export function setProviderOrder(db: Database, id: string, providerOrderId: string) {
  db.prepare('UPDATE orders SET provider_order_id = ? WHERE id = ? AND provider_order_id IS NULL').run(providerOrderId, id)
  return getOrder(db, id)!.provider_order_id!
}

export function findByProviderOrder(db: Database, providerOrderId: string) {
  const row = db.prepare('SELECT id FROM orders WHERE provider_order_id = ?').get(providerOrderId) as
    | { id: string }
    | undefined
  return row && getOrder(db, row.id)
}

/**
 * Records a verified payment and issues tickets. The browser and the webhook
 * both report each payment, so repeated calls must change nothing.
 */
export function markPaid(db: Database, id: string, paymentId: string, now = Date.now()) {
  return db
    .transaction(() => {
      const order = getOrder(db, id)
      if (!order) throw new TicketError('Order not found')
      if (order.status !== 'pending') return order
      const tier = getTier(db, order.tier_id, now)!
      const holdExpired = order.hold_until <= now
      // Payment arrived after the hold ended and the seats went to someone else.
      const oversold = holdExpired && tier.capacity - tier.taken < order.quantity
      const status = oversold ? 'refund_due' : 'paid'
      db.prepare('UPDATE orders SET status = ?, payment_id = ? WHERE id = ?').run(status, paymentId, id)
      if (!oversold) {
        const add = db.prepare('INSERT INTO tickets (code, order_id) VALUES (?, ?)')
        for (let i = 0; i < order.quantity; i++) add.run(randomBytes(8).toString('hex').toUpperCase(), id)
      }
      return getOrder(db, id)!
    })
    .immediate()
}

export function checkIn(db: Database, rawCode: string, now = Date.now()) {
  const code = rawCode.trim().toUpperCase()
  const ticket = db
    .prepare(
      `SELECT k.checked_in_at, o.name, t.name AS tier, e.title
       FROM tickets k JOIN orders o ON o.id = k.order_id JOIN tiers t ON t.id = o.tier_id
       JOIN events e ON e.id = t.event_id WHERE k.code = ?`,
    )
    .get(code) as { checked_in_at: number | null; name: string; tier: string; title: string } | undefined
  if (!ticket) return { ok: false, message: 'No ticket has this code' }
  const who = `${ticket.name}, ${ticket.tier}, ${ticket.title}`
  const { changes } = db
    .prepare('UPDATE tickets SET checked_in_at = ? WHERE code = ? AND checked_in_at IS NULL')
    .run(now, code)
  return changes
    ? { ok: true, message: `Checked in: ${who}` }
    : { ok: false, message: `Already used: ${who}` }
}

export function createEvent(
  db: Database,
  input: Omit<Event, 'id'> & { tier: string; price: number; capacity: number },
) {
  return db.transaction(() => {
    const id = db
      .prepare('INSERT INTO events (title, description, category, venue, starts_at) VALUES (?, ?, ?, ?, ?)')
      .run(input.title, input.description, input.category, input.venue, input.starts_at).lastInsertRowid
    db.prepare("INSERT INTO tiers (event_id, name, description, price, capacity) VALUES (?, ?, '', ?, ?)").run(
      id, input.tier, input.price, input.capacity,
    )
    return Number(id)
  })()
}

export function updateTier(db: Database, id: number, price: number, capacity: number, now = Date.now()) {
  db.transaction(() => {
    const tier = getTier(db, id, now)
    if (!tier) throw new TicketError('That ticket type does not exist')
    if (capacity < tier.taken) throw new TicketError(`${tier.taken} seats are already taken`)
    db.prepare('UPDATE tiers SET price = ?, capacity = ? WHERE id = ?').run(price, capacity, id)
  }).immediate()
}

export function salesByTier(db: Database) {
  return db
    .prepare(
      `SELECT t.id, e.title, t.name AS tier, t.price, t.capacity, COALESCE(SUM(o.quantity), 0) AS sold,
              COALESCE(SUM(o.amount), 0) AS revenue
       FROM tiers t JOIN events e ON e.id = t.event_id
       LEFT JOIN orders o ON o.tier_id = t.id AND o.status = 'paid'
       GROUP BY t.id ORDER BY e.starts_at, t.price`,
    )
    .all() as { id: number; title: string; tier: string; price: number; capacity: number; sold: number; revenue: number }[]
}

export function listAttendees(db: Database) {
  return db
    .prepare(
      `SELECT o.*, e.id AS event_id, e.title, e.venue, e.starts_at, t.name AS tier
       FROM orders o JOIN tiers t ON t.id = o.tier_id JOIN events e ON e.id = t.event_id
       WHERE o.status != 'pending' ORDER BY o.created_at DESC`,
    )
    .all() as OrderDetails[]
}
