# Mini wallet

Four people, Asha, Ravi, Meena and Kiran, send money to one another. Each starts with ₹1,000.00, and the total always stays at ₹4,000.00.

![Asha's wallet after sending money](docs/screenshots/2-desktop-asha-after-send.png)

## Run it

Needs Node 22 (22.12 or newer) and Docker.

```bash
npm install
cp .env.example .env
npm run db:up
npm run build
npm start
```

Open two tabs:

- Asha: http://localhost:3000/?user=u1
- Ravi: http://localhost:3000/?user=u2

Set `PORT` to use another port. For development with hot reload, run `npm run dev` and open http://localhost:5173.

Without Docker, set `DATABASE_URL` in `.env` to any Postgres database. Tables are created at startup.

Balances and history survive restarts. To put everyone back to ₹1,000.00, run `npm run db:reset`. It erases all history in the database that `DATABASE_URL` points to.

## Test it

Tests need the database from `npm run db:up`. Each test uses its own schema, so your data is not touched.

| Command | What it runs |
|---|---|
| `npm test` | Unit, application, API and client tests |
| `npm run test:e2e` | Production build, then browser tests on it. Needs Google Chrome |
| `npm run typecheck` | TypeScript checks |

Run only one `test:e2e` at a time, because each run rebuilds `dist/client`.

## How it works

```
shared/contracts.ts    API types used by server, client and tests
server/src/
  domain/              Money, transfer rules, errors
  application/         Use cases, and the interfaces they need
  infrastructure/      Postgres storage and migrations, event bus
  http/                Routes, error mapping, server-sent events
  createWalletApp.ts   Connects the layers
client/src/
  app/                 Page layout and the acting user
  features/            Balances, sending, history, notifications
  live/                Event stream, polling, refreshing
  api/  lib/  ui/      API calls, money formatting, shared components
tests/                 unit, application, api, client, e2e
```

Dependencies point inward: `http` → `application` → `domain`.

**Money is never lost or created.** Amounts are integer paise inside the server. A transfer is one database transaction that locks both people before checking balances. All of it is saved, or none.

**Retries are safe.** The first response to an `Idempotency-Key` is saved in the same transaction and replayed, even after a restart. If the app gets no answer to a transfer, it locks the form and offers a retry with the same key, even after a reload.

**Tabs stay in sync.** Visible tabs listen for server-sent events and refetch when something changes. If the stream drops, or the tab is hidden, they poll every 2 seconds.

## Deploy it for free

You need a Neon account (database) and a Render account (app).

1. On Neon, create a project and copy its **direct** connection string, the one without `-pooler`.
2. On Render, create a Blueprint from this repository. It reads `render.yaml` and asks for `DATABASE_URL`.

On the free plans, Render stops the app after 15 quiet minutes and takes about a minute to wake it. Neon pauses after 5, and wakes within about a second.

## Limits

- **There is no login.** "Acting as" is a demo control, not security: anyone who can reach the server can move anyone's money.
- **Instant updates need one server.** Transfers stay correct with several, but tabs connected to another server would not be told about a transfer.
- **History is not paged,** so it is loaded in full every time.
- Tabs hidden for over 10 minutes stop updating until they are shown.

## More

- [SPEC.md](SPEC.md): API rules and edge cases
- [DECISIONS.md](DECISIONS.md): decisions and trade-offs
- [IMPROVEMENTS.md](IMPROVEMENTS.md): what changed since the first version, and why
- [PROMPTS.md](PROMPTS.md): AI prompt log
