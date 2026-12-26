# Decision log

Decisions 8 and 10 describe the first, in-memory version; 15 and 16 replace them. [IMPROVEMENTS.md](IMPROVEMENTS.md) explains what changed since.

"Confirmed" decisions were put to the project owner with their trade-offs. "Builder" decisions were made during planning or implementation.

## 1. TypeScript, Express, React and Vite (confirmed)

- **Context:** Balances live in memory, so the app needs one long-running process.
- **Options:** Express + React; Next.js; Express + plain HTML/JS; FastAPI + React.
- **Choice:** Express + React, in TypeScript throughout.
- **Trade-off:** Needs a build step. In return, API types are shared, and there is no risk of Next.js resetting or duplicating in-memory state across hot reloads and bundles.

## 2. A reused key always replays the first response, even with a different body (confirmed)

- **Context:** The brief says the same key "returns the first response and moves no money". It does not mention different bodies.
- **Options:** Replay; reject with 409.
- **Choice:** Replay, the literal reading.
- **Trade-off:** A client that reuses keys by mistake sees a success that belongs to another transfer. `Idempotency-Replayed: true` makes this detectable.

## 3. Failed responses are final too (confirmed)

- **Context:** A 422 could succeed later, once the sender has more money.
- **Options:** Remember everything; remember only successes.
- **Choice:** Remember everything, including 400, 404 and 422.
- **Trade-off:** Clients need a new key after fixing an error. In return, one key never gives two different answers.

## 4. Server-sent events with polling as fallback (confirmed)

- **Options:** SSE + polling; polling only; WebSocket.
- **Choice:** SSE + polling. Updates only flow from server to client, so WebSocket's two-way channel adds nothing.
- **Trade-off:** Two update paths to test.

## 5. A lost reply locks the form and offers Retry (confirmed)

- **Context:** After a dropped connection, the app cannot know whether money moved.
- **Options:** Lock and offer Retry; retry automatically; show an error and reset.
- **Choice:** Lock and offer Retry with the same key. The attempt is kept in `sessionStorage`, so a reload does not lose it.
- **Trade-off:** One more form state. Resetting would risk paying twice.

## 6. "Acting as" lives in the URL (confirmed)

- **Options:** URL; `sessionStorage`; memory.
- **Choice:** `?user=u2`. It survives reloads, never leaks between tabs and can be linked to.
- **Trade-off:** The user id is visible, which is acceptable without login.

## 7. Money is integer paise internally (builder)

- **Context:** `100.10 * 100` is `10009.999999999998` in floating point.
- **Choice:** Convert to integer paise on the way in and to rupees on the way out. Nothing in between uses decimals.
- **Trade-off:** Conversion code at the edge. A decimal library would also work but adds a dependency.

## 8. Atomic transfers come from synchronous code, not locks (builder, replaced by 16)

- **Context:** Node runs one piece of JavaScript at a time. Requests can only interleave at an `await`.
- **Choice:** Key lookup, validation, both balance changes, history and key storage run in one synchronous call. Store interfaces are synchronous to enforce this.
- **Trade-off:** Correct for one process only. A database version would need async interfaces, a real transaction and a unique constraint on the key.

## 9. Validation order: 400, then 404, then 422 (builder)

- **Context:** A request can break several rules at once, and the brief does not rank them.
- **Choice:** Cheapest and most general checks first. The full order is in `SPEC.md`.
- **Trade-off:** Only the first problem is reported.

## 10. Idempotency keys are global and never expire (builder, storage replaced by 15)

- **Context:** There is no login, so a key cannot be tied to a verified caller.
- **Choice:** One key space for the life of the process.
- **Trade-off:** Memory grows with every key. A production system would scope keys per account and expire them.

## 11. SSE sends a signal, not data (builder)

- **Choice:** Clients refetch after a `changed` event, so the REST endpoints stay the only source of truth, and missed events do no harm.
- **Trade-off:** Two extra requests per open tab after each transfer.

## 12. Hidden tabs close their event stream (builder)

- **Context:** Browsers allow about six HTTP/1.1 connections per host. Six open streams would block every other request.
- **Choice:** Hidden tabs poll instead, and refetch as soon as they become visible.
- **Trade-off:** Browsers slow down timers in tabs hidden for several minutes. Refetching on return covers this.

## 13. No UI kit, state library or DI container (builder)

- **Choice:** CSS Modules, React hooks and constructor arguments.
- **Trade-off:** A few small components are written by hand. Fewer dependencies, and a visual identity that is not a template.

## 14. The interface is built around one shared ₹4,000 (builder)

- **Context:** The brief asked for a premium look that avoids generic dashboards.
- **Choice:** One bar shows the whole ₹4,000 split by who holds it, and doubles as the balance list. Each person has an Indian banknote colour, which also tints their tab.
- **Trade-off:** A bar gives small shares little room, so phones use one row per person.

## 15. Postgres on Neon (confirmed)

- **Context:** The app is to be deployed for free. Render's free plan wipes local files and restarts at any time.
- **Options:** Postgres on Neon; Postgres on Render; a SQLite file.
- **Choice:** Neon. Docker runs the same database locally and in tests.
- **Trade-off:** A second account to manage, and a slower first query after 5 idle minutes.

## 16. Row locks inside one transaction (builder)

- **Options:** Lock both rows; serializable transactions with retries; a single conditional update.
- **Choice:** Lock both accounts in id order, then check and change them. The key is claimed in the same transaction.
- **Trade-off:** Transfers that share a person wait for each other. Serializable transactions would need retry code, and a conditional update could not tell an unknown user from a low balance.

## 17. Plain SQL with `pg`, no ORM (builder)

- **Choice:** SQL in one file, and numbered migration files.
- **Trade-off:** Row types are declared by hand. The locking, which matters most here, stays easy to see.

## 18. Use Neon's direct connection string (builder)

- **Context:** Neon also offers a pooled address, meant for many short-lived servers.
- **Choice:** Direct. This is one long-running server with its own pool of 10 connections, and migrations need a direct connection.
- **Trade-off:** Running many servers would call for the pooled address.
