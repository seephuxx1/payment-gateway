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

Features: `auth`, `merchants`, `api-keys`, `team`, `audit`, `receivers`, `settings`, `users`, `customers`,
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

The slip the system _makes_ is the **transfer slip of a withdrawal** (the only one it generates). The customer asks to withdraw, staff approve it
and press "โอนแล้ว" (or the system confirms it from the bank's outgoing message); at that moment
`features/slips/services/slip.service.ts` stores a snapshot in `withdrawals.slip` (it never changes afterwards, and payouts from
before slips existed get theirs the first time the page is opened). It is shown on the withdrawal page in the back office and
can be saved as an image, drawn straight onto a canvas (`features/slips/lib/render-slip-image.ts`) so Thai fonts are exact.
Customers are never shown a slip, and there are no slips for deposits. The design is our own and never imitates a bank's.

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

## Reports

`/admin/reports` (permission `wallet.read`) summarises a period in Bangkok whole days: today, yesterday, 7/30 days, this or
last month, or a custom range of up to a year. Everything comes from `features/reports/services/report.service.ts`.

- **Cash** = paid deposits − net amount of paid withdrawals.
- **Estimated profit** = withdrawal fees kept + credit the shop removed by adjustments − credit it added by adjustments −
  the platform fee on deposits. Deposits themselves are not profit: they are credit the customer still owns. The system
  does not see what customers spend outside it, so credit removal is read only from ledger adjustments.
- Each headline figure is compared with the same length of time right before the range.
- Deposits are counted on `paid_at`, withdrawals on `paid_at`, adjustments on their ledger time.

## Credit from a chat slip

When a customer pays from another account and sends the slip to the shop by chat (LINE), staff open
`/admin/payments/slip` (permission `payments.manage`), pick the customer, attach the slip and type the amount on it
(`features/deposits/services/slip-credit.service.ts`).

- It becomes a normal paid deposit (`match_key = slip`), with a ledger line (`เติมจากสลิป`), an audit entry, the usual
  `deposit.paid` webhook and the platform fee rule.
- The picture is kept in `deposit_slips` (checked by its bytes: PNG, JPEG or WebP, at most 6 MB) and served only to
  signed-in staff at `/admin/payments/<id>/slip`. The same picture (SHA-256, per shop) can never be used twice.
- The amount is what staff type, not something read from the picture: it is a human check, not an automatic one.
- Customers never see slips; this only stores what they sent us.

## Sandbox (test mode)

Each shop can switch on a **sandbox**: a second merchant row (`merchants.sandbox_of` points at the shop) with its own users,
deposits, withdrawals, API keys, one fake receiver account and its own webhook endpoints. Because every table is already
scoped by `merchant_id`, a **test key** (`pgk_test_…`, created under the sandbox merchant) can never see or change live
data, and nothing in the sandbox reaches reports or balances of the real shop.

- Pretend-money endpoints live under `/api/sandbox/*` (simulate a deposit being paid, credit a test user, approve / pay /
  reject a test withdrawal). They go through `authenticateSandboxRequest`, so a live key gets `403 sandbox_only`.
  Paying a deposit sends a normal bank message through `processBankEvent`, so matching, credit and webhooks behave as
  they do for real money.
- Every webhook envelope carries `livemode` (`false` for the sandbox).
- `/admin/sandbox` (permission `developers.manage`): test keys, test webhook endpoints with sample events and resend,
  test data with one-click simulation, and a reset that deletes all test rows but keeps keys, the fake account and
  endpoints.
- Small clients for Node, PHP and Python are in `sdk/`.

Code: `features/sandbox`; tests: `tests/integration/sandbox.test.ts`.
