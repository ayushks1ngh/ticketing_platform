import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  venue TEXT NOT NULL,
  starts_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tiers (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  early_price INTEGER CHECK (early_price > 0),
  early_until INTEGER,
  capacity INTEGER NOT NULL CHECK (capacity >= 0)
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  tier_id INTEGER NOT NULL REFERENCES tiers(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  amount INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'refund_due')),
  created_at INTEGER NOT NULL,
  hold_until INTEGER NOT NULL,
  provider_order_id TEXT UNIQUE,
  payment_id TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS orders_by_tier ON orders(tier_id, status);
CREATE TABLE IF NOT EXISTS tickets (
  code TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  checked_in_at INTEGER
);
CREATE INDEX IF NOT EXISTS tickets_by_order ON tickets(order_id);
`

const DAY = 86_400_000

function seed(db: Database.Database) {
  const addEvent = db.prepare(
    'INSERT INTO events (title, description, category, venue, starts_at) VALUES (?, ?, ?, ?, ?)',
  )
  const addTier = db.prepare(
    `INSERT INTO tiers (event_id, name, description, price, early_price, early_until, capacity)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
  const now = Date.now()
  // 7 pm Indian time (13:30 UTC) today.
  const evening = Math.floor(now / DAY) * DAY + 13.5 * 3_600_000
  const samples = [
    ['Summer Music Festival', 'A day of live music, food stalls and dancing under the sun.', 'Music', 'Central Park', 45, 999],
    ['Tech Conference', 'Talks and workshops from people building modern software.', 'Technology', 'Convention Center', 60, 1999],
    ['Food & Wine Festival', 'Taste dishes and wines from the best local kitchens.', 'Food & Drink', 'Waterfront Plaza', 75, 749],
  ] as const
  for (const [title, description, category, venue, days, price] of samples) {
    const event = addEvent.run(title, description, category, venue, evening + days * DAY).lastInsertRowid
    addTier.run(event, 'General Admission', 'Entry to all main areas', price * 100, price * 80, now + 14 * DAY, 500)
    addTier.run(event, 'VIP Pass', 'Priority entry, best views and the lounge', price * 300, null, null, 50)
  }
}

export function openDatabase(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new Database(path)
  db.pragma('busy_timeout = 5000')
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  // One write transaction, so two processes starting together cannot seed twice.
  db.transaction(() => {
    db.exec(SCHEMA)
    if (!db.prepare('SELECT 1 FROM events LIMIT 1').get()) seed(db)
  }).immediate()
  return db
}

const shared = globalThis as typeof globalThis & { ticketDb?: Database.Database }

export function getDb() {
  return (shared.ticketDb ??= openDatabase(process.env.DATABASE_PATH || './data/tickets.db'))
}
