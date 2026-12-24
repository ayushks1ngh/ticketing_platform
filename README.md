# Party Tickets

Event ticketing with seat holds, Razorpay payments, QR tickets and an admin area.
Built with Next.js, TypeScript, Tailwind CSS and SQLite.

- Browse and search events, with early-bird prices that end by themselves
- Seats are held for 10 minutes at checkout and can never be oversold
- One QR code per ticket
- Admin: sales, prices, capacity, new events, door check-in and CSV export

## Run it

You need Node.js 20 or newer.

```bash
git clone https://github.com/ayushks1ngh/ticketing_platform.git
cd ticketing_platform
npm install
cp .env.example .env.local   # set ADMIN_PASSWORD and SESSION_SECRET
npm run dev
```

Open http://localhost:3000. Sample events are added on first run, and the demo
checkout takes no money. The admin area is at `/admin`.

## Taking real payments

1. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Start with test keys.
2. In the Razorpay dashboard, turn on automatic capture and add a webhook for
   `payment.captured` pointing to `https://your-site/api/razorpay/webhook`. Put its
   secret in `RAZORPAY_WEBHOOK_SECRET`.

In production, checkout stays closed until the keys are set. `PAYMENTS=demo` allows
the demo checkout there, which gives tickets away for free.

## How it works

```
Event page -> createOrder (locks, counts seats, holds them) -> order page
Order page -> Razorpay -> signed result from the browser ┐
                       -> signed webhook                 ┴-> markPaid -> tickets
```

- **Prices come from the database**, never from the browser.
- **`markPaid` is safe to repeat**, because the browser and the webhook both report
  each payment.
- **Late payments:** if a hold expires and the seats sell before the money arrives, the
  order is marked "Refund due" in the admin area. Refund it in the Razorpay dashboard.
- **Order links are the key to the tickets.** They are random, and anyone with the link
  can see them.

| Path | What it holds |
|---|---|
| `src/lib/tickets.ts` | Orders, seats, tickets and check-in |
| `src/lib/payments.ts` | Razorpay and signature checks |
| `src/lib/db.ts` | Schema and sample events |
| `src/app` | Pages, server actions and the webhook |

## Deploying

The database is one file, so use a single server with a persistent disk, such as a VPS,
Railway or Fly.io. Serverless hosts such as Vercel lose the file. Back up the file at
`DATABASE_PATH`.

Tickets are not emailed yet, so buyers must keep their order link. Add a rate limit at
your proxy for `/admin` and bookings before a public launch.

## Tests

```bash
npm test
npm run typecheck
```
