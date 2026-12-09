# Contributing

## Setup

```bash
nvm use                      # Node 22
npm ci
cp .env.example .env.local   # fill DATABASE_URL, SESSION_SECRET, DATA_ENCRYPTION_KEY, ADMIN_PASSWORD
npm run dev
```

## Before you push

```bash
npm run check    # typecheck, lint (incl. layering rules), prettier, unit + integration tests
```

Integration tests need a PostgreSQL server they can create databases on. Point them at it with
`TEST_DATABASE_URL` (default `postgres://localhost/postgres`); each test file creates and drops its own database.

| Command                    | What it does                                         |
| -------------------------- | ---------------------------------------------------- |
| `npm run test:unit`        | pure logic: matching, validation, SSRF guard, etc.   |
| `npm run test:integration` | real PostgreSQL: money flow, API contract, risk      |
| `npm run lint`             | ESLint, including `app → features → shared → config` |
| `npm run format`           | Prettier (120 columns)                               |

CI (`.github/workflows/ci.yml`) runs the same checks plus a production build and `npm audit`.

## Conventions

- Follow the layering and folder layout in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Anything that moves money needs a test in `tests/integration/` that also covers the repeat/concurrent case.
- Never log secrets, tokens or whole bank messages. Use `logger`, not `console`.
- UI strings are Thai; code, comments and commit messages are English.
- No `window.confirm/prompt/alert`: use `confirmDialog` / `promptDialog` from `@/shared/ui/dialog`.
- Both themes must stay legible: use the colour tokens (`text-black/60`, `bg-white`, `ring-black/10`, `text-ink`) rather
  than hard-coded colours.

## Commits and pull requests

Use short imperative messages with a scope, e.g. `withdrawals: flag requests that exceed deposits`. One logical change per
commit. A pull request describes the problem, the approach, and how it was verified; changes to schema, money logic or the
public API call that out explicitly.
