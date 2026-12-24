import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Database } from 'better-sqlite3'
import { openDatabase } from '@/lib/db'
import { csvCell, formatPrice } from '@/lib/format'
import { paymentMode, verifyCheckout } from '@/lib/payments'
import { createSession, isAdminPassword, isValidSession, SESSION_MS } from '@/lib/session'
import {
  checkIn, createEvent, createOrder, currentPrice, getOrderTickets, getTiers, HOLD_MS, listEvents, markPaid, updateTier,
} from '@/lib/tickets'

const NOW = Date.now()
const buyer = { name: 'Asha', email: 'Asha@example.com' }
let db: Database
let tierId: number
let eventId: number

beforeEach(() => {
  db = openDatabase(':memory:')
  eventId = createEvent(db, {
    title: 'Gig', description: '', category: 'Music', venue: 'Hall',
    starts_at: NOW + 86_400_000, tier: 'Entry', price: 10_000, capacity: 3,
  })
  tierId = getTiers(db, eventId)[0].id
})
afterEach(() => vi.unstubAllEnvs())

const order = (quantity = 1, now = NOW) => createOrder(db, { tierId, quantity, ...buyer }, now)

describe('orders', () => {
  it('charges the stored price and holds seats', () => {
    expect(order(2)).toMatchObject({ amount: 20_000, status: 'pending', email: 'asha@example.com' })
    expect(getTiers(db, eventId, NOW)[0].taken).toBe(2)
  })

  it('never sells more than the capacity', () => {
    order(2)
    expect(() => order(2)).toThrow('Only 1 left')
    order(1)
    expect(() => order(1)).toThrow('Sold out')
  })

  it('releases seats when a hold expires', () => {
    order(3)
    expect(order(3, NOW + HOLD_MS + 1).status).toBe('pending')
  })

  it.each([0, 6, 1.5, NaN])('rejects a quantity of %s', (quantity) => {
    expect(() => order(quantity)).toThrow('Choose between')
  })

  it('rejects bad details and closed events', () => {
    expect(() => createOrder(db, { tierId, quantity: 1, name: ' ', email: 'a@b.co' })).toThrow('name')
    expect(() => createOrder(db, { tierId, quantity: 1, name: 'A', email: 'nope' })).toThrow('email')
    expect(() => order(1, NOW + 2 * 86_400_000)).toThrow('closed')
  })

  it('applies early-bird prices only until they end', () => {
    const tier = getTiers(db, 1)[0]
    expect(currentPrice(tier, tier.early_until! - 1)).toBe(tier.early_price)
    expect(currentPrice(tier, tier.early_until!)).toBe(tier.price)
  })

  it('hides past events', () => {
    expect(listEvents(db, NOW).some((event) => event.id === eventId)).toBe(true)
    expect(listEvents(db, NOW + 2 * 86_400_000).some((event) => event.id === eventId)).toBe(false)
  })
})

describe('payment', () => {
  it('issues one ticket per seat, once', () => {
    const { id } = order(2)
    markPaid(db, id, 'pay_1', NOW)
    markPaid(db, id, 'pay_1', NOW)
    expect(getOrderTickets(db, id)).toHaveLength(2)
  })

  it('accepts a late payment when seats are still free', () => {
    const { id } = order(2)
    expect(markPaid(db, id, 'pay_1', NOW + HOLD_MS + 1).status).toBe('paid')
  })

  it('flags a late payment for refund when the seats are gone', () => {
    const { id } = order(2)
    const later = NOW + HOLD_MS + 1
    order(3, later)
    expect(markPaid(db, id, 'pay_1', later).status).toBe('refund_due')
    expect(getOrderTickets(db, id)).toHaveLength(0)
  })

  it('verifies Razorpay signatures', () => {
    vi.stubEnv('RAZORPAY_KEY_SECRET', 'secret')
    const good = createHmac('sha256', 'secret').update('order_1|pay_1').digest('hex')
    expect(verifyCheckout('order_1', 'pay_1', good)).toBe(true)
    expect(verifyCheckout('order_1', 'pay_2', good)).toBe(false)
    expect(verifyCheckout('order_1', 'pay_1', '')).toBe(false)
    vi.stubEnv('RAZORPAY_KEY_SECRET', '')
    expect(verifyCheckout('order_1', 'pay_1', good)).toBe(false)
  })

  it('never falls back to demo payments in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('RAZORPAY_KEY_ID', '')
    vi.stubEnv('PAYMENTS', '')
    expect(paymentMode()).toBe('off')
    vi.stubEnv('PAYMENTS', 'demo')
    expect(paymentMode()).toBe('demo')
  })
})

describe('admin', () => {
  it('checks a ticket in once', () => {
    const { id } = order()
    markPaid(db, id, 'pay_1', NOW)
    const [{ code }] = getOrderTickets(db, id)
    expect(checkIn(db, ` ${code.toLowerCase()} `).ok).toBe(true)
    expect(checkIn(db, code)).toMatchObject({ ok: false, message: expect.stringContaining('Already used') })
    expect(checkIn(db, 'nope').ok).toBe(false)
  })

  it('will not cut capacity below seats taken', () => {
    order(2)
    expect(() => updateTier(db, tierId, 10_000, 1, NOW)).toThrow('already taken')
    updateTier(db, tierId, 12_000, 2, NOW)
    expect(getTiers(db, eventId, NOW)[0]).toMatchObject({ price: 12_000, capacity: 2 })
  })

  it('signs sessions that expire and cannot be forged', () => {
    vi.stubEnv('SESSION_SECRET', 'secret')
    const session = createSession(NOW)
    expect(isValidSession(session, NOW)).toBe(true)
    expect(isValidSession(session, NOW + SESSION_MS)).toBe(false)
    expect(isValidSession(`9${session}`, NOW)).toBe(false)
    expect(isValidSession(undefined)).toBe(false)
  })

  it('refuses every password when none is set', () => {
    vi.stubEnv('ADMIN_PASSWORD', '')
    expect(isAdminPassword('')).toBe(false)
    vi.stubEnv('ADMIN_PASSWORD', 'right')
    expect(isAdminPassword('right')).toBe(true)
    expect(isAdminPassword('wrong')).toBe(false)
  })

  it('formats rupees', () => {
    expect(formatPrice(159_920)).toBe('₹1,599.20')
    expect(formatPrice(99_900)).toBe('₹999')
  })

  it('makes CSV cells safe for spreadsheets', () => {
    expect(csvCell('=1+1')).toBe(`"'=1+1"`)
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
  })
})
