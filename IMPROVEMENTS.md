# Improvement log

What changed after the first in-memory version, what it was like before, and why. The first version is on `main`; these changes are on `feat/postgres`.

"Agreed" items were chosen by the project owner. "Builder" items were found and added during the work.

## Agreed

### 1. Postgres instead of memory

- **Before:** Balances, history and idempotency keys lived in `Map`s. A restart erased them, so a transfer retried after a restart could run again.
- **Now:** All three are in Postgres and survive restarts. The schema is in `server/src/infrastructure/postgres/migrations/` and is applied at startup.
- **Why:** Free hosting restarts the app at any time and wipes its files. Neon keeps the data outside the app server.
- **Cost:** Development and tests need a database. `npm run db:up` starts one in Docker.

### 2. Each transfer is one database transaction

- **Before:** A transfer was safe because it ran in one synchronous step in one process.
- **Now:** One transaction claims the key, locks both people, checks, moves the money, records it and stores the response. All of it is saved, or none.
  - Row locks stop two transfers from spending the same money.
  - Locks are always taken in id order, so opposite transfers cannot deadlock.
  - A second request with the same key waits for the first, then replays its response.
  - The database itself refuses negative balances.
- **Why:** Database calls are asynchronous, so the old guarantee would have disappeared.
- **Cost:** Seven short database round trips per transfer.

### 3. Tests run against real Postgres

- **Before:** API tests used the in-memory stores.
- **Now:** Every test gets its own schema in a real database. New tests cover restarts, two servers on one database, deadlocks, a failure halfway through a transfer, and outages.
- **Why:** A stand-in cannot prove that locking works.
- **Checked:** Nine deliberate bugs were put into a scratch copy, such as removing the row lock. The tests caught eight. A new test now catches the ninth: announcing a transfer before it is saved.

### 4. Automatic checks on GitHub

- **Before:** Tests ran only when someone remembered.
- **Now:** `.github/workflows/ci.yml` runs types, all tests and the build on pull requests and on `main`.
- **Not yet verified:** It runs for the first time after a push.

### 5. Ready to deploy

- **Before:** No health check, no request limits, and any Node version from 22.12 up.
- **Now:**
  - `render.yaml` describes the free service, and deploys only after the checks pass.
  - `/api/health` reports that the server is up. It leaves the database out, because frequent checks would keep Neon awake and use up its free hours.
  - Each address can send 120 transfers a minute, then gets 429. The client treats 429 as "not confirmed", because an earlier try may have gone through.
  - Node is limited to version 22, because Render would otherwise pick the latest release.
- **Not yet verified:** Nothing has been deployed. Render does not document how many proxies stand in front of an app, so check the `TRUSTED_PROXIES` setting there.

## Builder

### 6. Clear answer when the database is down

- **Before:** Not applicable; memory cannot be down.
- **Now:** The API answers 503 `SERVICE_UNAVAILABLE`, and the app recovers by itself. A failed transfer does not use up its key.
- **Why:** Found by planning for outages, then checked by stopping Postgres under a running server.

### 7. Readable errors for the operator

- **Before:** A missing setting ended in a stack trace, and an outage logged about 20 lines per request.
- **Now:** Each is one line that says what is wrong. Passwords are never logged. Unexpected errors keep their stack trace.
- **Why:** The outage test buried the cause in noise.

### 8. Forgotten tabs stop polling

- **Before:** A hidden tab polled for as long as it was open.
- **Now:** It stops after 10 hidden minutes, and catches up as soon as it is shown.
- **Why:** Neon's free plan includes 100 compute hours a month, about 400 hours at the smallest size. One forgotten tab could use them up.
- **Trade-off:** A tab hidden for over 10 minutes is no longer updated within 3 seconds while hidden. Browsers already slow such tabs to about one update a minute.

### 9. Missing files give 404

- **Before:** A missing script returned the HTML page with status 200, which browsers report as a confusing script error.
- **Now:** Missing files under `/assets` give 404.
- **Why:** Tabs left open during a deploy ask for files that no longer exist.

### 10. Reset command

- **Before:** Restarting the app reset the demo.
- **Now:** `npm run db:reset` puts everyone back to ₹1,000.00.
- **Why:** Data now survives restarts.
- **Careful:** It erases all history in whichever database `DATABASE_URL` points to.

### 11. Shorter lock times

- **Before:** While holding its locks, a transfer saved the two balances in separate steps.
- **Now:** One step saves both, and starting the transaction takes one step instead of two.
- **Why:** With 60 transfers between the same two people on a busy computer, some waited over 5 seconds and got 503. Nothing was lost: no money moved and the keys stayed usable. Shorter locks make that queue move faster.
- **Remaining limit:** Transfers that share a person still run one at a time. That is what prevents double spending.

### 12. Clean stop

- **Before:** The hosting service's stop signal never reached the app, because `npm start` ran it through a wrapper. It was killed after 15 seconds.
- **Now:** Node runs directly, finishes transfers in progress and exits by itself.
- **Why:** Found by stopping the app in a Linux container, the way a host does on every deploy. Money was never at risk, because an unfinished transfer is undone.

## Left for later

| Idea | Why not now |
|---|---|
| Paged history | Agreed for a later round. It changes the API and the interface |
| Live updates across several servers | Free hosting runs one. Tabs on another server would not get instant updates |
| Expiring old idempotency keys | The brief sets no time limit, and an expired key could move money twice |
| Login | The brief asks for an "Acting as" dropdown. Anyone with the link can move money |
