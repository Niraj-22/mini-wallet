# Wallet app: specification

Four seeded users send money to one another. Asha (`u1`), Ravi (`u2`), Meena (`u3`) and Kiran (`u4`) each start with ₹1,000.00.

**Invariant:** the four balances always total exactly ₹4,000.00, and no balance is ever negative.

## API

Errors are always JSON: `{ "error": { "code": string, "message": string } }`.

### `GET /api/users`

`200` with `[{ id, name, balance }]` for all four users. `balance` is a number in rupees.

### `POST /api/transfers`

Header: `Idempotency-Key` (required). Body: `{ fromUserId, toUserId, amount }`, where `amount` is a JSON number in rupees with at most 2 decimals.

`201` with `{ id, fromUserId, toUserId, amount, createdAt }`.

Checks run in this order, and the first failure wins:

| # | Check | Status | Code |
|---|---|---|---|
| 1 | `Idempotency-Key` missing or blank | 400 | `MISSING_IDEMPOTENCY_KEY` |
| 2 | Key seen before | *first response* | |
| 3 | Body is not a valid JSON object with string user ids | 400 | `INVALID_REQUEST` |
| 4 | `amount` invalid | 400 | `INVALID_AMOUNT` |
| 5 | Sender and receiver are the same | 400 | `SAME_USER` |
| 6 | Sender or receiver unknown | 404 | `USER_NOT_FOUND` |
| 7 | Sender's balance is too low | 422 | `INSUFFICIENT_BALANCE` |

A rejected request changes no balance.

Two answers are never remembered against a key, so the same key can be tried again:

| Situation | Status | Code |
|---|---|---|
| Over 120 transfers a minute from one address | 429 | `TOO_MANY_REQUESTS` |
| Database unreachable (any endpoint) | 503 | `SERVICE_UNAVAILABLE` |

**Idempotency**

- The first response to a key is final, whether it succeeded or failed. Sending the key again returns the same status and body, and moves no money.
- This holds even if the second request has a different body.
- Replayed responses also carry `Idempotency-Replayed: true`.
- A request without a key cannot be remembered.
- If a client disconnects before its request is fully sent, or the server fails unexpectedly (500), the key is not used up.

### `GET /api/users/:id/transactions`

`200` with that user's transfers, newest first. Each has the transfer fields plus `type`: `"sent"` or `"received"`. Unknown user: `404`.

### `GET /api/events`

Server-sent events. A `changed` event follows every successful transfer. It carries no wallet data; clients refetch.

### `GET /api/health`

`200` with `{ "status": "ok" }` while the server is running. It does not check the database.

## Frontend

- "Acting as" selector at the top, stored in the URL as `?user=u2`, so each tab has its own user.
- All four balances, with their total.
- Send form with receiver and amount.
- The acting user's transaction history.
- Other tabs update within 3 seconds without reloading: SSE when the tab is visible, polling every 2 seconds otherwise. A tab hidden for over 10 minutes stops polling until it is shown.

## Edge cases

### Amounts

| Input | Result |
|---|---|
| `"100"`, `null`, missing, `true`, `0`, `-5`, `1.005`, `0.001`, `1e999` | 400 |
| `0.01`, `1.1`, `100.10`, exact full balance | 201 |
| `1e20` (valid, but nobody has it) | 422 |

Known limit: JSON parsing turns `1.0000000000000001` into `1` before our code sees it, so that input is accepted as ₹1.00.

### Requests

- Malformed, oversized (over 10 KB), non-JSON or non-object bodies get a JSON 400, which is remembered against the key.
- User ids such as `__proto__` are simply unknown users: 404.

### Concurrency

- Two ₹800 sends at once from ₹1,000: exactly one succeeds.
- Many parallel requests with one key: one transfer, identical responses.
- All of this also holds for two servers sharing one database.
- Transfers in opposite directions at the same moment do not deadlock.
- Transfers created in the same millisecond keep a stable newest-first order.

### Frontend

- Double-clicking Send cannot send twice.
- If no definite answer arrives (network error, 10-second timeout, 429, 5xx), the form locks and offers Retry with the same key. This survives a reload.
- Responses for a previously selected user are ignored.
- An invalid `?user=` falls back to Asha.
- Live updates recover by themselves after a server restart. Balances, history and used keys are kept.

## Out of scope

Login, live updates across several servers, paged history, other currencies.
