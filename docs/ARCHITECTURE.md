# Architecture

A multi-tenant **modular monolith**: one Next.js app and one PostgreSQL database, organised by feature. Money goes straight to
each shop's own bank account; the system _detects_ the transfer from the bank's notification chat, matches it to a customer,
credits an internal balance and tells the shop's website by webhook.

## Layers

```
src/app          routes only: pages, layouts, route handlers (thin; call features)
src/features     business modules, one folder per domain (see below)
src/shared       code with no business meaning: db, security, ui kit, utils, logging
src/config       env, constants, permission catalogue (the lowest layer)
```

Dependencies point **downwards only**: `app → features → shared → config`. ESLint enforces it (`eslint.config.mjs`), so a
`shared` file importing a feature, or a feature importing a route, fails CI.

Inside `src/features/<name>/`:

| Folder        | Holds                                                                    |
| ------------- | ------------------------------------------------------------------------ |
| `models/`     | domain types (database rows)                                             |
| `requests/`   | input shapes (bodies, form data)                                         |
| `validators/` | input checking and clean-up, returns a result, never throws              |
| `services/`   | business logic and SQL. The only place that talks to the database        |
| `actions/`    | Server Actions (the UI's write path): authorise → call a service → audit |
| `responses/`  | output shapes and mappers (what the public API returns)                  |
| `components/` | UI for the feature                                                       |
| `index.ts`    | public surface, only if other features need it                           |

Features: `auth`, `merchants`, `api-keys`, `platform`, `team`, `audit`, `receivers`, `settings`, `users`, `customers`,
`deposits`, `withdrawals`, `bank-events`, `review`, `line` (bank-chat reader), `webhooks`, `accounting`, `payments`,
`checkout`, `wallet`, `slips`, `api-docs`, `banks`, `admin` (shell and dashboard).

Rules of thumb: a route handler or action never contains SQL; a service never reads cookies or headers; UI never imports a
service from another feature's `services/` when a public `index.ts` export exists.

## Money flow

1. A customer registers (their own bank + account number) and asks to deposit.
2. The shop's bank sends a notification to a chat. The **poller** (`features/line`) reads each connected receiver's chat every
   5 s, or a shop's server pushes the text to `POST /api/webhooks/bank`.
3. `processBankEvent` (`features/bank-events`) is the single entry point for every bank message, whatever its source:
   - parses the text, checks the destination account;
   - matches by **unique satang** (KBANK) or by **sender name + bank + account tail** (SCB/KTB, with Thai↔Latin name matching);
   - credits inside one transaction under a per-shop advisory lock, writes the ledger line, then emits `deposit.paid`.
4. Anything that cannot be matched safely lands in the **review queue**; staff credit it by hand.

### Invariants (covered by `tests/integration/money-flow.test.ts`)

- A bank message is credited **at most once**: every message has a stable `event_id`, unique per shop.
- A message is judged by when it was **written**, never when it was read, so late reads cannot pay a newer deposit.
- Every customer's balance equals the sum of their ledger lines.
- Withdrawals hold the balance at request time and refund on reject/cancel; parallel requests never overdraw.
- Catch-up after downtime resumes from the newest handled message (`receiver_connections.processed_until`), so wiping history
  can never make old messages credit again.

## Payment slips

Every paid deposit can have a slip (our own design, never imitating a bank's). Each shop picks a mode in settings
(`merchants.slip_mode`): `auto` (default: shown to the customer the moment money lands and in their history), `manual` (staff
press "issue slip" on the transaction; `deposits.slip_issued_at`), or `off`. The rules live in
`features/slips/services/slip.service.ts` (`slipVisible`); customers' pages, the public `/slip/<token>` link and the staff view
all go through it. A customer may add an optional note when starting a deposit (`deposits.memo`, also accepted by the API as
`memo`). Slips typed into the design studio are always watermarked as samples.

## Multi-tenancy

Every business table carries `merchant_id`; every query filters by it. API keys, receivers, customers, deposits, webhooks
and audit logs are per shop. Staff permissions are per shop (`config/permissions.ts`, enforced by `requireAccess`).
`tests/integration/api-contract.test.ts` checks that one shop can never read another's data.

## Public API

`/api/*` is server-to-server (no CORS by design). Bearer API key with scopes, per-key rate limit, JSON only, size-capped,
strict validation, idempotency through `externalRef`. Outgoing webhooks are signed (HMAC-SHA256) and retried; targets are
checked against private addresses (`shared/security/safe-url.ts`). The contract is documented in-app (`/admin/docs`) and as
OpenAPI at `/api/openapi.json`.

## Data and schema

PostgreSQL via `pg`. The schema is applied at start-up from `src/shared/db/schema/*` (idempotent `CREATE ... IF NOT EXISTS`
and `ALTER ... ADD COLUMN IF NOT EXISTS`), guarded by an advisory lock and a content hash, with one-off data migrations in
`shared/db/*-migration.ts`. This is simple and safe for additive changes. **Trade-off:** there is no versioned migration
history or down-migrations; destructive changes must be written as explicit migrations and reviewed carefully.

## Background work

Started from `src/instrumentation.ts` when the server boots: the bank-chat poller and the webhook delivery worker. Both are
safe to run on more than one instance (advisory locks, `FOR UPDATE SKIP LOCKED`, unique event ids), but running one poller
per receiver is the intended setup; set `LINE_POLLER=off` on extra instances.

## Observability

`shared/logging/logger.ts` writes one JSON object per line in production. `GET /api/health` reports liveness and database
reachability for load balancers and the container `HEALTHCHECK`. Money-affecting actions are written to the audit log
(`/admin/audit`).

## Known gaps

- No versioned DB migrations (see above).
- Rate limiting is in memory per process.
- Single region, no read replicas, no queue: background work shares the web process.
- Sessions are signed cookies; there is no server-side session revocation list.
