# Mini wallet

Four people, Asha, Ravi, Meena and Kiran, send money to one another. Each starts with ₹1,000.00, and the total always stays at ₹4,000.00.

![Asha's wallet after sending money](docs/screenshots/2-desktop-asha-after-send.png)

## Run it

Needs Node 22.12 or newer.

```bash
npm install
npm run build
npm start
```

Open two tabs:

- Asha: http://localhost:3000/?user=u1
- Ravi: http://localhost:3000/?user=u2

Set `PORT` to use another port. For development with hot reload, run `npm run dev` and open http://localhost:5173.

Balances are kept in memory, so a restart puts everyone back to ₹1,000.00.

## Test it

| Command | What it runs |
|---|---|
| `npm test` | Unit, API and client tests |
| `npm run test:e2e` | Browser tests against the production build. Needs Google Chrome |
| `npm run typecheck` | TypeScript checks |

Run only one `test:e2e` at a time, because each run rebuilds `dist/client`.

## How it works

```
shared/contracts.ts    API types used by server, client and tests
server/src/
  domain/              Money, transfer rules, errors
  application/         Use cases, and the interfaces they need
  infrastructure/      In-memory stores, event bus, seed data
  http/                Routes, error mapping, server-sent events
  createWalletApp.ts   Connects the layers
client/src/
  app/                 Page layout and the acting user
  features/            Balances, sending, history, notifications
  live/                Event stream, polling, refreshing
  api/  lib/  ui/      API calls, money formatting, shared components
tests/                 unit, api, client, e2e
```

Dependencies point inward: `http` → `application` → `domain`.

**Money is never lost or created.** Amounts are integer paise inside the server. A transfer runs in one synchronous step that checks everything before it changes anything, so no other request can interleave.

**Retries are safe.** The first response to an `Idempotency-Key` is stored and replayed. If the app gets no answer to a transfer, it locks the form and offers a retry with the same key, even after a reload.

**Tabs stay in sync.** Visible tabs listen for server-sent events and refetch when something changes. If the stream drops, or the tab is hidden, they poll every 2 seconds.

## Limits

- **There is no login.** "Acting as" is a demo control, not security: anyone who can reach the server can move anyone's money.
- **One server process only.** Several processes would each have their own balances. A real deployment needs a database with transactions.
- Browsers slow down polling in tabs that stay hidden for several minutes. Those tabs refresh as soon as they are shown.

## More

- [SPEC.md](SPEC.md): API rules and edge cases
- [DECISIONS.md](DECISIONS.md): decisions and trade-offs
- [PROMPTS.md](PROMPTS.md): AI prompt log
